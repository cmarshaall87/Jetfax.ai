/** Shared domain types (serializable; timestamps are ISO strings). */
export const PARTY_ROLES = [
  "buyer", "seller", "buyer_broker", "seller_broker", "buyer_counsel", "seller_counsel", "escrow_agent", "observer",
] as const;
export type PartyRole = (typeof PARTY_ROLES)[number];

export const MEMBERSHIP_ROLES = ["owner", "admin", "member", "viewer"] as const;
export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];

export const TX_STATUSES = [
  "draft", "active", "ready_to_close", "authorized", "settlement_confirmed", "closed", "on_hold", "cancelled",
] as const;
export type TxStatus = (typeof TX_STATUSES)[number];

export const ASSET_CLASSES = ["yacht", "aircraft", "real_estate", "fine_art", "vehicle", "commercial_equipment", "precious_metals", "jewelry"] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];

export type ConditionStatus = "open" | "satisfied" | "waived" | "failed";
export type ConditionCategory = "verification" | "funding" | "inspection" | "documentation" | "legal" | "regulatory" | "custom";
export type FundingKind = "deposit" | "balance" | "disbursement";

export interface Transaction {
  id: string; reference: string; title: string; assetId: string; assetClass: AssetClass; templateKey: string;
  createdByOrgId: string; status: TxStatus; currency: string; priceMinor: number; depositMinor: number;
  targetClosingDate: string | null; approvalEpoch: number; version: number; createdAt: string; updatedAt: string;
}

export interface Participant {
  id: string; transactionId: string; organizationId: string; organizationName: string; organizationKind: string;
  jurisdiction: string; partyRole: PartyRole; leadUserName: string | null;
}

export interface ClosingCondition {
  id: string; transactionId: string; code: string; title: string; description: string; category: ConditionCategory;
  responsiblePartyRole: Exclude<PartyRole, "observer">; required: boolean; status: ConditionStatus;
  requiresEvidence: boolean; evidenceDocumentId: string | null; linkedVerificationId: string | null;
  linkedFundingKind: FundingKind | null; verificationKind: VerificationRecord["kind"] | null;
  verificationSubjectRole: "buyer" | "seller" | null; waiverReason: string | null; resolvedByName: string | null;
  resolvedAt: string | null; sortOrder: number; version: number;
}

export interface VerificationRecord {
  id: string; transactionId: string; subjectOrgId: string; subjectOrgName: string;
  kind: "kyc" | "kyb" | "proof_of_funds" | "sanctions_screening" | "payment_details" | "title_search";
  provider: string; status: "pending" | "in_review" | "verified" | "rejected" | "expired";
  providerReference: string; summary: string; amountMinor: number | null; currency: string | null;
  verifiedAt: string | null; expiresAt: string | null; createdAt: string;
}

export interface FundingConfirmation {
  id: string; transactionId: string; provider: string; kind: FundingKind; status: "pending" | "confirmed" | "rejected";
  amountMinor: number; currency: string; providerReference: string; approvalEpoch: number | null;
  confirmedAt: string | null; createdAt: string;
}

export interface DocumentVersion {
  id: string; documentId: string; version: number; fileName: string; mimeType: string; sizeBytes: number;
  sha256: string; uploadedByName: string | null; createdAt: string;
}

export interface TxDocument {
  id: string; transactionId: string; ownerOrgId: string; ownerOrgName: string; category: string; title: string;
  visibility: "all_parties" | "owner_only"; reviewStatus: "submitted" | "under_review" | "accepted" | "rejected";
  currentVersion: number; createdAt: string; updatedAt: string; versions: DocumentVersion[];
}

export interface ApprovalRecord {
  id: string; transactionId: string; kind: "legal_authorization" | "release_consent";
  partyRole: "buyer" | "seller" | "buyer_counsel" | "seller_counsel"; organizationId: string; organizationName: string;
  decidedByName: string; decision: "approve" | "revoke"; approvalEpoch: number; statement: string; createdAt: string;
}

export interface FxQuote {
  id: string; transactionId: string; provider: string; sellCurrency: string; buyCurrency: string;
  sellAmountMinor: number; buyAmountMinor: number; rate: string; marginBps: number;
  status: "indicative" | "accepted" | "expired" | "superseded"; validUntil: string; providerReference: string;
  acceptedAt: string | null; createdAt: string;
}

export interface SettlementLineItem {
  id: string; party: "buyer" | "seller"; direction: "debit" | "credit";
  category: string; description: string; payeeLabel: string; amountMinor: number; currency: string; sortOrder: number;
}

export interface SettlementSchedule {
  id: string; transactionId: string; currency: string; scheduledClosingAt: string | null; closingLocation: string;
  notes: string; items: SettlementLineItem[]; fee: ClosingFee | null;
}

/** Pay-at-closing CloseLayer software fee, consented to by one broker and paid from that broker's commission line. */
export interface ClosingFee {
  feeMinor: number; itemId: string | null; authorizedRole: "buyer_broker" | "seller_broker";
  authorizedOrgId: string; authorizedOrgName: string; authorizedAt: string;
}

export interface AuditEvent {
  id: string; seq: number; transactionId: string | null; organizationId: string | null; actorName: string | null;
  actorKind: "user" | "system" | "partner"; action: string; entityType: string; entityId: string | null;
  payload: Record<string, unknown>; hash: string; prevHash: string; createdAt: string;
}
