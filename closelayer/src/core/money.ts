/**
 * Exact money arithmetic. Amounts are integers in minor units (e.g. cents).
 * FX conversion uses BigInt scaled arithmetic with banker's rounding.
 * No floating point is used for any monetary calculation.
 */
export const CURRENCY_EXPONENT: Record<string, number> = {
  EUR: 2, USD: 2, GBP: 2, CHF: 2, SGD: 2, HKD: 2, AED: 2, JPY: 0,
};
export const SUPPORTED_CURRENCIES = Object.keys(CURRENCY_EXPONENT) as readonly string[];

export class MoneyError extends Error {}

export function exponentOf(currency: string): number {
  const e = CURRENCY_EXPONENT[currency];
  if (e === undefined) throw new MoneyError(`unsupported currency ${currency}`);
  return e;
}

export function assertMinor(value: number): number {
  if (!Number.isSafeInteger(value)) throw new MoneyError(`amount must be a safe integer of minor units, got ${value}`);
  return value;
}

/** Parse a user-entered major-unit string ("25,000,000.00") into minor units without floats. */
export function parseMajorToMinor(input: string, currency: string): number {
  const exp = exponentOf(currency);
  const cleaned = input.trim().replace(/[,\s_']/g, "");
  const m = cleaned.match(/^(\d+)(?:\.(\d+))?$/);
  if (!m) throw new MoneyError("enter a positive amount, e.g. 25000000.00");
  const whole = m[1]!;
  const frac = m[2] ?? "";
  if (frac.length > exp) throw new MoneyError(`${currency} supports at most ${exp} decimal places`);
  const minor = BigInt(whole) * 10n ** BigInt(exp) + BigInt(frac.padEnd(exp, "0") || "0");
  if (minor > BigInt(Number.MAX_SAFE_INTEGER)) throw new MoneyError("amount too large");
  return Number(minor);
}

/** Format minor units for display, e.g. 2500000000, "EUR" -> "€25,000,000.00" */
export function formatMoney(minor: number, currency: string, opts: { compact?: boolean } = {}): string {
  assertMinor(minor);
  const exp = exponentOf(currency);
  const neg = minor < 0;
  const abs = BigInt(Math.abs(minor));
  const scale = 10n ** BigInt(exp);
  const whole = abs / scale;
  const frac = abs % scale;
  if (opts.compact) {
    const units = Number(whole);
    const sym = currencySymbol(currency);
    const fmt = (v: number, s: string) => `${neg ? "−" : ""}${sym}${v.toLocaleString("en-GB", { maximumFractionDigits: 2 })}${s}`;
    if (units >= 1_000_000_000) return fmt(Math.trunc(units / 10_000_000) / 100, "bn");
    if (units >= 1_000_000) return fmt(Math.trunc(units / 10_000) / 100, "m");
    if (units >= 10_000) return fmt(Math.trunc(units / 10) / 100, "k");
  }
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fracStr = exp > 0 ? "." + frac.toString().padStart(exp, "0") : "";
  return `${neg ? "−" : ""}${currencySymbol(currency)}${wholeStr}${fracStr}`;
}

export function currencySymbol(currency: string): string {
  return ({ EUR: "€", USD: "US$", GBP: "£", CHF: "CHF ", SGD: "S$", HKD: "HK$", AED: "AED ", JPY: "¥" } as Record<string, string>)[currency] ?? `${currency} `;
}

/** Parse a decimal string into [scaled BigInt, scale]. */
function parseDecimal(rate: string): { value: bigint; scale: number } {
  const m = rate.trim().match(/^(\d+)(?:\.(\d+))?$/);
  if (!m) throw new MoneyError(`invalid decimal ${rate}`);
  const frac = m[2] ?? "";
  return { value: BigInt(m[1]! + frac), scale: frac.length };
}

/** Divide with round-half-to-even. */
export function divRoundHalfEven(n: bigint, d: bigint): bigint {
  if (d <= 0n) throw new MoneyError("divisor must be positive");
  const neg = n < 0n;
  const a = neg ? -n : n;
  const q = a / d;
  const r = a % d;
  let res = q;
  if (r * 2n > d || (r * 2n === d && q % 2n === 1n)) res = q + 1n;
  return neg ? -res : res;
}

/**
 * Convert an amount using a rate quoted as "1 unit of `from` = `rate` units of `to`".
 * Handles different currency exponents exactly.
 */
export function convertMinor(amountMinor: number, rate: string, from: string, to: string): number {
  assertMinor(amountMinor);
  const { value, scale } = parseDecimal(rate);
  if (value === 0n) throw new MoneyError("rate must be positive");
  const ef = exponentOf(from);
  const et = exponentOf(to);
  // result_minor = amount_minor / 10^ef * rate * 10^et
  const numerator = BigInt(amountMinor) * value * 10n ** BigInt(et);
  const denominator = 10n ** BigInt(scale + ef);
  const out = divRoundHalfEven(numerator, denominator);
  if (out > BigInt(Number.MAX_SAFE_INTEGER)) throw new MoneyError("converted amount too large");
  return Number(out);
}

export function sumMinor(values: number[]): number {
  let total = 0n;
  for (const v of values) total += BigInt(assertMinor(v));
  if (total > BigInt(Number.MAX_SAFE_INTEGER) || total < BigInt(Number.MIN_SAFE_INTEGER)) throw new MoneyError("sum overflow");
  return Number(total);
}

/** Percentage (basis points) of an amount, half-even rounded. */
export function bpsOf(amountMinor: number, bps: number): number {
  return Number(divRoundHalfEven(BigInt(assertMinor(amountMinor)) * BigInt(bps), 10_000n));
}
