import type { BillingPlan, BillingProvider, BrokerageSystemConnector, ProtectionProvider, SignatureProvider } from "../types";
import { now, simId, stableRef } from "./util";

export const mockDocuSign: SignatureProvider = {
  key: "docusign_mock", vendor: "DocuSign", category: "signatures", mode: "mock", partnerStatus: "candidate",
  description: "Simulated signature envelopes for closing documents.",
  capabilities: ["Envelope creation (simulated)", "Envelope status"],
  excluded: ["Legally binding signatures"],
  async createEnvelope({ documentTitle }) { return { envelopeRef: stableRef("DS-ENV", documentTitle, Date.now()), status: "sent", simulated: true }; },
  async getEnvelopeStatus(envelopeRef) { return { envelopeRef, status: "completed", simulated: true }; },
};

const DISCLAIMER =
  "Indicative options only. Nothing is placed, bound or confirmed. A transaction must never be described as insured without written " +
  "confirmation of the insurer, the insured or beneficiary, limits, deductibles and exclusions. Insurance that covers the escrow provider " +
  "does not necessarily reimburse the buyer or seller.";

export const mockMarsh: ProtectionProvider = {
  key: "marsh_mock", vendor: "Marsh", category: "protection", mode: "mock", partnerStatus: "candidate",
  description: "Simulated access to independently underwritten transaction protection (preferred structuring-broker candidate). CloseLayer never underwrites, sells or advises on insurance.",
  capabilities: ["Indicative protection options for discussion", "Written-confirmation checklist"],
  excluded: ["Binding or placing cover", "Underwriting", "Claims handling", "Advertising a transaction as insured"],
  alternatives: [{ vendor: "Beazley", note: "Potential specialty underwriter for crime, cyber and financial-fraud cover; to be evaluated with the broker." }],
  diligence: ["Who is insured and who is the loss payee", "Limits, deductibles and exclusions", "Per-transaction eligibility", "Regulatory status of any referral arrangement"],
  async getIndicativeOptions({ transactionRef, amountMinor, currency }) {
    const confirm = ["Insurer and policy number", "Named insured / loss payee", "Limit and deductible", "Exclusions and conditions precedent", "Period of cover"];
    return {
      providerReference: stableRef("MSH", transactionRef, Date.now()), simulated: true, disclaimer: DISCLAIMER,
      options: [
        { key: "escrow_crime", label: "Escrow provider's commercial crime / fidelity cover", insured: "escrow_provider",
          covers: "Employee dishonesty and third-party fraud affecting funds held by the escrow provider.", indicativeLimitMinor: null, currency,
          status: "indicative_not_bound", requiresWrittenConfirmation: confirm },
        { key: "transaction_fraud", label: "Transaction-specific payment-fraud protection", insured: "both_principals",
          covers: "Eligible losses from fraudulent payment diversion on this transaction, subject to underwriting.", indicativeLimitMinor: amountMinor, currency,
          status: "indicative_not_bound", requiresWrittenConfirmation: confirm },
        { key: "title_defect", label: "Title / encumbrance indemnity (where available for the asset class)", insured: "buyer",
          covers: "Undisclosed liens or registry defects, subject to the asset class and jurisdiction.", indicativeLimitMinor: amountMinor, currency,
          status: "indicative_not_bound", requiresWrittenConfirmation: confirm },
      ],
    };
  },
};

export const mockBrokerageConnector: BrokerageSystemConnector = {
  key: "brokerage_import_mock", vendor: "Existing brokerage CRM", category: "brokerage_systems", mode: "mock", partnerStatus: "generic",
  description: "Vendor-neutral connector concept: brokers keep their CRM, listings and purchase agreements; a deal record is mapped into a closing room instead of being re-keyed.",
  capabilities: ["Field mapping for a deal record (simulated)", "Purchase agreement upload into the vault"],
  excluded: ["Replacing the CRM or listings", "Two-way sync with any named CRM vendor"],
  describeImport() {
    return {
      formats: ["CSV export", "Signed purchase-agreement PDF", "Future: vendor API adapters built from official documentation"],
      sourceFields: [
        { source: "Vessel / asset name", target: "Asset name" },
        { source: "IMO / HIN / registration", target: "Asset identifiers" },
        { source: "Agreed price and currency", target: "Transaction price" },
        { source: "Deposit terms", target: "Deposit" },
        { source: "Buyer, seller, co-broker", target: "Participants (by invitation)" },
        { source: "Commission split", target: "Settlement schedule: commission line items" },
        { source: "Closing date", target: "Target closing date" },
      ],
    };
  },
};

const PLANS: BillingPlan[] = [
  { key: "starter", name: "Independent brokerage", audience: "Independent brokers and dealers", priceMinor: 59_900, currency: "USD", interval: "month", seats: 5,
    features: ["Unlimited closing rooms", "Standard asset checklists", "Document vault and audit record", "Partner status tracking"] },
  { key: "professional", name: "Enterprise brokerage licence", audience: "Multi-office brokerages", priceMinor: 6_000_000, currency: "USD", interval: "year", seats: 50,
    features: ["Everything in Independent", "Custom closing templates", "CRM import mapping", "Priority support"] },
  { key: "enterprise", name: "Platform & API", audience: "Marketplaces, family offices, white-label", priceMinor: 15_000_000, currency: "USD", interval: "year", seats: 250,
    features: ["Enterprise API licence", "White-label closing rooms", "Private deployment", "Dedicated success team"] },
];

const FEES = [
  { key: "standard", label: "Standard transaction technology fee", fromMinor: 150_000, toMinor: 500_000, currency: "USD" },
  { key: "complex", label: "Complex international transaction workflow", fromMinor: 500_000, toMinor: 1_500_000, currency: "USD" },
  { key: "white_label", label: "White-label implementation (one-off)", fromMinor: 1_000_000, toMinor: 5_000_000, currency: "USD" },
];

export const mockStripe: BillingProvider = {
  key: "stripe_mock", vendor: "Stripe", category: "billing", mode: "mock", partnerStatus: "candidate",
  description: "Simulated SaaS billing for CloseLayer software only. Escrow, FX and insurance charges are disclosed and billed separately by those providers.",
  capabilities: ["Plans", "Plan changes (simulated)", "Invoices (simulated)"],
  excluded: ["Card collection", "Real charges", "Handling client transaction funds", "Revenue share on partner charges (requires legal review)"],
  plans() { return PLANS; },
  transactionFees() { return FEES; },
  async changePlan({ customerRef, plan }) {
    const p = PLANS.find((x) => x.key === plan);
    if (!p) throw new Error("unknown plan");
    const periodDays = p.interval === "month" ? 30 : 365;
    return {
      provider: this.key, eventId: simId("evt"), type: "subscription.updated", occurredAt: now(), simulated: true,
      data: { customerRef, plan, status: "active", amountMinor: p.priceMinor, currency: p.currency, interval: p.interval, seats: p.seats,
        currentPeriodEnd: new Date(Date.now() + periodDays * 86400_000).toISOString() },
    };
  },
  async listInvoices(customerRef, plan) {
    const p = PLANS.find((x) => x.key === plan) ?? PLANS[0]!;
    const d = new Date();
    return [0, 1].map((i) => {
      const start = p.interval === "month" ? new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)) : new Date(Date.UTC(d.getUTCFullYear() - i, 0, 1));
      return {
        id: stableRef("in", customerRef, i), number: `CL-SIM-${start.toISOString().slice(0, 7)}-${String(1000 + i)}`,
        amountMinor: p.priceMinor, currency: p.currency, status: i === 0 ? "open" as const : "paid" as const,
        periodStart: start.toISOString().slice(0, 10), simulated: true as const,
      };
    });
  },
};
