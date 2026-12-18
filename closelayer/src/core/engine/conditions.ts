import type { ClosingCondition, FundingConfirmation, TxDocument, VerificationRecord } from "../types";

export interface Eligibility { eligible: boolean; blockers: string[] }

/**
 * Whether a condition may be marked satisfied right now. Mirrors the database
 * trigger `_condition_before_write`. Asset-specific rules never live here —
 * they only decide WHICH conditions exist (see src/modules/assets).
 */
export function conditionEligibility(
  c: ClosingCondition,
  ctx: { verifications: VerificationRecord[]; funding: FundingConfirmation[]; documents: TxDocument[]; now?: Date },
  evidenceDocumentId: string | null = c.evidenceDocumentId,
): Eligibility {
  const blockers: string[] = [];
  const now = ctx.now ?? new Date();
  if (c.requiresEvidence) {
    const doc = evidenceDocumentId ? ctx.documents.find((d) => d.id === evidenceDocumentId) : undefined;
    if (!doc || doc.currentVersion < 1) blockers.push("An evidence document must be uploaded and attached.");
  }
  if (c.linkedVerificationId) {
    const v = ctx.verifications.find((x) => x.id === c.linkedVerificationId);
    if (!v || v.status !== "verified") blockers.push("The linked partner verification is not verified.");
    else if (v.expiresAt && new Date(v.expiresAt) <= now) blockers.push("The linked partner verification has expired.");
  }
  if (c.linkedFundingKind) {
    const ok = ctx.funding.some((f) => f.kind === c.linkedFundingKind && f.status === "confirmed");
    if (!ok) blockers.push(`No confirmed ${c.linkedFundingKind} record from the escrow partner.`);
  }
  return { eligible: blockers.length === 0, blockers };
}

export function isResolved(c: ClosingCondition): boolean {
  return c.status === "satisfied" || c.status === "waived";
}

export function outstandingRequired(conditions: ClosingCondition[]): ClosingCondition[] {
  return conditions.filter((c) => c.required && !isResolved(c));
}

export function conditionProgress(conditions: ClosingCondition[]): { resolved: number; total: number; pct: number } {
  const req = conditions.filter((c) => c.required);
  const resolved = req.filter(isResolved).length;
  return { resolved, total: req.length, pct: req.length ? Math.round((resolved / req.length) * 100) : 0 };
}
