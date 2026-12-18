/**
 * Replaceable partner-provider interfaces.
 *
 * Design constraints (deliberate):
 *  - No interface exposes a method that moves money, creates payment
 *    instructions, generates wallet addresses or holds private keys.
 *  - Escrow providers are asked for STATUS and are PRESENTED with evidence
 *    of party authorizations; the partner decides and executes under its own
 *    regulated controls. CloseLayer only records the partner's confirmation.
 *  - Only mock adapters exist. Future sandbox adapters must be written from
 *    each vendor's official documentation; no vendor endpoints are assumed here.
 */
export type ProviderCategory = "escrow" | "payments" | "stablecoin" | "identity" | "blockchain_compliance" | "signatures" | "fx" | "billing";

export interface ProviderInfo {
  key: string;
  vendor: string;
  category: ProviderCategory;
  mode: "mock";
  description: string;
  capabilities: string[];
  /** Explicitly out of scope for this prototype. */
  excluded: string[];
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
  getDisbursementStatus(input: { transactionRef: string; approvalEpoch: number; acknowledgementRef: string; amountMinor: number; currency: string }):
    Promise<PartnerEvent<{ kind: "disbursement"; status: "confirmed" | "pending"; amountMinor: number; currency: string; providerReference: string; approvalEpoch: number }>>;
}

export interface IdentityProvider extends ProviderInfo {
  requestVerification(input: { subjectRef: string; subjectName: string; kind: "kyc" | "kyb" | "proof_of_funds" | "sanctions_screening" | "title_search" }):
    Promise<PartnerEvent<{ status: "verified" | "in_review" | "rejected"; providerReference: string; summary: string; expiresAt: string | null }>>;
}

export interface BlockchainComplianceProvider extends ProviderInfo {
  screenCounterparty(input: { counterpartyRef: string }): Promise<{ riskRating: "low" | "medium" | "high"; simulated: true; note: string }>;
}

export interface SignatureProvider extends ProviderInfo {
  createEnvelope(input: { documentTitle: string; signerRoles: string[] }): Promise<{ envelopeRef: string; status: "sent"; simulated: true }>;
  getEnvelopeStatus(envelopeRef: string): Promise<{ envelopeRef: string; status: "sent" | "completed"; simulated: true }>;
}

export interface FxProvider extends ProviderInfo {
  getIndicativeQuote(input: { sellCurrency: string; buyCurrency: string; buyAmountMinor: number }):
    Promise<{ rate: string; sellAmountMinor: number; buyAmountMinor: number; marginBps: number; validUntil: string; providerReference: string; simulated: true }>;
}

export interface RailProvider extends ProviderInfo {
  getCapabilities(): Promise<{ enabled: false; reason: string }>;
}

export interface BillingProvider extends ProviderInfo {
  plans(): { key: "starter" | "professional" | "enterprise"; name: string; annualMinor: number; currency: string; seats: number; features: string[] }[];
  changePlan(input: { customerRef: string; plan: "starter" | "professional" | "enterprise" }):
    Promise<PartnerEvent<{ customerRef: string; plan: string; status: "active"; amountMinor: number; currency: string; seats: number; currentPeriodEnd: string }>>;
  listInvoices(customerRef: string, plan: string): Promise<{ id: string; number: string; amountMinor: number; currency: string; status: "paid" | "open"; periodStart: string; simulated: true }[]>;
}

export interface IntegrationRegistry {
  escrow: EscrowProvider;
  payments: RailProvider;
  stablecoin: RailProvider;
  identity: IdentityProvider;
  blockchainCompliance: BlockchainComplianceProvider;
  signatures: SignatureProvider;
  fx: FxProvider;
  billing: BillingProvider;
}
