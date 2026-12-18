import type { EscrowProvider } from "../types";
import { now, simId, stableRef } from "./util";

export const mockPayKeeper: EscrowProvider = {
  key: "paykeeper_mock", vendor: "PayKeeper", category: "escrow", mode: "mock",
  description: "Simulated escrow partner. Reports funding status and records the partner's own settlement confirmation.",
  capabilities: ["Funding status (deposit / balance)", "Receive party-authorization evidence", "Disbursement confirmation status"],
  excluded: ["Moving or releasing funds", "Account or payment instructions", "Platform-initiated release"],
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
  async getDisbursementStatus({ transactionRef, approvalEpoch, acknowledgementRef, amountMinor, currency }) {
    return {
      provider: this.key, eventId: simId("evt"), type: "disbursement.status", occurredAt: now(), simulated: true,
      data: { kind: "disbursement", status: acknowledgementRef ? "confirmed" : "pending", amountMinor, currency,
        providerReference: stableRef("PK-DSB", transactionRef, approvalEpoch), approvalEpoch },
    };
  },
};
