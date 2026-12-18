"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionLink, FormState } from "@/components/app/action-form";
import { DomainError } from "@/core/engine/errors";
import type { TxStatus } from "@/core/types";
import { getSessionUser, signOut } from "@/server/auth/session";
import { enforceRateLimit } from "@/server/security/request";
import type { RULES } from "@/server/security/rate-limit";
import { recordApproval } from "@/server/services/approvals";
import { createAsset } from "@/server/services/assets";
import { verifyAuditChain } from "@/server/services/audit";
import { changePlan } from "@/server/services/billing";
import { addCondition, resolveCondition } from "@/server/services/conditions";
import { setDocumentReview, uploadDocument } from "@/server/services/documents";
import { acceptFxQuote, requestFxQuote } from "@/server/services/fx";
import { acceptInvitation, createInvitation, quickStartClosing, revokeInvitation, type IssuedInvitation } from "@/server/services/invitations";
import { addMember, changeMemberRole, removeMember } from "@/server/services/organizations";
import { requestConditionVerification, requestFundingStatus, submitAuthorizationsToPartner } from "@/server/services/partners";
import { run } from "@/server/services/result";
import { addLineItem, authorizeClosingFee, removeLineItem, withdrawClosingFee } from "@/server/services/settlement";
import { addParticipant, createTransaction, transitionTransaction } from "@/server/services/transactions";
import type { IngestOutcome } from "@/server/services/partner-ingestion";

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};

async function act(rule: keyof typeof RULES, fn: (userId: string) => Promise<{ message?: string; data?: ActionLink[] } | void>, paths: string[]): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Your session has expired. Please sign in again." };
  const r = await run(async () => {
    enforceRateLimit(rule, user.id);
    return fn(user.id);
  });
  if (r.ok) for (const p of paths) revalidatePath(p, "layout");
  return r.ok ? { ok: true, message: r.message, links: r.data } : { ok: false, error: r.error };
}

const txPath = (fd: FormData) => `/app/transactions/${str(fd, "transactionId")}`;

const outcomeMessage = (o: IngestOutcome, okMsg: string) =>
  o.outcome === "duplicate_event" ? "Duplicate partner event ignored (already processed)." :
  o.outcome === "already_confirmed" ? "The escrow partner had already confirmed this — no duplicate record created." :
  o.staleForEpoch ? "Partner confirmation recorded, but approvals changed meanwhile — it does not apply to the current terms." : okMsg;

export async function signOutAction() {
  await signOut();
  redirect("/login");
}

export async function transitionAction(_: FormState, fd: FormData) {
  return act("mutation", async (uid) => {
    const t = await transitionTransaction(uid, str(fd, "transactionId"), str(fd, "to") as TxStatus, Number(str(fd, "expectedVersion")));
    return { message: `Status is now “${t.status.replace(/_/g, " ")}”.` };
  }, [txPath(fd), "/app"]);
}

export async function resolveConditionAction(_: FormState, fd: FormData) {
  return act("mutation", async (uid) => {
    const r = await resolveCondition(uid, {
      transactionId: str(fd, "transactionId"), conditionId: str(fd, "conditionId"), target: str(fd, "target") as "satisfied",
      expectedVersion: Number(str(fd, "expectedVersion")), evidenceDocumentId: str(fd, "evidenceDocumentId"), waiverReason: str(fd, "waiverReason"),
    });
    return { message: r.changed ? "Condition updated. Any prior approvals are now stale and must be re-given." : "No change — already in that state." };
  }, [txPath(fd)]);
}

export async function addConditionAction(_: FormState, fd: FormData) {
  return act("mutation", async (uid) => {
    await addCondition(uid, {
      transactionId: str(fd, "transactionId"), title: str(fd, "title"), description: str(fd, "description"),
      category: str(fd, "category") as "custom", responsible: str(fd, "responsible") as "buyer",
      required: fd.get("required") === "on", requiresEvidence: fd.get("requiresEvidence") === "on",
    });
    return { message: "Condition added." };
  }, [txPath(fd)]);
}

export async function requestVerificationAction(_: FormState, fd: FormData) {
  return act("partnerSimulation", async (uid) => {
    const o = await requestConditionVerification(uid, str(fd, "transactionId"), str(fd, "conditionId"));
    return { message: outcomeMessage(o, "Simulated partner verification received and linked.") };
  }, [txPath(fd)]);
}

export async function uploadDocumentAction(_: FormState, fd: FormData) {
  return act("upload", async (uid) => {
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new DomainError("VALIDATION", "Choose a PDF, PNG or JPEG file to upload.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const r = await uploadDocument(uid, {
      transactionId: str(fd, "transactionId"), documentId: str(fd, "documentId"), category: (str(fd, "category") || undefined) as "other" | undefined,
      title: str(fd, "title") || undefined, visibility: (str(fd, "visibility") || "all_parties") as "all_parties", idempotencyKey: str(fd, "idempotencyKey"),
    }, { name: file.name, type: file.type, bytes });
    return { message: r.duplicate ? "Already uploaded (duplicate submission ignored)." : "Document stored in the private vault." };
  }, [txPath(fd), "/app/documents"]);
}

export async function reviewDocumentAction(_: FormState, fd: FormData) {
  return act("mutation", async (uid) => {
    await setDocumentReview(uid, str(fd, "transactionId"), str(fd, "documentId"), str(fd, "status"));
    return { message: "Review status updated." };
  }, [txPath(fd)]);
}

export async function requestFundingAction(_: FormState, fd: FormData) {
  return act("partnerSimulation", async (uid) => {
    const o = await requestFundingStatus(uid, str(fd, "transactionId"), str(fd, "kind") === "deposit" ? "deposit" : "balance");
    return { message: outcomeMessage(o, "Simulated escrow-partner funding confirmation recorded.") };
  }, [txPath(fd)]);
}

export async function submitAuthorizationsAction(_: FormState, fd: FormData) {
  return act("partnerSimulation", async (uid) => {
    const o = await submitAuthorizationsToPartner(uid, str(fd, "transactionId"));
    return { message: outcomeMessage(o, o.outcome === "recorded" && o.settlementConfirmed
      ? "Escrow partner (simulated) independently confirmed settlement." : "Partner response recorded.") };
  }, [txPath(fd), "/app"]);
}

export async function requestFxAction(_: FormState, fd: FormData) {
  return act("partnerSimulation", async (uid) => {
    await requestFxQuote(uid, str(fd, "transactionId"), str(fd, "sellCurrency"));
    return { message: "Simulated indicative quote received (valid 15 minutes)." };
  }, [txPath(fd)]);
}

export async function acceptFxAction(_: FormState, fd: FormData) {
  return act("mutation", async (uid) => {
    await acceptFxQuote(uid, str(fd, "transactionId"), str(fd, "quoteId"));
    return { message: "Quote accepted (simulation — no trade is executed)." };
  }, [txPath(fd)]);
}

export async function approvalAction(_: FormState, fd: FormData) {
  return act("mutation", async (uid) => {
    const r = await recordApproval(uid, {
      transactionId: str(fd, "transactionId"), kind: str(fd, "kind") as "release_consent", partyRole: str(fd, "partyRole") as "buyer",
      decision: str(fd, "decision") as "approve", reviewedEpoch: Number(str(fd, "reviewedEpoch")), statement: str(fd, "statement"),
    });
    return { message: r.duplicate ? "Already recorded — duplicate ignored." : str(fd, "decision") === "revoke" ? "Approval revoked." : "Approval recorded for the current terms." };
  }, [txPath(fd)]);
}

export async function addLineItemAction(_: FormState, fd: FormData) {
  return act("mutation", async (uid) => {
    await addLineItem(uid, {
      transactionId: str(fd, "transactionId"), party: str(fd, "party") as "buyer", direction: str(fd, "direction") as "debit",
      category: str(fd, "category") as "adjustment", description: str(fd, "description"), payeeLabel: str(fd, "payeeLabel"), amount: str(fd, "amount"),
    });
    return { message: "Line item added. Prior approvals are now stale." };
  }, [txPath(fd)]);
}

export async function removeLineItemAction(_: FormState, fd: FormData) {
  return act("mutation", async (uid) => {
    await removeLineItem(uid, str(fd, "transactionId"), str(fd, "itemId"));
    return { message: "Line item removed. Prior approvals are now stale." };
  }, [txPath(fd)]);
}

export async function authorizeClosingFeeAction(_: FormState, fd: FormData) {
  return act("mutation", async (uid) => {
    await authorizeClosingFee(uid, { transactionId: str(fd, "transactionId"), itemId: str(fd, "itemId") });
    return { message: "Consent recorded. The escrow provider pays the CloseLayer fee from this commission at closing. Prior approvals are now stale." };
  }, [txPath(fd)]);
}

export async function withdrawClosingFeeAction(_: FormState, fd: FormData) {
  return act("mutation", async (uid) => {
    await withdrawClosingFee(uid, str(fd, "transactionId"));
    return { message: "Consent withdrawn. The closing cannot be authorized until the fee is arranged." };
  }, [txPath(fd)]);
}

export async function addParticipantAction(_: FormState, fd: FormData) {
  return act("mutation", async (uid) => {
    const r = await addParticipant(uid, str(fd, "transactionId"), str(fd, "orgSlug"), str(fd, "partyRole"));
    return { message: `${r.name} added to the closing room.` };
  }, [txPath(fd)]);
}

export async function createTransactionAction(_: FormState, fd: FormData): Promise<FormState> {
  let id: string | undefined;
  const r = await act("mutation", async (uid) => {
    const res = await createTransaction(uid, {
      organizationId: str(fd, "organizationId"), assetId: str(fd, "assetId"), templateKey: str(fd, "templateKey"), title: str(fd, "title"),
      currency: str(fd, "currency"), price: str(fd, "price"), deposit: str(fd, "deposit"), targetClosingDate: str(fd, "targetClosingDate"),
      partyRole: str(fd, "partyRole") as "buyer", idempotencyKey: str(fd, "idempotencyKey"),
    });
    id = res.id;
  }, ["/app", "/app/transactions"]);
  if (r?.ok && id) redirect(`/app/transactions/${id}`);
  return r;
}

export async function createAssetAction(_: FormState, fd: FormData): Promise<FormState> {
  const pick = (prefix: string) => Object.fromEntries([...fd.entries()].filter(([k, v]) => k.startsWith(prefix) && typeof v === "string" && v !== "").map(([k, v]) => [k.slice(prefix.length), v]));
  const r = await act("mutation", async (uid) => {
    await createAsset(uid, {
      organizationId: str(fd, "organizationId"), assetClass: str(fd, "assetClass"), name: str(fd, "name"), jurisdiction: str(fd, "jurisdiction"),
      identifiers: pick("id_"), attributes: pick("attr_"),
    });
  }, ["/app/assets"]);
  if (r?.ok) redirect("/app/assets");
  return r;
}

export async function addMemberAction(_: FormState, fd: FormData) {
  return act("mutation", async (uid) => {
    const r = await addMember(uid, str(fd, "organizationId"), str(fd, "email"), str(fd, "role"), str(fd, "title"));
    return { message: r.added ? "Member added." : "That user is already a member." };
  }, ["/app/organization"]);
}

export async function changeRoleAction(_: FormState, fd: FormData) {
  return act("mutation", async (uid) => {
    await changeMemberRole(uid, str(fd, "organizationId"), str(fd, "membershipId"), str(fd, "role"));
    return { message: "Role updated." };
  }, ["/app/organization"]);
}

export async function removeMemberAction(_: FormState, fd: FormData) {
  return act("mutation", async (uid) => {
    await removeMember(uid, str(fd, "organizationId"), str(fd, "membershipId"));
    return { message: "Member removed." };
  }, ["/app/organization"]);
}

export async function changePlanAction(_: FormState, fd: FormData) {
  return act("mutation", async (uid) => {
    await changePlan(uid, str(fd, "organizationId"), str(fd, "plan"));
    return { message: "Plan changed (simulated — no charge was made)." };
  }, ["/app/billing"]);
}

export async function verifyAuditAction(_: FormState) {
  void _;
  return act("mutation", async (uid) => {
    const r = await verifyAuditChain(uid);
    return { message: r.ok ? `Hash chain intact across ${r.checked} events.` : `Chain broken at event #${r.firstBroken}.` };
  }, []);
}

// ---------------------------------------------------------------------------
// One deal, one link, one closing
// ---------------------------------------------------------------------------
const ROLE_LABEL: Record<string, string> = { buyer: "Buyer", seller: "Seller", buyer_broker: "Buyer's broker", seller_broker: "Seller's broker",
  buyer_counsel: "Buyer's counsel", seller_counsel: "Seller's counsel", escrow_agent: "Escrow agent" };
const toLinks = (inv: IssuedInvitation[]): ActionLink[] => inv.map((i) => ({ label: `${ROLE_LABEL[i.partyRole] ?? i.partyRole} · ${i.email}`, path: i.path }));

export async function quickStartAction(_: FormState, fd: FormData): Promise<FormState> {
  let txId = "";
  const r = await act("mutation", async (uid) => {
    const out = await quickStartClosing(uid, {
      organizationId: str(fd, "organizationId"), partyRole: str(fd, "partyRole") as "seller_broker", assetClass: str(fd, "assetClass") as "yacht",
      assetName: str(fd, "assetName"), currency: str(fd, "currency"), price: str(fd, "price"),
      buyerEmail: str(fd, "buyerEmail"), sellerEmail: str(fd, "sellerEmail"), idempotencyKey: str(fd, "idempotencyKey"),
    });
    txId = out.transactionId;
    return out.created
      ? { message: `Closing room ready${out.invitations.length ? ` — send ${out.invitations.length === 1 ? "this link" : "these links"}:` : "."}`, data: toLinks(out.invitations) }
      : { message: "This closing was already created (duplicate submission)." };
  }, ["/app", "/app/transactions"]);
  return r?.ok ? { ...r, links: [...(r.links ?? []), { label: "Open the closing room", path: `/app/transactions/${txId}` }] } : r;
}

export async function createInvitationAction(_: FormState, fd: FormData) {
  return act("mutation", async (uid) => {
    const inv = await createInvitation(uid, { transactionId: str(fd, "transactionId"), partyRole: str(fd, "partyRole"), email: str(fd, "email") });
    return { message: "Invitation created. Any earlier link for this role no longer works.", data: toLinks([inv]) };
  }, [txPath(fd)]);
}

export async function revokeInvitationAction(_: FormState, fd: FormData) {
  return act("mutation", async (uid) => {
    await revokeInvitation(uid, str(fd, "transactionId"), str(fd, "invitationId"));
    return { message: "Invitation revoked." };
  }, [txPath(fd)]);
}

export async function acceptInvitationAction(_: FormState, fd: FormData): Promise<FormState> {
  let txId = "";
  const r = await act("mutation", async (uid) => {
    txId = await acceptInvitation(uid, { invitationId: str(fd, "invitationId"), token: str(fd, "token"), organizationId: str(fd, "organizationId") });
  }, ["/app", "/app/transactions"]);
  if (r?.ok && txId) redirect(`/app/transactions/${txId}`);
  return r;
}
