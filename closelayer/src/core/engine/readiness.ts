import { approvalsComplete, evaluateApprovals, type SlotEvaluation } from "./approvals";
import { conditionEligibility, conditionProgress, outstandingRequired, type Eligibility } from "./conditions";
import { computeSettlement, type SettlementSummary } from "./settlement";
import { isTransitionAllowed } from "./states";
import type {
  ApprovalRecord, ClosingCondition, FundingConfirmation, SettlementSchedule, Transaction, TxDocument, VerificationRecord,
} from "../types";

export interface ClosingSnapshot {
  transaction: Transaction;
  conditions: ClosingCondition[];
  approvals: ApprovalRecord[];
  verifications: VerificationRecord[];
  funding: FundingConfirmation[];
  documents: TxDocument[];
  schedule: SettlementSchedule | null;
  now?: Date;
}

export interface Gate { ok: boolean; reasons: string[] }

export interface Readiness {
  progress: { resolved: number; total: number; pct: number };
  outstanding: ClosingCondition[];
  eligibility: Record<string, Eligibility>;
  approvals: SlotEvaluation[];
  approvalsComplete: boolean;
  staleApprovals: number;
  funding: { depositConfirmed: boolean; balanceConfirmed: boolean; disbursementConfirmedForEpoch: boolean };
  settlement: SettlementSummary | null;
  gates: { markReady: Gate; authorize: Gate; partnerConfirmation: Gate; close: Gate };
  nextSteps: string[];
}

/** Pure evaluation of where a transaction stands and what is blocking each gate. */
export function evaluateReadiness(s: ClosingSnapshot): Readiness {
  const tx = s.transaction;
  const outstanding = outstandingRequired(s.conditions);
  const eligibility: Record<string, Eligibility> = {};
  for (const c of s.conditions) eligibility[c.id] = conditionEligibility(c, { verifications: s.verifications, funding: s.funding, documents: s.documents, now: s.now });

  const approvals = evaluateApprovals(s.approvals, tx.approvalEpoch);
  const complete = approvalsComplete(s.approvals, tx.approvalEpoch);
  const staleApprovals = approvals.filter((a) => a.state === "stale").length;
  const confirmed = (k: FundingConfirmation["kind"]) => s.funding.some((f) => f.kind === k && f.status === "confirmed");
  const disbursementConfirmedForEpoch = s.funding.some((f) => f.kind === "disbursement" && f.status === "confirmed" && f.approvalEpoch === tx.approvalEpoch);
  const settlement = s.schedule ? computeSettlement(tx, s.schedule.items, s.schedule.fee) : null;

  const markReady: Gate = { ok: true, reasons: [] };
  if (!isTransitionAllowed(tx.status, "ready_to_close")) { markReady.ok = false; markReady.reasons.push(`Not available from status "${tx.status}".`); }
  if (outstanding.length) { markReady.ok = false; markReady.reasons.push(`${outstanding.length} required closing condition(s) outstanding.`); }

  const authorize: Gate = { ok: true, reasons: [] };
  if (!isTransitionAllowed(tx.status, "authorized")) { authorize.ok = false; authorize.reasons.push("The transaction must first be ready to close."); }
  if (outstanding.length) { authorize.ok = false; authorize.reasons.push("Required closing conditions are outstanding."); }
  if (!complete) { authorize.ok = false; authorize.reasons.push(`${approvals.filter((a) => a.state !== "current").length} of 4 approvals missing or stale.`); }
  if (!settlement) { authorize.ok = false; authorize.reasons.push("No settlement schedule."); }
  else if (settlement.issues.length) { authorize.ok = false; authorize.reasons.push(...settlement.issues); }

  const partnerConfirmation: Gate = { ok: true, reasons: [] };
  if (tx.status !== "authorized") { partnerConfirmation.ok = false; partnerConfirmation.reasons.push("Only an authorized transaction can be presented to the escrow partner."); }
  if (!confirmed("balance")) { partnerConfirmation.ok = false; partnerConfirmation.reasons.push("Balance funding has not been confirmed by the escrow partner."); }

  const close: Gate = { ok: tx.status === "settlement_confirmed", reasons: tx.status === "settlement_confirmed" ? [] : ["Closing requires a partner settlement confirmation."] };

  const nextSteps: string[] = [];
  if (tx.status === "draft") nextSteps.push("Open the closing room to begin due diligence.");
  if (["active", "ready_to_close", "authorized"].includes(tx.status)) {
    for (const c of outstanding.slice(0, 4)) nextSteps.push(`${c.title} — ${c.responsiblePartyRole.replace(/_/g, " ")}`);
    if (outstanding.length > 4) nextSteps.push(`…and ${outstanding.length - 4} more condition(s).`);
  }
  if (tx.status === "active" && markReady.ok) nextSteps.push("All required conditions resolved — a broker or counsel can mark the transaction ready to close.");
  if (tx.status === "ready_to_close") for (const a of approvals.filter((x) => x.state !== "current")) nextSteps.push(`${a.label} (${a.state}).`);
  if (tx.status === "ready_to_close" && authorize.ok) nextSteps.push("All approvals current — counsel can authorize the closing.");
  if (tx.status === "authorized") nextSteps.push(partnerConfirmation.ok
    ? "Submit authorization evidence to the escrow partner and await its independent settlement confirmation (simulated)."
    : "Escrow partner must confirm balance funding (simulated).");
  if (tx.status === "settlement_confirmed") nextSteps.push("Counsel may record the transaction as closed.");

  return {
    progress: conditionProgress(s.conditions), outstanding, eligibility, approvals, approvalsComplete: complete, staleApprovals,
    funding: { depositConfirmed: confirmed("deposit"), balanceConfirmed: confirmed("balance"), disbursementConfirmedForEpoch },
    settlement, gates: { markReady, authorize, partnerConfirmation, close }, nextSteps,
  };
}
