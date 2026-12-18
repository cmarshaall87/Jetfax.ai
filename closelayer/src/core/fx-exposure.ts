import { bpsOf, convertMinor, exponentOf } from "./money";

/**
 * Illustrative currency-exposure arithmetic: what an unhedged buyer pays for
 * the balance if the exchange rate moves between signing and closing.
 * Rates are quoted as "1 unit of the price currency = rate units of the
 * funding currency" (e.g. EUR/USD 1.10). Exact minor-unit arithmetic.
 *
 * Illustration only — not a quote. It excludes forward pricing, collateral,
 * provider fees and potential cancellation costs.
 */
export interface ExposureInput {
  priceMinor: number;
  priceCurrency: string;
  fundingCurrency: string;
  /** deposit already paid in the price currency, in basis points of price */
  depositBps: number;
  initialRate: string;
  closingRate: string;
}

export interface ExposureResult {
  balanceMinor: number;
  originalCostMinor: number;
  closingCostMinor: number;
  /** positive = additional cost to the buyer; negative = saving */
  differenceMinor: number;
  /** change in cost in basis points of the original balance cost */
  differenceBps: number;
}

const RATE_RE = /^\d{1,6}(\.\d{1,10})?$/;

export function currencyExposure(i: ExposureInput): ExposureResult {
  exponentOf(i.priceCurrency); exponentOf(i.fundingCurrency);
  if (!Number.isSafeInteger(i.priceMinor) || i.priceMinor <= 0) throw new RangeError("price must be a positive amount");
  if (!Number.isInteger(i.depositBps) || i.depositBps < 0 || i.depositBps > 10_000) throw new RangeError("deposit must be between 0% and 100%");
  for (const r of [i.initialRate, i.closingRate]) {
    if (!RATE_RE.test(r) || Number(r) <= 0) throw new RangeError("rates must be positive decimals");
  }
  const balanceMinor = i.priceMinor - bpsOf(i.priceMinor, i.depositBps);
  const originalCostMinor = convertMinor(balanceMinor, i.initialRate, i.priceCurrency, i.fundingCurrency);
  const closingCostMinor = convertMinor(balanceMinor, i.closingRate, i.priceCurrency, i.fundingCurrency);
  const differenceMinor = closingCostMinor - originalCostMinor;
  const differenceBps = originalCostMinor === 0 ? 0 : Number((BigInt(differenceMinor) * 10_000n) / BigInt(originalCostMinor));
  return { balanceMinor, originalCostMinor, closingCostMinor, differenceMinor, differenceBps };
}
