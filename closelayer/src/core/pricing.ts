/**
 * PROPOSED test pricing (to validate with brokers — not established rates).
 *
 * Pay at closing: no subscription and nothing upfront. The CloseLayer software
 * fee is a FIXED amount by deal size (never a percentage of commission). With
 * the broker's recorded consent, the independent escrow provider pays it out of
 * that broker's commission disbursement at settlement. If the deal does not
 * close, nothing is payable. CloseLayer never holds or moves client funds.
 *
 * The same nominal price points apply in USD, EUR, GBP and CHF (local price
 * points); other deal currencies are invoiced separately instead of deducted.
 * Bounds and fees are in minor units of the deal currency.
 */
export interface FeeTier { key: string; label: string; upToMinor: number | null; feeMinor: number }

export const FEE_TIERS: FeeTier[] = [
  { key: "under_250k", label: "Up to 250,000", upToMinor: 25_000_000, feeMinor: 19_900 },
  { key: "under_1m", label: "250,000 – 1 million", upToMinor: 100_000_000, feeMinor: 29_900 },
  { key: "under_5m", label: "1 – 5 million", upToMinor: 500_000_000, feeMinor: 59_900 },
  { key: "under_15m", label: "5 – 15 million", upToMinor: 1_500_000_000, feeMinor: 99_900 },
  { key: "above_15m", label: "Above 15 million", upToMinor: null, feeMinor: 199_900 },
];

/** Currencies in which the fee can be deducted at closing (nominal price points). */
export const FEE_CURRENCIES = ["USD", "EUR", "GBP", "CHF"] as const;
export function feeDeductible(currency: string): boolean {
  return (FEE_CURRENCIES as readonly string[]).includes(currency);
}

export function feeFor(priceMinor: number): { tier: FeeTier; feeMinor: number } {
  if (!Number.isSafeInteger(priceMinor) || priceMinor <= 0) throw new RangeError("price must be a positive amount");
  const tier = FEE_TIERS.find((t) => t.upToMinor === null || priceMinor <= t.upToMinor)!;
  return { tier, feeMinor: tier.feeMinor };
}

/** Fee as basis points of a reference amount (e.g. price or commission), rounded down. */
export function bpsOfAmount(feeMinor: number, amountMinor: number): number {
  return amountMinor > 0 ? Math.floor((feeMinor * 10_000) / amountMinor) : 0;
}

/**
 * Internal planning model (assumptions, not forecasts): annual operating result
 * including abandoned deals, free introductory closings, fixed overhead and
 * customer acquisition. Whole-dollar inputs; rounding is to whole dollars.
 */
export interface StressInput {
  initiated: number; completionPct: number; feeUsd: number; freePct: number;
  variablePerInitiatedUsd: number; variablePerCompletedUsd: number; fixedUsd: number; acquisitionUsd: number;
}
export function stressTest(i: StressInput) {
  const completed = Math.round((i.initiated * i.completionPct) / 100);
  const paid = completed - Math.round((completed * i.freePct) / 100);
  const revenue = paid * i.feeUsd;
  const variable = i.initiated * i.variablePerInitiatedUsd + completed * i.variablePerCompletedUsd;
  const result = revenue - variable - i.fixedUsd - i.acquisitionUsd;
  return { completed, paid, revenue, variable, result };
}

/** Published-benchmark style fee: percentage with minimum and maximum (minor units). */
export function percentWithBounds(priceMinor: number, bps: number, minMinor: number, maxMinor: number): number {
  return Math.min(maxMinor, Math.max(minMinor, Math.floor((priceMinor * bps) / 10_000)));
}
