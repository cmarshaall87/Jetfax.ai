import type {
  ApprovalRecord, AuditEvent, ClosingCondition, ClosingFee, DocumentVersion, FundingConfirmation, FxQuote, Participant,
  SettlementLineItem, Transaction, TxDocument, VerificationRecord,
} from "@/core/types";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

export const mapTransaction = (r: Row): Transaction => ({
  id: r.id, reference: r.reference, title: r.title, assetId: r.asset_id, assetClass: r.asset_class, templateKey: r.template_key,
  createdByOrgId: r.created_by_org_id, status: r.status, currency: r.currency.trim(), priceMinor: r.price_minor,
  depositMinor: r.deposit_minor, targetClosingDate: r.target_closing_date, approvalEpoch: r.approval_epoch, version: r.version,
  createdAt: r.created_at, updatedAt: r.updated_at,
});

export const mapParticipant = (r: Row): Participant => ({
  id: r.id, transactionId: r.transaction_id, organizationId: r.organization_id, organizationName: r.org_name,
  organizationKind: r.org_kind, jurisdiction: r.org_jurisdiction, partyRole: r.party_role, leadUserName: r.lead_user_name ?? null,
});

export const mapCondition = (r: Row): ClosingCondition => ({
  id: r.id, transactionId: r.transaction_id, code: r.code, title: r.title, description: r.description, category: r.category,
  responsiblePartyRole: r.responsible_party_role, required: r.required, status: r.status, requiresEvidence: r.requires_evidence,
  evidenceDocumentId: r.evidence_document_id, linkedVerificationId: r.linked_verification_id, linkedFundingKind: r.linked_funding_kind,
  verificationKind: r.verification_kind, verificationSubjectRole: r.verification_subject_role,
  waiverReason: r.waiver_reason, resolvedByName: r.resolved_by_name ?? null, resolvedAt: r.resolved_at, sortOrder: r.sort_order, version: r.version,
});

export const mapVerification = (r: Row): VerificationRecord => ({
  id: r.id, transactionId: r.transaction_id, subjectOrgId: r.subject_org_id, subjectOrgName: r.subject_org_name ?? "",
  kind: r.kind, provider: r.provider, status: r.status, providerReference: r.provider_reference, summary: r.summary,
  amountMinor: r.amount_minor, currency: r.currency?.trim() ?? null, verifiedAt: r.verified_at, expiresAt: r.expires_at, createdAt: r.created_at,
});

export const mapFunding = (r: Row): FundingConfirmation => ({
  id: r.id, transactionId: r.transaction_id, provider: r.provider, kind: r.kind, status: r.status, amountMinor: r.amount_minor,
  currency: r.currency.trim(), providerReference: r.provider_reference, approvalEpoch: r.approval_epoch, confirmedAt: r.confirmed_at, createdAt: r.created_at,
});

export const mapVersion = (r: Row): DocumentVersion => ({
  id: r.id, documentId: r.document_id, version: r.version, fileName: r.file_name, mimeType: r.mime_type, sizeBytes: r.size_bytes,
  sha256: r.sha256, uploadedByName: r.uploaded_by_name ?? null, createdAt: r.created_at,
});

export const mapDocument = (r: Row, versions: DocumentVersion[]): TxDocument => ({
  id: r.id, transactionId: r.transaction_id, ownerOrgId: r.owner_org_id, ownerOrgName: r.owner_org_name ?? "", category: r.category,
  title: r.title, visibility: r.visibility, reviewStatus: r.review_status, currentVersion: r.current_version, createdAt: r.created_at,
  updatedAt: r.updated_at, versions,
});

export const mapApproval = (r: Row): ApprovalRecord => ({
  id: r.id, transactionId: r.transaction_id, kind: r.kind, partyRole: r.party_role, organizationId: r.organization_id,
  organizationName: r.org_name ?? "", decidedByName: r.decided_by_name ?? "", decision: r.decision, approvalEpoch: r.approval_epoch,
  statement: r.statement, createdAt: r.created_at,
});

export const mapFx = (r: Row): FxQuote => ({
  id: r.id, transactionId: r.transaction_id, provider: r.provider, sellCurrency: r.sell_currency.trim(), buyCurrency: r.buy_currency.trim(),
  sellAmountMinor: r.sell_amount_minor, buyAmountMinor: r.buy_amount_minor, rate: String(r.rate), marginBps: r.margin_bps,
  status: r.status === "indicative" && new Date(r.valid_until) <= new Date() ? "expired" : r.status,
  validUntil: r.valid_until, providerReference: r.provider_reference, acceptedAt: r.accepted_at, createdAt: r.created_at,
});

export const mapItem = (r: Row): SettlementLineItem => ({
  id: r.id, party: r.party, direction: r.direction, category: r.category, description: r.description, payeeLabel: r.payee_label,
  amountMinor: r.amount_minor, currency: r.currency.trim(), sortOrder: r.sort_order,
});

export const mapFee = (r: Row | undefined): ClosingFee | null => (r && r.fee_minor != null ? {
  feeMinor: Number(r.fee_minor), itemId: r.fee_item_id ?? null, authorizedRole: r.fee_authorized_role,
  authorizedOrgId: r.fee_authorized_org, authorizedOrgName: r.fee_org_name ?? "", authorizedAt: r.fee_authorized_at,
} : null);

export const mapAudit = (r: Row): AuditEvent => ({
  id: r.id, seq: r.seq, transactionId: r.transaction_id, organizationId: r.organization_id, actorName: r.actor_name ?? null,
  actorKind: r.actor_kind, action: r.action, entityType: r.entity_type, entityId: r.entity_id, payload: r.payload ?? {},
  hash: r.hash, prevHash: r.prev_hash, createdAt: r.created_at,
});
