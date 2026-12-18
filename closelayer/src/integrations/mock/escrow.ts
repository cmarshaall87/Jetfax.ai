import type { EscrowProvider } from "../types";
import { now, simId, stableRef } from "./util";

export const mockPayKeeper: EscrowProvider = {
  key: "paykeeper_mock", vendor: "PayKeeper", category: "escrow", mode: "mock", partnerStatus: "candidate",
  description: "Simulated independent escrow provider (technology-integration candidate). Holds funds in its own accounts, reports funding status and makes its own disbursement decision; CloseLayer records its confirmations.",
  capabilities: ["Funding status (deposit / balance)", "Independent payment-details verification status", "Receive party-authorization evidence", "Disbursement confirmation status"],
  excluded: ["Moving or releasing funds", "Displaying or relaying bank details", "Platform-initiated release", "CloseLayer-held accounts"],
  alternatives: [
    { vendor: "Ocorian", note: "Institutional independent escrow across yachts, art, real estate and corporate transactions. API availability to be confirmed." },
    { vendor: "Jaffa & Co", note: "Specialist legal escrow and completion for superyachts, aircraft, art and collector vehicles." },
    { vendor: "ZEDRA", note: "International independent escrow and paying-agent services; alternative for cross-border and family-office clients." },
  ],
  diligence: ["Licences and permitted jurisdictions", "Transaction limits ($10m–$100m)", "Fiat-only processing", "Pricing and contractual liability", "API / sandbox access"],
  async getFundingStatus({ transactionRef, kind, expectedAmountMinor, currency }) {
    return {
      provider: this.key, eventId: simId("evt"), type: "funding.status", occurredAt: now(), simulated: true,
      data: { kind, status: "confirmed", amountMinor: expectedAmountMinor, currency, providerReference: stableRef("PK", transactionRef, kind) },
    };
  },
  async submitAuthorizationEvidence({ transactionRef, approvalEpoch, approvals }) {
    // A real partner would review the evidence under its own controls.
    return { acknowledgementRef: stableRef("PK-ACK", transactionRef, approvalEpoch), acceptedForReview: approvals.length === 4, simulated: true };
  },
  async verifyPaymentDetailsChannel({ transactionRef }) {
    return {
      provider: this.key, eventId: simId("evt"), type: "payment_details.verified", occurredAt: now(), simulated: true,
      data: {
        status: "verified", providerReference: stableRef("PK-PDV", transactionRef, Date.now()),
        summary: "Escrow provider confirmed its receiving-account details to the buyer through an independently authenticated channel (simulated). CloseLayer never displays or relays bank details.",
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString(),
      },
    };
  },
  async getDisbursementStatus({ transactionRef, approvalEpoch, acknowledgementRef, amountMinor, currency }) {
    return {
      provider: this.key, eventId: simId("evt"), type: "disbursement.status", occurredAt: now(), simulated: true,
      data: { kind: "disbursement", status: acknowledgementRef ? "confirmed" : "pending", amountMinor, currency,
        providerReference: stableRef("PK-DSB", transactionRef, approvalEpoch), approvalEpoch },
    };
  },
};
