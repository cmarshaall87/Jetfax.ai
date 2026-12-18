import type { BillingProvider, BlockchainComplianceProvider, RailProvider, SignatureProvider } from "../types";
import { now, simId, stableRef } from "./util";

export const mockBridge: RailProvider = {
  key: "bridge_mock", vendor: "Bridge", category: "payments", mode: "mock",
  description: "Placeholder for a future payment-rail partner. Disabled in this prototype.",
  capabilities: ["Capability discovery only"],
  excluded: ["Payment initiation", "Account details", "Funds movement of any kind"],
  async getCapabilities() { return { enabled: false, reason: "Payment rails are not enabled. CloseLayer never initiates payments." }; },
};

export const mockCircle: RailProvider = {
  key: "circle_mock", vendor: "Circle", category: "stablecoin", mode: "mock",
  description: "Placeholder for a future regulated stablecoin settlement partner. Disabled in this prototype.",
  capabilities: ["Capability discovery only"],
  excluded: ["Wallet creation", "Wallet addresses", "Private-key custody", "Token transfers"],
  async getCapabilities() { return { enabled: false, reason: "No stablecoin or wallet functionality exists in this prototype." }; },
};

export const mockChainalysis: BlockchainComplianceProvider = {
  key: "chainalysis_mock", vendor: "Chainalysis", category: "blockchain_compliance", mode: "mock",
  description: "Simulated counterparty risk screening keyed by an opaque reference (no wallet addresses).",
  capabilities: ["Counterparty risk rating (simulated)"],
  excluded: ["Processing real wallet addresses", "Transaction monitoring"],
  async screenCounterparty() {
    return { riskRating: "low", simulated: true, note: "Simulated screening. No blockchain addresses are processed by this prototype." };
  },
};

export const mockDocuSign: SignatureProvider = {
  key: "docusign_mock", vendor: "DocuSign", category: "signatures", mode: "mock",
  description: "Simulated signature envelopes for closing documents.",
  capabilities: ["Envelope creation (simulated)", "Envelope status"],
  excluded: ["Legally binding signatures"],
  async createEnvelope({ documentTitle }) { return { envelopeRef: stableRef("DS-ENV", documentTitle, Date.now()), status: "sent", simulated: true }; },
  async getEnvelopeStatus(envelopeRef) { return { envelopeRef, status: "completed", simulated: true }; },
};

const PLANS = [
  { key: "starter" as const, name: "Starter", annualMinor: 480_000, currency: "EUR", seats: 3, features: ["Up to 3 active transactions", "Document vault", "Audit trail"] },
  { key: "professional" as const, name: "Professional", annualMinor: 1_800_000, currency: "EUR", seats: 10, features: ["Unlimited transactions", "Asset templates", "Partner integrations (sandbox-ready)", "Priority support"] },
  { key: "enterprise" as const, name: "Enterprise", annualMinor: 6_000_000, currency: "EUR", seats: 25, features: ["Private deployment", "SSO / SCIM (roadmap)", "Custom asset modules", "Dedicated success team"] },
];

export const mockStripe: BillingProvider = {
  key: "stripe_mock", vendor: "Stripe", category: "billing", mode: "mock",
  description: "Simulated SaaS subscription billing for CloseLayer licences (software fees only).",
  capabilities: ["Plans", "Plan changes (simulated)", "Invoices (simulated)"],
  excluded: ["Card collection", "Real charges", "Handling client transaction funds"],
  plans() { return PLANS; },
  async changePlan({ customerRef, plan }) {
    const p = PLANS.find((x) => x.key === plan);
    if (!p) throw new Error("unknown plan");
    return {
      provider: this.key, eventId: simId("evt"), type: "subscription.updated", occurredAt: now(), simulated: true,
      data: { customerRef, plan, status: "active", amountMinor: p.annualMinor, currency: p.currency, seats: p.seats,
        currentPeriodEnd: new Date(Date.now() + 365 * 86400_000).toISOString() },
    };
  },
  async listInvoices(customerRef, plan) {
    const p = PLANS.find((x) => x.key === plan) ?? PLANS[0]!;
    const year = new Date().getUTCFullYear();
    return [0, 1].map((i) => ({
      id: stableRef("in", customerRef, i), number: `CL-SIM-${year - i}-${String(1000 + i).padStart(4, "0")}`,
      amountMinor: p.annualMinor, currency: p.currency, status: i === 0 ? "open" as const : "paid" as const,
      periodStart: `${year - i}-01-01`, simulated: true as const,
    }));
  },
};
