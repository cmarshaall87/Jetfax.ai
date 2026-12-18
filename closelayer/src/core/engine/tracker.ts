import type { ApprovalRecord, ClosingCondition, FundingConfirmation, Transaction, TxDocument } from "../types";
import { approvalsComplete } from "./approvals";

/**
 * A plain-language, delivery-style view of a closing for buyers and sellers.
 * Derived only from records (conditions, documents, partner confirmations,
 * approvals, status) — it never asserts anything a partner has not confirmed.
 */
export type StepState = "complete" | "current" | "upcoming";
export interface TrackerStep { key: string; label: string; detail: string; state: StepState }

const done = (c: ClosingCondition | undefined) => !!c && (c.status === "satisfied" || c.status === "waived");

export function closingTracker(input: {
  transaction: Transaction; conditions: ClosingCondition[]; documents: TxDocument[]; funding: FundingConfirmation[]; approvals: ApprovalRecord[];
}): TrackerStep[] {
  const { transaction: tx, conditions, documents, funding, approvals } = input;
  const byCode = (code: string) => conditions.find((c) => c.code === code);
  const confirmed = (kind: string) => funding.some((f) => f.kind === kind && f.status === "confirmed");
  const settledStates = ["settlement_confirmed", "closed"];
  const diligence = conditions.filter((c) => c.required && ["inspection", "documentation", "legal", "regulatory"].includes(c.category));

  const raw: { key: string; label: string; detail: string; complete: boolean; applies: boolean }[] = [
    { key: "agreement", label: "Purchase agreement on file", detail: "The signed agreement is in the private document vault.",
      complete: documents.some((d) => d.category === "purchase_agreement" && d.currentVersion > 0), applies: true },
    { key: "verified", label: "Buyer and seller verified", detail: "Identity and ownership checks reported by the verification partner.",
      complete: done(byCode("buyer.kyb")) && done(byCode("seller.kyb")), applies: true },
    { key: "payment_details", label: "Escrow payment details confirmed", detail: "Confirmed directly with the escrow provider — never sent by email or through CloseLayer.",
      complete: done(byCode("funding.payment_details")), applies: !!byCode("funding.payment_details") },
    { key: "deposit", label: "Deposit confirmed by escrow", detail: "Reported by the independent escrow provider.", complete: confirmed("deposit"), applies: tx.depositMinor > 0 },
    { key: "diligence", label: "Survey, inspection and documents accepted", detail: `${diligence.filter(done).length} of ${diligence.length} required items complete.`,
      complete: diligence.length > 0 && diligence.every(done), applies: diligence.length > 0 },
    { key: "balance", label: "Final balance confirmed by escrow", detail: "Reported by the independent escrow provider.", complete: confirmed("balance"), applies: true },
    { key: "approved", label: "Closing statement and commissions approved", detail: "Counsel authorizations and both principals' release consents on the current terms.",
      complete: ["authorized", ...settledStates].includes(tx.status) || approvalsComplete(approvals, tx.approvalEpoch), applies: true },
    { key: "settled", label: "Escrow provider completes settlement", detail: "The escrow provider pays the seller and brokers under the agreed terms; ownership documents are released.",
      complete: settledStates.includes(tx.status), applies: true },
  ];
  const steps = raw.filter((s) => s.applies);
  const firstOpen = steps.findIndex((s) => !s.complete);
  return steps.map((s, i) => ({ key: s.key, label: s.label, detail: s.detail,
    state: s.complete ? "complete" : i === firstOpen ? "current" : "upcoming" }));
}

export interface NextStep { key: string; label: string; detail: string; href: "conditions" | "documents" | "funding" | "settlement" }

/** The few things THIS party must do now, in plain language. Everything else is handled by brokers, counsel and partners. */
export function nextStepsFor(roles: string[], input: {
  transaction: Transaction; conditions: ClosingCondition[]; approvals: ApprovalRecord[];
}): NextStep[] {
  const { transaction: tx, conditions, approvals } = input;
  const steps: NextStep[] = [];
  for (const c of conditions) {
    if (c.status !== "open" || !c.required || !roles.includes(c.responsiblePartyRole)) continue;
    steps.push({ key: `c:${c.id}`, label: c.title, detail: c.requiresEvidence ? "Upload the supporting document, then mark it complete." : c.description, href: "conditions" });
  }
  if (tx.status === "ready_to_close") {
    for (const role of roles.filter((r) => r === "buyer" || r === "seller")) {
      const mine = approvals.filter((a) => a.kind === "release_consent" && a.partyRole === role && a.approvalEpoch === tx.approvalEpoch)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1);
      if (mine?.decision !== "approve") {
        steps.push({ key: `a:${role}`, label: "Review and approve the closing statement", detail: "Check the amounts, including commissions, then give your release consent to the escrow provider.", href: "settlement" });
      }
    }
  }
  return steps;
}
