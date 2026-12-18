import type { IdentityProvider } from "../types";
import { now, simId, stableRef } from "./util";

const SUMMARY: Record<string, string> = {
  kyc: "Identity documents and liveness check reviewed (simulated result).",
  kyb: "Entity registry extract, directors and UBO declaration reviewed (simulated result).",
  proof_of_funds: "Partner institution confirmation of available funds received (simulated result).",
  sanctions_screening: "Parties screened against consolidated sanctions and PEP lists — no matches (simulated).",
  title_search: "Registry search completed — no undisclosed encumbrances (simulated).",
};

export const mockSumsub: IdentityProvider = {
  key: "sumsub_mock", vendor: "Sumsub", category: "identity", mode: "mock", partnerStatus: "candidate",
  description: "Simulated identity, KYB, screening and registry-search results. Onboarding is coordinated, but each institution applies its own KYC requirements.",
  capabilities: ["KYC / KYB", "Sanctions & PEP screening", "Proof-of-funds attestation (partner)", "Registry search (partner)"],
  excluded: ["Processing real identity documents", "Storing biometric data", "Replacing an institution's own KYC decision"],
  async requestVerification({ subjectRef, kind }) {
    const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 180).toISOString();
    return {
      provider: this.key, eventId: simId("evt"), type: "verification.completed", occurredAt: now(), simulated: true,
      data: { status: "verified", providerReference: stableRef("SS", subjectRef, kind, Date.now()), summary: SUMMARY[kind] ?? "Simulated result.", expiresAt: expires },
    };
  },
};
