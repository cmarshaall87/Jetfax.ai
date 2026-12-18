/**
 * Replaceable partner-provider interfaces.
 *
 * CloseLayer is fiat-only transaction-coordination software. Design
 * constraints (deliberate):
 *  - No interface exposes a method that moves money, executes an FX trade,
 *    binds insurance, creates payment instructions, or displays bank details.
 *  - Contracted institutions retain custody, execute transactions and
 *    authorize disbursements under their own controls. CloseLayer asks them
 *    for STATUS, presents party authorizations as evidence, and records their
 *    independent confirmations.
 *  - No cryptocurrency, stablecoin, wallet or blockchain functionality exists.
 *  - Only mock adapters exist. Vendors named here are CANDIDATE partners under
 *    evaluation, not confirmed partnerships. Future sandbox adapters must be
 *    written from each vendor's official documentation and contract; no
 *    vendor endpoints are assumed here.
 */
export type ProviderCategory = "escrow" | "identity" | "signatures" | "fx" | "protection" | "brokerage_systems" | "billing";

export interface ProviderInfo {
  key: string;
  vendor: string;
  category: ProviderCategory;
  mode: "mock";
  /** Commercial status of the named vendor. Nothing here is a confirmed partnership. */
  partnerStatus: "candidate" | "generic";
  description: string;
  capabilities: string[];
  /** Explicitly out of scope for this prototype. */
  excluded: string[];
  /** Other candidate institutions for the same role (no adapter, API availability unconfirmed). */
  alternatives?: { vendor: string; note: string }[];
  /** Points to confirm before any partnership. */
  diligence?: string[];
}

export interface PartnerEvent<T> {
  provider: string;
  eventId: string;
  type: string;
  occurredAt: string;
  simulated: true;
  data: T;
}

export interface EscrowProvider extends ProviderInfo {
  getFundingStatus(input: { transactionRef: string; kind: "deposit" | "balance"; expectedAmountMinor: number; currency: string }):
    Promise<PartnerEvent<{ kind: "deposit" | "balance"; status: "confirmed" | "pending"; amountMinor: number; currency: string; providerReference: string }>>;
  submitAuthorizationEvidence(input: { transactionRef: string; approvalEpoch: number; approvals: { kind: string; partyRole: string; decidedBy: string; at: string }[]; scheduleDigest: string }):
    Promise<{ acknowledgementRef: string; acceptedForReview: boolean; simulated: true }>;
  /**
   * Status of the independent, out-of-band confirmation of the escrow
   * provider's receiving account details (e.g. call-back to a known number).
   * The details themselves are delivered by the escrow provider directly and
   * never pass through, or are displayed by, CloseLayer.
   */
  verifyPaymentDetailsChannel(input: { transactionRef: string; subjectName: string }):
    Promise<PartnerEvent<{ status: "verified" | "in_review" | "rejected"; providerReference: string; summary: string; expiresAt: string | null }>>;
  getDisbursementStatus(input: { transactionRef: string; approvalEpoch: number; acknowledgementRef: string; amountMinor: number; currency: string }):
    Promise<PartnerEvent<{ kind: "disbursement"; status: "confirmed" | "pending"; amountMinor: number; currency: string; providerReference: string; approvalEpoch: number }>>;
}

export interface IdentityProvider extends ProviderInfo {
  requestVerification(input: { subjectRef: string; subjectName: string; kind: "kyc" | "kyb" | "proof_of_funds" | "sanctions_screening" | "title_search" }):
    Promise<PartnerEvent<{ status: "verified" | "in_review" | "rejected"; providerReference: string; summary: string; expiresAt: string | null }>>;
}

export interface SignatureProvider extends ProviderInfo {
  createEnvelope(input: { documentTitle: string; signerRoles: string[] }): Promise<{ envelopeRef: string; status: "sent"; simulated: true }>;
  getEnvelopeStatus(envelopeRef: string): Promise<{ envelopeRef: string; status: "sent" | "completed"; simulated: true }>;
}

export interface FxProvider extends ProviderInfo {
  getIndicativeQuote(input: { sellCurrency: string; buyCurrency: string; buyAmountMinor: number }):
    Promise<{ rate: string; sellAmountMinor: number; buyAmountMinor: number; marginBps: number; validUntil: string; providerReference: string; simulated: true }>;
}

export interface ProtectionOption {
  key: string;
  label: string;
  /** Who the policy would actually protect: the escrow provider is NOT the same as the buyer or seller. */
  insured: "escrow_provider" | "buyer" | "seller" | "both_principals";
  covers: string;
  indicativeLimitMinor: number | null;
  currency: string;
  /** Always "indicative": nothing is bound, placed or confirmed by this prototype. */
  status: "indicative_not_bound";
  requiresWrittenConfirmation: string[];
}

export interface ProtectionProvider extends ProviderInfo {
  getIndicativeOptions(input: { transactionRef: string; assetClass: string; amountMinor: number; currency: string }):
    Promise<{ options: ProtectionOption[]; providerReference: string; simulated: true; disclaimer: string }>;
}

export interface BrokerageSystemConnector extends ProviderInfo {
  /** Describes how a deal record from a brokerage's existing CRM maps onto a closing room. */
  describeImport(): { sourceFields: { source: string; target: string }[]; formats: string[] };
}

export interface BillingPlan {
  key: "starter" | "professional" | "enterprise";
  name: string;
  audience: string;
  priceMinor: number;
  currency: string;
  interval: "month" | "year";
  seats: number;
  features: string[];
}

export interface BillingProvider extends ProviderInfo {
  plans(): BillingPlan[];
  /** Proposed per-closing technology fees (software only; partner charges are disclosed and billed by partners). */
  transactionFees(): { key: string; label: string; independentMinor: number; professionalMinor: number; currency: string }[];
  changePlan(input: { customerRef: string; plan: "starter" | "professional" | "enterprise" }):
    Promise<PartnerEvent<{ customerRef: string; plan: string; status: "active"; amountMinor: number; currency: string; interval: "month" | "year"; seats: number; currentPeriodEnd: string }>>;
  listInvoices(customerRef: string, plan: string): Promise<{ id: string; number: string; amountMinor: number; currency: string; status: "paid" | "open"; periodStart: string; simulated: true }[]>;
}

export interface IntegrationRegistry {
  escrow: EscrowProvider;
  identity: IdentityProvider;
  signatures: SignatureProvider;
  protection: ProtectionProvider;
  brokerageSystems: BrokerageSystemConnector;
  fx: FxProvider;
  billing: BillingProvider;
}
