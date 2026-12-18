import { convertMinor, exponentOf } from "@/core/money";
import type { FxProvider } from "../types";
import { stableRef } from "./util";

/** Fictional mid rates: units of currency per 1 EUR, at 4dp. */
const EUR_MID: Record<string, bigint> = {
  EUR: 10000n, USD: 10850n, SGD: 14450n, GBP: 8560n, CHF: 9410n, HKD: 84600n, AED: 39850n, JPY: 1624000n,
};
const SCALE = 10_000_000_000n; // rates carried at 10 decimal places

function formatRate(scaled: bigint): string {
  const whole = scaled / SCALE;
  const frac = (scaled % SCALE).toString().padStart(10, "0");
  return `${whole}.${frac}`;
}

export const mockEbury: FxProvider = {
  key: "ebury_mock", vendor: "Ebury", category: "fx", mode: "mock", partnerStatus: "candidate",
  description: "Simulated institutional FX (preferred integration candidate). Indicative quotes from a fixed fictional rate table; clients would contract with and trade through the FX provider directly.",
  capabilities: ["Indicative quotes", "Quote expiry", "Currency-protection options shown for discussion"],
  excluded: ["Executing trades", "Booking forward contracts", "CloseLayer acting as FX counterparty", "Settlement instructions"],
  alternatives: [{ vendor: "Moneycorp", note: "Secondary institutional payments/FX provider to maintain competitive pricing and reduce dependency." }],
  diligence: ["Embedded-FX commercial terms", "Forward / rate-lock eligibility and collateral", "Sandbox access", "Fee disclosure and any revenue share (legal review)"],
  async getIndicativeQuote({ sellCurrency, buyCurrency, buyAmountMinor }) {
    exponentOf(sellCurrency); exponentOf(buyCurrency);
    const sell = EUR_MID[sellCurrency]; const buy = EUR_MID[buyCurrency];
    if (!sell || !buy) throw new Error("unsupported currency pair");
    const marginBps = 18n;
    // price of 1 unit of buy currency, in sell currency, including margin (round half up at 10dp)
    const num = sell * SCALE * (10_000n + marginBps);
    const den = buy * 10_000n;
    const scaled = (num + den / 2n) / den;
    const rate = formatRate(scaled);
    const sellAmountMinor = convertMinor(buyAmountMinor, rate, buyCurrency, sellCurrency);
    return {
      rate, sellAmountMinor, buyAmountMinor, marginBps: Number(marginBps),
      validUntil: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      providerReference: stableRef("EBY", sellCurrency, buyCurrency, buyAmountMinor, Date.now()), simulated: true,
    };
  },
};
