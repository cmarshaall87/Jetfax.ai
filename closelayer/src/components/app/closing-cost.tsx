"use client";

import { useMemo, useState } from "react";
import { Input, Label } from "@/components/ui/input";
import { parseMajorToMinor } from "@/core/money";
import { bpsOfAmount, feeFor } from "@/core/pricing";

const pct = (bps: number) => `${(bps / 100).toFixed(2)}%`;
const USD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
/** Display only: integer cents within the safe range convert exactly for formatting. */
const usd = (minor: number) => USD.format(minor / 100);

/** Shows what one closing costs relative to the boat price and the broker's commission. Proposed prices; illustrative only. */
export function ClosingCost() {
  const [price, setPrice] = useState("100000");
  const [commission, setCommission] = useState("10");
  const r = useMemo(() => {
    try {
      const priceMinor = parseMajorToMinor(price, "USD");
      const c = Number(commission);
      if (!/^\d{1,2}(\.\d{1,2})?$/.test(commission) || c <= 0 || c > 20) throw new RangeError("Commission must be between 0 and 20%.");
      const commissionMinor = Math.floor((priceMinor * Math.round(c * 100)) / 10_000);
      const ind = feeFor(priceMinor); const pro = feeFor(priceMinor, "professional");
      return { ok: true as const, ind, pro, priceMinor, commissionMinor };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : "Invalid input" };
    }
  }, [price, commission]);

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_1.3fr]">
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1">
        <div className="space-y-1"><Label htmlFor="cc-price">Boat price (USD)</Label><Input id="cc-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor="cc-comm">Broker commission (%)</Label><Input id="cc-comm" inputMode="decimal" value={commission} onChange={(e) => setCommission(e.target.value)} /></div>
      </div>
      <div className="rounded-lg border bg-card p-5" aria-live="polite">
        {r.ok ? (
          <>
            <p className="text-sm text-muted-foreground">One closing on CloseLayer · {r.ind.tier.label}</p>
            <p className="mt-1 font-serif text-4xl text-navy-900" data-closing-fee>{usd(r.ind.feeMinor)}</p>
            <p className="mt-1 text-sm text-navy-900">{pct(bpsOfAmount(r.ind.feeMinor, r.priceMinor))} of the price · {pct(bpsOfAmount(r.ind.feeMinor, r.commissionMinor))} of a {usd(r.commissionMinor)} commission</p>
            <p className="mt-3 text-xs text-muted-foreground">Professional plan ($99/month): {usd(r.pro.feeMinor)} per closing. No subscription needed on the Independent plan.</p>
          </>
        ) : <p role="alert" className="text-sm text-claret-600">{r.error}</p>}
        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">Proposed test pricing, illustrative only. Escrow, FX and insurance are quoted and charged separately by the independent providers. Who pays the fee — broker or buyer — is agreed between them.</p>
      </div>
    </div>
  );
}
