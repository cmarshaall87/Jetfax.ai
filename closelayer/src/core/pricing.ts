/**
 * PROPOSED test pricing (to validate with brokers — not established rates).
 * CloseLayer charges for software only. Escrow, FX and insurance are quoted
 * and charged separately by the independent providers.
 *
 * Per-closing fees scale with deal size so a $100,000 boat is affordable.
 * Tier bounds and fees are in USD minor units (applied to the USD-equivalent price).
 */
export interface FeeTier { key: string; label: string; upToMinor: number | null; independentMinor: number; professionalMinor: number }

export const FEE_TIERS: FeeTier[] = [
  { key: "under_250k", label: "Up to $250,000", upToMinor: 25_000_000, independentMinor: 14_900, professionalMinor: 9_900 },
  { key: "under_1m", label: "$250,000 – $1 million", upToMinor: 100_000_000, independentMinor: 29_900, professionalMinor: 19_900 },
  { key: "under_5m", label: "$1 million – $5 million", upToMinor: 500_000_000, independentMinor: 49_900, professionalMinor: 39_900 },
  { key: "international", label: "Above $5 million or cross-border", upToMinor: null, independentMinor: 99_900, professionalMinor: 99_900 },
];

export function feeFor(priceMinorUsd: number, plan: "independent" | "professional" = "independent", crossBorder = false): { tier: FeeTier; feeMinor: number } {
  if (!Number.isSafeInteger(priceMinorUsd) || priceMinorUsd <= 0) throw new RangeError("price must be a positive amount");
  const tier = crossBorder ? FEE_TIERS.at(-1)! : FEE_TIERS.find((t) => t.upToMinor === null || priceMinorUsd <= t.upToMinor)!;
  return { tier, feeMinor: plan === "professional" ? tier.professionalMinor : tier.independentMinor };
}

/** Fee as basis points of a reference amount (e.g. price or commission), rounded down. */
export function bpsOfAmount(feeMinor: number, amountMinor: number): number {
  return amountMinor > 0 ? Math.floor((feeMinor * 10_000) / amountMinor) : 0;
}
