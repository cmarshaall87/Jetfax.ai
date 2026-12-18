import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminQuery, closePool } from "@/server/db/pool";
import { recordApproval } from "@/server/services/approvals";
import { verifyAuditChain } from "@/server/services/audit";
import { addCondition, resolveCondition } from "@/server/services/conditions";
import { uploadDocument } from "@/server/services/documents";
import { ingestEscrowEvent } from "@/server/services/partner-ingestion";
import { requestConditionVerification, requestFundingStatus, submitAuthorizationsToPartner } from "@/server/services/partners";
import { addLineItem } from "@/server/services/settlement";
import { addParticipant, createTransaction, transitionTransaction } from "@/server/services/transactions";
import { condition, key, pdf, resetTestDatabase, room, TX, txRow, U } from "./helpers";

beforeAll(() => resetTestDatabase(), 120_000);
afterAll(async () => { await closePool(); });

async function evidence(userId: string, label: string, category: "survey" | "title" | "bill_of_sale" | "other" = "other") {
  const r = await uploadDocument(userId, { transactionId: TX.aur, category, title: `Test ${label}`, idempotencyKey: key() }, pdf(label));
  return r.documentId;
}
async function satisfy(userId: string, code: string, evidenceDocumentId?: string) {
  const c = await condition(userId, code);
  return resolveCondition(userId, { transactionId: TX.aur, conditionId: c.id, target: "satisfied", expectedVersion: c.version, evidenceDocumentId: evidenceDocumentId ?? "" });
}
async function approveAll(epoch: number) {
  await recordApproval(U.buyerCounsel, { transactionId: TX.aur, kind: "legal_authorization", partyRole: "buyer_counsel", decision: "approve", reviewedEpoch: epoch });
  await recordApproval(U.sellerCounsel, { transactionId: TX.aur, kind: "legal_authorization", partyRole: "seller_counsel", decision: "approve", reviewedEpoch: epoch });
  await recordApproval(U.buyer, { transactionId: TX.aur, kind: "release_consent", partyRole: "buyer", decision: "approve", reviewedEpoch: epoch });
  await recordApproval(U.seller, { transactionId: TX.aur, kind: "release_consent", partyRole: "seller", decision: "approve", reviewedEpoch: epoch });
}

describe("missing closing conditions", () => {
  it("blocks ready-to-close while required conditions are open (service and database)", async () => {
    const t = await txRow();
    await expect(transitionTransaction(U.buyerCounsel, TX.aur, "ready_to_close", t.version)).rejects.toMatchObject({ code: "CONDITIONS_OUTSTANDING" });
  });
  it("refuses to satisfy evidence-backed or partner-backed conditions without the evidence", async () => {
    await expect(satisfy(U.buyer, "inspection.condition_survey")).rejects.toMatchObject({ code: "CONDITION_NOT_ELIGIBLE" });
    await expect(satisfy(U.escrow, "funding.balance")).rejects.toMatchObject({ code: "CONDITION_NOT_ELIGIBLE" });
  });
  it("only counsel may waive, and only with a reason", async () => {
    const c = await condition(U.buyer, "regulatory.flag_registration");
    await expect(resolveCondition(U.buyer, { transactionId: TX.aur, conditionId: c.id, target: "waived", expectedVersion: c.version, waiverReason: "not needed now" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(resolveCondition(U.buyerCounsel, { transactionId: TX.aur, conditionId: c.id, target: "waived", expectedVersion: c.version, waiverReason: "no" })).rejects.toBeTruthy();
  });
});

describe("duplicate events", () => {
  it("transaction creation is idempotent", async () => {
    const input = { organizationId: "a0000000-0000-4000-8000-000000000001", assetId: "c0000000-0000-4000-8000-000000000003", templateKey: "real_estate.residential_purchase",
      title: "Idempotency probe", currency: "EUR", price: "1000000", partyRole: "buyer" as const, idempotencyKey: key() };
    const a = await createTransaction(U.buyer, input);
    const b = await createTransaction(U.buyer, input);
    expect(a.created).toBe(true);
    expect(b).toEqual({ id: a.id, created: false });
  });
  it("document upload is idempotent", async () => {
    const k = key();
    const a = await uploadDocument(U.buyer, { transactionId: TX.aur, category: "other", title: "Dup probe", idempotencyKey: k }, pdf("dup"));
    const b = await uploadDocument(U.buyer, { transactionId: TX.aur, category: "other", title: "Dup probe", idempotencyKey: k }, pdf("dup"));
    expect(a.duplicate).toBe(false);
    expect(b).toEqual({ documentId: a.documentId, duplicate: true });
  });
  it("a replayed partner event is ignored", async () => {
    const ev = { provider: "paykeeper-mock", eventId: "evt_replay_test", type: "funding.status", occurredAt: new Date().toISOString(), simulated: true as const,
      data: { kind: "balance" as const, status: "pending" as const, amountMinor: 1, currency: "EUR", providerReference: "ref" } };
    expect((await ingestEscrowEvent(ev, TX.aur)).outcome).toBe("recorded");
    expect((await ingestEscrowEvent(ev, TX.aur)).outcome).toBe("duplicate_event");
    const n = await adminQuery(async (db) => (await db.query("select count(*)::int n from public.funding_confirmations where provider_event_id = 'evt_replay_test'")).rows[0].n);
    expect(n).toBe(1);
  });
  it("the seeded deposit cannot be confirmed twice", async () => {
    expect((await requestFundingStatus(U.escrow, TX.aur, "deposit")).outcome).toBe("already_confirmed");
  });
  it("repeating a satisfied condition is a no-op", async () => {
    expect(await satisfy(U.buyerCounsel, "buyer.kyb")).toEqual({ changed: false });
  });
});

describe("payment-details verification", () => {
  it("comes from the escrow provider, carries no bank details and unlocks the condition", async () => {
    const input = { organizationId: "a0000000-0000-4000-8000-000000000001", assetId: "c0000000-0000-4000-8000-000000000003", templateKey: "real_estate.residential_purchase",
      title: "Payment details probe", currency: "EUR", price: "2000000", partyRole: "buyer" as const, idempotencyKey: key() };
    const { id } = await createTransaction(U.buyer, input);
    const r = await room(U.buyer, id);
    const c = r.conditions.find((x) => x.code === "funding.payment_details")!;
    expect(c.required).toBe(true);
    // Principals cannot request partner verifications; the buyer invites its counsel, who does.
    await expect(requestConditionVerification(U.buyer, id, c.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await addParticipant(U.buyer, id, "tan-whitfield", "buyer_counsel");
    const out = await requestConditionVerification(U.buyerCounsel, id, c.id);
    expect(out.outcome).toBe("recorded");
    const v = await adminQuery(async (db) => (await db.query("select provider, kind, status, summary from public.verification_records where transaction_id = $1", [id])).rows);
    expect(v).toEqual([expect.objectContaining({ provider: "paykeeper_mock", kind: "payment_details", status: "verified" })]);
    expect(v[0].summary).not.toMatch(/iban|swift|account number/i);
  });
});

describe("conflicting transaction states", () => {
  it("rejects a transition based on a stale version (optimistic concurrency)", async () => {
    const t = await txRow();
    await expect(transitionTransaction(U.buyerCounsel, TX.aur, "on_hold", t.version - 1)).rejects.toMatchObject({ code: "CONFLICT" });
    // Two parties act on the same version: exactly one wins.
    const results = await Promise.allSettled([
      transitionTransaction(U.buyerCounsel, TX.aur, "on_hold", t.version),
      transitionTransaction(U.sellerCounsel, TX.aur, "on_hold", t.version),
    ]);
    // Exactly one state change happens. The other request is either rejected
    // with CONFLICT (version moved under it) or, if it read after the commit,
    // is an idempotent no-op because the target state is already reached.
    for (const r of results) if (r.status === "rejected") expect(r.reason).toMatchObject({ code: "CONFLICT" });
    const after = await txRow();
    expect(after.status).toBe("on_hold");
    expect(after.version).toBe(t.version + 1);
    await transitionTransaction(U.buyerCounsel, TX.aur, "active", after.version);
  });
  it("rejects a condition change based on a stale version", async () => {
    const c = await condition(U.buyerCounsel, "delivery.protocol");
    await expect(resolveCondition(U.buyerCounsel, { transactionId: TX.aur, conditionId: c.id, target: "satisfied", expectedVersion: c.version + 7 })).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("full lifecycle with stale-approval protection", () => {
  it("runs from due diligence to closed, only on a partner's independent confirmation", async () => {
    // Remaining conditions
    await satisfy(U.buyer, "inspection.condition_survey", await evidence(U.buyer, "survey", "survey"));
    const title = await condition(U.buyerCounsel, "title.clear_title");
    await requestConditionVerification(U.buyerCounsel, TX.aur, title.id);
    await satisfy(U.buyerCounsel, "title.clear_title", await evidence(U.buyerCounsel, "title", "title"));
    await satisfy(U.sellerCounsel, "title.mortgage_discharge", await evidence(U.sellerCounsel, "discharge"));
    await satisfy(U.sellerCounsel, "legal.bill_of_sale", await evidence(U.sellerCounsel, "bos", "bill_of_sale"));
    await satisfy(U.buyerCounsel, "delivery.protocol");
    expect((await requestFundingStatus(U.escrow, TX.aur, "balance")).outcome).toBe("recorded");
    await satisfy(U.escrow, "funding.balance");

    let t = await txRow();
    await transitionTransaction(U.buyerCounsel, TX.aur, "ready_to_close", t.version);
    t = await txRow();
    expect(t.status).toBe("ready_to_close");

    // Authorization without approvals is refused by the database gate.
    await expect(transitionTransaction(U.buyerCounsel, TX.aur, "authorized", t.version)).rejects.toMatchObject({ code: "APPROVALS_INCOMPLETE" });

    // Approving against an outdated epoch is refused.
    await expect(recordApproval(U.buyer, { transactionId: TX.aur, kind: "release_consent", partyRole: "buyer", decision: "approve", reviewedEpoch: t.approval_epoch - 1 }))
      .rejects.toMatchObject({ code: "APPROVAL_INVALID" });
    // Cannot approve for another party.
    await expect(recordApproval(U.buyer, { transactionId: TX.aur, kind: "release_consent", partyRole: "seller", decision: "approve", reviewedEpoch: t.approval_epoch }))
      .rejects.toMatchObject({ code: "FORBIDDEN" });

    await approveAll(t.approval_epoch);
    expect((await recordApproval(U.buyer, { transactionId: TX.aur, kind: "release_consent", partyRole: "buyer", decision: "approve", reviewedEpoch: t.approval_epoch })).duplicate).toBe(true);

    // Terms change after approval -> approvals go stale and the transaction is demoted.
    await addLineItem(U.buyerCounsel, { transactionId: TX.aur, party: "buyer", direction: "debit", category: "adjustment", description: "Late courier fee", payeeLabel: "Courier", amount: "150.00" });
    const changed = await txRow();
    expect(changed.approval_epoch).toBe(t.approval_epoch + 1);
    expect(changed.status).toBe("ready_to_close"); // conditions still met; only approvals are invalidated
    expect((await room(U.buyerCounsel)).readiness.staleApprovals).toBe(4);
    t = await txRow();
    // Stale approvals do not count.
    await expect(transitionTransaction(U.buyerCounsel, TX.aur, "authorized", t.version)).rejects.toMatchObject({ code: "APPROVALS_INCOMPLETE" });
    await approveAll(t.approval_epoch);
    t = await txRow();
    await transitionTransaction(U.sellerCounsel, TX.aur, "authorized", t.version);
    t = await txRow();
    expect(t.status).toBe("authorized");

    // Counsel cannot mark settlement confirmed themselves; nor close early.
    await expect(transitionTransaction(U.buyerCounsel, TX.aur, "settlement_confirmed", t.version)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(transitionTransaction(U.buyerCounsel, TX.aur, "closed", t.version)).rejects.toMatchObject({ code: "FORBIDDEN" });

    // A disbursement event for an old epoch is recorded but does not settle.
    const stale = await ingestEscrowEvent({ provider: "paykeeper-mock", eventId: "evt_stale_disb", type: "disbursement.status", occurredAt: new Date().toISOString(), simulated: true,
      data: { kind: "disbursement", status: "confirmed", amountMinor: 1, currency: "EUR", providerReference: "x", approvalEpoch: t.approval_epoch - 1 } }, TX.aur);
    expect(stale).toMatchObject({ outcome: "recorded", settlementConfirmed: false, staleForEpoch: true });

    // Partner independently confirms disbursement.
    const outcome = await submitAuthorizationsToPartner(U.escrow, TX.aur);
    expect(outcome).toMatchObject({ outcome: "recorded", settlementConfirmed: true });
    t = await txRow();
    expect(t.status).toBe("settlement_confirmed");
    // Locked: once the partner has confirmed settlement, conditions and terms cannot change.
    await expect(addCondition(U.buyerCounsel, { transactionId: TX.aur, title: "Late condition", description: "", category: "legal", responsible: "buyer_counsel", required: true }))
      .rejects.toMatchObject({ code: "LOCKED" });
    await transitionTransaction(U.sellerCounsel, TX.aur, "closed", t.version);
    expect((await txRow()).status).toBe("closed");
    expect((await verifyAuditChain(U.buyerCounsel)).ok).toBe(true);
  }, 60_000);
});
