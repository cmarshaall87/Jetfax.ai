"use client";

import { useMemo, useState } from "react";
import { Input, Label, Select } from "@/components/ui/input";
import { currencyExposure } from "@/core/fx-exposure";
import { formatMoney, parseMajorToMinor, SUPPORTED_CURRENCIES } from "@/core/money";
import { cn } from "@/lib/utils";

export interface FxExposureDefaults {
  price: string; priceCurrency: string; fundingCurrency: string; depositPct: string; initialRate: string; closingRate: string;
}

/** Illustrative calculator. Never a quote; runs entirely in the browser. */
export function FxExposureCalculator({ defaults, className }: { defaults: FxExposureDefaults; className?: string }) {
  const [v, setV] = useState(defaults);
  const set = (k: keyof FxExposureDefaults) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));

  const result = useMemo(() => {
    try {
      const pct = v.depositPct.trim() === "" ? 0 : Number(v.depositPct);
      if (!/^\d{1,3}(\.\d{1,2})?$/.test(v.depositPct.trim() || "0") || pct > 100) throw new RangeError("Deposit must be 0–100%.");
      return { ok: true as const, r: currencyExposure({
        priceMinor: parseMajorToMinor(v.price, v.priceCurrency), priceCurrency: v.priceCurrency, fundingCurrency: v.fundingCurrency,
        depositBps: Math.round(pct * 100), initialRate: v.initialRate.trim(), closingRate: v.closingRate.trim(),
      }) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : "Invalid input" };
    }
  }, [v]);

  const pair = `${v.priceCurrency}/${v.fundingCurrency}`;
  return (
    <div className={cn("grid gap-5 lg:grid-cols-2", className)}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1"><Label htmlFor="fx-price">Purchase price</Label><Input id="fx-price" inputMode="decimal" value={v.price} onChange={set("price")} /></div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1"><Label htmlFor="fx-pc">Price in</Label><Select id="fx-pc" value={v.priceCurrency} onChange={set("priceCurrency")}>{SUPPORTED_CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select></div>
          <div className="space-y-1"><Label htmlFor="fx-fc">Buyer holds</Label><Select id="fx-fc" value={v.fundingCurrency} onChange={set("fundingCurrency")}>{SUPPORTED_CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select></div>
        </div>
        <div className="space-y-1"><Label htmlFor="fx-dep">Deposit already paid (%)</Label><Input id="fx-dep" inputMode="decimal" value={v.depositPct} onChange={set("depositPct")} /></div>
        <div className="space-y-1"><Label htmlFor="fx-r0">Initial {pair} rate</Label><Input id="fx-r0" inputMode="decimal" value={v.initialRate} onChange={set("initialRate")} /></div>
        <div className="space-y-1 sm:col-start-2"><Label htmlFor="fx-r1">{pair} rate at closing</Label><Input id="fx-r1" inputMode="decimal" value={v.closingRate} onChange={set("closingRate")} /></div>
      </div>
      <div className="rounded-lg border bg-ivory-50 p-4" aria-live="polite">
        {result.ok ? (
          <dl className="space-y-2 text-sm">
            <Row label={`Balance due (${v.priceCurrency})`} value={formatMoney(result.r.balanceMinor, v.priceCurrency)} />
            <Row label="Original balance cost" value={formatMoney(result.r.originalCostMinor, v.fundingCurrency)} />
            <Row label="Balance cost at closing" value={formatMoney(result.r.closingCostMinor, v.fundingCurrency)} />
            <div className="border-t pt-2">
              <Row strong label={result.r.differenceMinor >= 0 ? "Additional unhedged currency cost" : "Unhedged currency saving"}
                value={formatMoney(Math.abs(result.r.differenceMinor), v.fundingCurrency)}
                tone={result.r.differenceMinor > 0 ? "text-claret-600" : "text-sage-500"} />
            </div>
          </dl>
        ) : <p role="alert" className="text-sm text-claret-600">{result.error}</p>}
        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
          Illustrative scenario, not a live FX quote or advice. Excludes forward pricing, collateral, provider fees and potential cancellation costs.
          Currency protection is arranged directly between the client and an institutional FX provider.
        </p>
      </div>
    </div>
  );
}

function Row({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className={cn("text-muted-foreground", strong && "font-medium text-navy-900")}>{label}</dt>
      <dd className={cn("tabular-nums text-navy-900", strong && "font-serif text-xl", tone)}>{value}</dd>
    </div>
  );
}
