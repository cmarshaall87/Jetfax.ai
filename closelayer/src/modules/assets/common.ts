import { z } from "zod";
import type { ConditionTemplate } from "./types";

export const idText = (label: string, re: RegExp = /^[A-Za-z0-9][A-Za-z0-9 .\-/]{1,63}$/) =>
  z.string().trim().regex(re, `${label} has an invalid format`);
export const optText = z.string().trim().max(120).optional().transform((v) => v || undefined);

/** Conditions every high-value transaction carries, regardless of asset class. */
export const BASELINE_CONDITIONS: ConditionTemplate[] = [
  { code: "buyer.kyb", title: "Buyer KYC / KYB verification", description: "Identity and beneficial-ownership review of the buyer by the identity partner.", category: "verification", responsible: "buyer_counsel", required: true, verification: { kind: "kyb", subject: "buyer" } },
  { code: "seller.kyb", title: "Seller KYC / KYB verification", description: "Identity and beneficial-ownership review of the seller by the identity partner.", category: "verification", responsible: "seller_counsel", required: true, verification: { kind: "kyb", subject: "seller" } },
  { code: "buyer.proof_of_funds", title: "Proof of funds confirmed by partner institution", description: "A partner institution confirms the buyer holds sufficient funds.", category: "verification", responsible: "buyer_counsel", required: true, verification: { kind: "proof_of_funds", subject: "buyer" } },
  { code: "parties.sanctions", title: "Sanctions & PEP screening — all parties", description: "Screening of every party against consolidated sanctions and PEP lists.", category: "verification", responsible: "buyer_counsel", required: true, verification: { kind: "sanctions_screening", subject: "buyer" } },
  { code: "funding.payment_details", title: "Escrow payment details independently verified", description: "The buyer confirms the escrow provider's receiving-account details directly with the escrow provider through an independently authenticated channel. CloseLayer never displays or relays bank details, so payment instructions cannot be altered in transit.", category: "verification", responsible: "buyer_counsel", required: true, verification: { kind: "payment_details", subject: "buyer" } },
  { code: "funding.deposit", title: "Deposit confirmed by escrow partner", description: "The escrow partner confirms receipt of the deposit into its own client account.", category: "funding", responsible: "escrow_agent", required: true, fundingKind: "deposit" },
  { code: "protection.written_confirmation", title: "Transaction protection confirmed in writing (if elected)", description: "Only where the parties elect independently underwritten protection: the insurer's written confirmation of the insured / loss payee, limits, deductibles and exclusions is filed. Until then the transaction must not be described as insured.", category: "documentation", responsible: "buyer_counsel", required: false, requiresEvidence: true },
  { code: "funding.balance", title: "Balance funds confirmed by escrow partner", description: "The escrow partner confirms receipt of the balance of the purchase price.", category: "funding", responsible: "escrow_agent", required: true, fundingKind: "balance" },
];

export const withBaseline = (specific: ConditionTemplate[]): ConditionTemplate[] => {
  const base = BASELINE_CONDITIONS.filter((b) => b.code !== "funding.balance");
  const balance = BASELINE_CONDITIONS.find((b) => b.code === "funding.balance")!;
  return [...base, ...specific, balance];
};
