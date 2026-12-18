import type { ApprovalRecord, ClosingCondition, ClosingFee, SettlementLineItem, Transaction } from "@/core/types";

export const tx = (o: Partial<Transaction> = {}): Transaction => ({
  id: "t1", reference: "CL-2026-TEST", title: "Test", assetId: "a1", assetClass: "yacht", templateKey: "yacht.brokered_sale",
  createdByOrgId: "o1", status: "active", currency: "EUR", priceMinor: 2_500_000_000, depositMinor: 250_000_000,
  targetClosingDate: null, approvalEpoch: 3, version: 1, createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z", ...o,
});

export const cond = (o: Partial<ClosingCondition> = {}): ClosingCondition => ({
  id: "c1", transactionId: "t1", code: "x", title: "X", description: "", category: "inspection", responsiblePartyRole: "buyer",
  required: true, status: "open", requiresEvidence: false, evidenceDocumentId: null, linkedVerificationId: null, linkedFundingKind: null,
  verificationKind: null, verificationSubjectRole: null, waiverReason: null, resolvedByName: null, resolvedAt: null, sortOrder: 1, version: 1, ...o,
});

let n = 0;
export const approval = (kind: ApprovalRecord["kind"], partyRole: ApprovalRecord["partyRole"], epoch: number, decision: ApprovalRecord["decision"] = "approve", at?: string): ApprovalRecord => ({
  id: `ap${++n}`, transactionId: "t1", kind, partyRole, organizationId: "o", organizationName: "O", decidedByName: "U", decision,
  approvalEpoch: epoch, statement: "", createdAt: at ?? `2026-01-01T00:00:${String(n % 60).padStart(2, "0")}Z`,
});

export const allApprovals = (epoch: number) => [
  approval("legal_authorization", "buyer_counsel", epoch), approval("legal_authorization", "seller_counsel", epoch),
  approval("release_consent", "buyer", epoch), approval("release_consent", "seller", epoch),
];

export const item = (party: "buyer" | "seller", direction: "debit" | "credit", category: string, amountMinor: number): SettlementLineItem => ({
  id: `${party}-${category}-${amountMinor}`, party, direction, category, description: category, payeeLabel: "P", amountMinor, currency: "EUR", sortOrder: 1,
});

export const demoSchedule = () => [
  item("buyer", "debit", "purchase_price", 2_500_000_000), item("buyer", "credit", "deposit_credit", 250_000_000),
  item("buyer", "debit", "escrow_fee", 1_850_000), item("buyer", "debit", "registry_fee", 620_000), item("buyer", "debit", "legal_fees", 4_200_000),
  item("seller", "credit", "purchase_price", 2_500_000_000), item("seller", "debit", "lien_discharge", 340_000_000),
  item("seller", "debit", "commission", 125_000_000), item("seller", "debit", "commission", 125_000_001 - 1), item("seller", "debit", "legal_fees", 3_500_000),
];

/** Consent for the €25m demo: the top-tier fee paid from the first commission line. */
export const demoFee = (over: Partial<ClosingFee> = {}): ClosingFee => ({
  feeMinor: 199_900, itemId: "seller-commission-125000000", authorizedRole: "buyer_broker",
  authorizedOrgId: "o-broker", authorizedOrgName: "Aster & Keel", authorizedAt: "2026-12-01T00:00:00Z", ...over,
});
