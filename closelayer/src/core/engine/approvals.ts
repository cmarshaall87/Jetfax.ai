import type { ApprovalRecord } from "../types";

export type ApprovalSlotKey = "legal_authorization:buyer_counsel" | "legal_authorization:seller_counsel" | "release_consent:buyer" | "release_consent:seller";

export const APPROVAL_SLOTS: readonly { key: ApprovalSlotKey; kind: ApprovalRecord["kind"]; partyRole: ApprovalRecord["partyRole"]; label: string }[] = [
  { key: "legal_authorization:buyer_counsel", kind: "legal_authorization", partyRole: "buyer_counsel", label: "Buyer counsel — legal authorization" },
  { key: "legal_authorization:seller_counsel", kind: "legal_authorization", partyRole: "seller_counsel", label: "Seller counsel — legal authorization" },
  { key: "release_consent:buyer", kind: "release_consent", partyRole: "buyer", label: "Buyer — release consent" },
  { key: "release_consent:seller", kind: "release_consent", partyRole: "seller", label: "Seller — release consent" },
];

export type SlotState = "current" | "stale" | "missing" | "revoked";

export interface SlotEvaluation {
  key: ApprovalSlotKey; label: string; state: SlotState; current: ApprovalRecord | null; lastAny: ApprovalRecord | null;
}

function latest(records: ApprovalRecord[]): ApprovalRecord | null {
  return [...records].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))[0] ?? null;
}

/**
 * An approval only counts if it was given at the transaction's CURRENT approval
 * epoch and has not since been revoked. Anything earlier is "stale".
 */
export function evaluateApprovals(records: ApprovalRecord[], epoch: number): SlotEvaluation[] {
  return APPROVAL_SLOTS.map((slot) => {
    const forSlot = records.filter((r) => r.kind === slot.kind && r.partyRole === slot.partyRole);
    const atEpoch = latest(forSlot.filter((r) => r.approvalEpoch === epoch));
    const lastAny = latest(forSlot);
    let state: SlotState;
    if (atEpoch?.decision === "approve") state = "current";
    else if (atEpoch?.decision === "revoke") state = "revoked";
    else if (lastAny) state = "stale";
    else state = "missing";
    return { key: slot.key, label: slot.label, state, current: atEpoch?.decision === "approve" ? atEpoch : null, lastAny };
  });
}

export function approvalsComplete(records: ApprovalRecord[], epoch: number): boolean {
  return evaluateApprovals(records, epoch).every((s) => s.state === "current");
}
