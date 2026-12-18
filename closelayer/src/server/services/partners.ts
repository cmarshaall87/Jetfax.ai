import "server-only";
import { createHash } from "node:crypto";
import { canRequestPartnerStatus, canRequestVerification, canSubmitAuthorizations } from "@/core/authz/policy";
import { evaluateApprovals } from "@/core/engine/approvals";
import { computeSettlement } from "@/core/engine/settlement";
import { getIntegrations } from "@/integrations/registry";
import { withUser } from "../db/pool";
import { mapApproval, mapCondition, mapFee, mapItem } from "../db/mappers";
import { loadTxActor } from "./context";
import { ingestEscrowEvent, ingestVerificationEvent, type IngestOutcome } from "./partner-ingestion";
import { fail } from "./result";
import { loadTransaction } from "./transactions";

/** Ask the (simulated) identity partner to run the verification a condition depends on. */
export async function requestConditionVerification(userId: string, transactionId: string, conditionId: string): Promise<IngestOutcome> {
  const ctx = await withUser(userId, async (db) => {
    const tx = await loadTransaction(db, transactionId);
    const actor = await loadTxActor(db, transactionId, userId);
    const d = canRequestVerification(actor);
    if (!d.allowed) fail("FORBIDDEN", d.reason);
    const r = await db.query("select * from public.closing_conditions where id = $1 and transaction_id = $2", [conditionId, transactionId]);
    if (!r.rows[0]) fail("NOT_FOUND", "Condition not found.");
    const c = mapCondition(r.rows[0]);
    if (!c.verificationKind || !c.verificationSubjectRole) fail("VALIDATION", "This condition is not backed by a partner verification.");
    if (c.status === "satisfied" || c.status === "waived") fail("VALIDATION", "This condition is already resolved.");
    const subj = await db.query(
      `select p.organization_id, o.name from public.transaction_participants p join public.organizations o on o.id = p.organization_id
        where p.transaction_id = $1 and p.party_role = $2`, [transactionId, c.verificationSubjectRole]);
    if (!subj.rows[0]) fail("VALIDATION", `Add the ${c.verificationSubjectRole} to the transaction first.`);
    return { tx, c, subjectOrgId: subj.rows[0].organization_id as string, subjectName: subj.rows[0].name as string };
  });
  const partners = getIntegrations();
  // Payment-details verification comes from the escrow provider itself; identity checks from the identity partner.
  const event = ctx.c.verificationKind === "payment_details"
    ? await partners.escrow.verifyPaymentDetailsChannel({ transactionRef: ctx.tx.reference, subjectName: ctx.subjectName })
    : await partners.identity.requestVerification({
      subjectRef: `${ctx.tx.reference}:${ctx.c.verificationSubjectRole}`, subjectName: ctx.subjectName,
      kind: ctx.c.verificationKind as Exclude<NonNullable<typeof ctx.c.verificationKind>, "payment_details">,
    });
  return ingestVerificationEvent(event, { transactionId, conditionId, subjectOrgId: ctx.subjectOrgId, kind: ctx.c.verificationKind! });
}

/** Ask the (simulated) escrow partner for deposit/balance funding status. */
export async function requestFundingStatus(userId: string, transactionId: string, kind: "deposit" | "balance"): Promise<IngestOutcome> {
  const { tx, amount } = await withUser(userId, async (db) => {
    const tx = await loadTransaction(db, transactionId);
    const actor = await loadTxActor(db, transactionId, userId);
    const d = canRequestPartnerStatus(actor);
    if (!d.allowed) fail("FORBIDDEN", d.reason);
    if (["draft", "cancelled", "closed"].includes(tx.status)) fail("INVALID_TRANSITION", "Funding status is not available in the current state.");
    if (kind === "deposit" && tx.depositMinor <= 0) fail("VALIDATION", "This transaction has no deposit.");
    let amount = tx.depositMinor;
    if (kind === "balance") {
      const items = await db.query("select * from public.settlement_line_items where transaction_id = $1", [transactionId]);
      amount = computeSettlement(tx, items.rows.map(mapItem)).buyer.dueAtClosing;
      if (amount <= 0) fail("VALIDATION", "No balance is due under the current settlement schedule.");
    }
    return { tx, amount };
  });
  const event = await getIntegrations().escrow.getFundingStatus({ transactionRef: tx.reference, kind, expectedAmountMinor: amount, currency: tx.currency });
  return ingestEscrowEvent(event, transactionId);
}

/**
 * Present the parties' authorizations to the (simulated) escrow partner and
 * request its INDEPENDENT disbursement confirmation. CloseLayer never
 * releases funds itself: it records the partner's confirmation.
 */
export async function submitAuthorizationsToPartner(userId: string, transactionId: string): Promise<IngestOutcome> {
  const ctx = await withUser(userId, async (db) => {
    const tx = await loadTransaction(db, transactionId);
    const actor = await loadTxActor(db, transactionId, userId);
    const d = canSubmitAuthorizations(actor);
    if (!d.allowed) fail("FORBIDDEN", d.reason);
    if (tx.status !== "authorized") fail("INVALID_TRANSITION", "The transaction must be authorized by counsel first.");
    const ap = await db.query(
      `select a.*, u.full_name as decided_by_name from public.approval_records a left join public.users u on u.id = a.decided_by
        where a.transaction_id = $1`, [transactionId]);
    const slots = evaluateApprovals(ap.rows.map(mapApproval), tx.approvalEpoch);
    if (!slots.every((s) => s.state === "current")) fail("APPROVALS_INCOMPLETE", "Approvals are missing or stale.");
    const bal = await db.query("select 1 from public.funding_confirmations where transaction_id = $1 and kind = 'balance' and status = 'confirmed'", [transactionId]);
    if (!bal.rowCount) fail("PARTNER_CONFIRMATION_MISSING", "The escrow partner has not confirmed balance funding.");
    const items = await db.query("select * from public.settlement_line_items where transaction_id = $1 order by id", [transactionId]);
    const mapped = items.rows.map(mapItem);
    const sched = await db.query("select * from public.settlement_schedules where transaction_id = $1", [transactionId]);
    const fee = mapFee(sched.rows[0]);
    const summary = computeSettlement(tx, mapped, fee);
    if (summary.issues.length) fail("INCONSISTENT", summary.issues.join(" "));
    // The digest covers every disbursement instruction, including the closing fee carved out of a commission line.
    const digest = createHash("sha256").update(JSON.stringify({
      items: mapped.map((i) => [i.id, i.party, i.direction, i.category, i.amountMinor]),
      closingFee: fee ? [fee.itemId, fee.feeMinor, fee.authorizedOrgId] : null,
    })).digest("hex");
    return {
      tx, digest, total: summary.sources,
      approvals: slots.map((s) => ({ kind: s.current!.kind, partyRole: s.current!.partyRole, decidedBy: s.current!.decidedByName, at: s.current!.createdAt })),
    };
  });
  const escrow = getIntegrations().escrow;
  const ack = await escrow.submitAuthorizationEvidence({ transactionRef: ctx.tx.reference, approvalEpoch: ctx.tx.approvalEpoch, approvals: ctx.approvals, scheduleDigest: ctx.digest });
  if (!ack.acceptedForReview) fail("APPROVALS_INCOMPLETE", "The escrow partner did not accept the authorization evidence.");
  const event = await escrow.getDisbursementStatus({
    transactionRef: ctx.tx.reference, approvalEpoch: ctx.tx.approvalEpoch, acknowledgementRef: ack.acknowledgementRef,
    amountMinor: ctx.total, currency: ctx.tx.currency,
  });
  return ingestEscrowEvent(event, transactionId);
}
