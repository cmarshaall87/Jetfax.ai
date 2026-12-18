"use client";

import { useMemo, useState } from "react";
import { Input, Label } from "@/components/ui/input";
import { feeFor, percentWithBounds, stressTest, type StressInput } from "@/core/pricing";

const USD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usd = (whole: number) => (whole < 0 ? `-${USD.format(-whole)}` : USD.format(whole));
const usdMinor = (minor: number) => USD.format(Math.round(minor / 100));

const FIELDS: { key: keyof StressInput; label: string }[] = [
  { key: "initiated", label: "Initiated transactions / year" },
  { key: "completionPct", label: "Completion rate (%)" },
  { key: "feeUsd", label: "Average fee per paid closing ($)" },
  { key: "freePct", label: "Free introductory closings (%)" },
  { key: "variablePerInitiatedUsd", label: "Variable cost per initiated deal ($)" },
  { key: "variablePerCompletedUsd", label: "Extra cost per completed closing ($)" },
  { key: "fixedUsd", label: "Annual fixed overhead ($)" },
  { key: "acquisitionUsd", label: "Annual customer acquisition ($)" },
];
const BASE: StressInput = { initiated: 1_500, completionPct: 70, feeUsd: 299, freePct: 10, variablePerInitiatedUsd: 65, variablePerCompletedUsd: 20, fixedUsd: 150_000, acquisitionUsd: 37_500 };

/** Internal planning model from the feasibility review. Assumptions, not forecasts. */
export function StressTestModel() {
  const [v, setV] = useState<Record<keyof StressInput, string>>(() => Object.fromEntries(Object.entries(BASE).map(([k, n]) => [k, String(n)])) as Record<keyof StressInput, string>);
  const r = useMemo(() => {
    const n = Object.fromEntries(Object.entries(v).map(([k, s]) => [k, /^\d{1,9}$/.test(s) ? Number(s) : NaN])) as unknown as StressInput;
    if (Object.values(n).some((x) => Number.isNaN(x)) || n.completionPct > 100 || n.freePct > 100) return null;
    return stressTest(n);
  }, [v]);
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <div key={f.key} className="space-y-1"><Label htmlFor={`st-${f.key}`} className="text-xs">{f.label}</Label>
            <Input id={`st-${f.key}`} inputMode="numeric" value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} /></div>
        ))}
      </div>
      <div className="rounded-lg border bg-card p-5" aria-live="polite">
        {r ? (
          <dl className="space-y-2 text-sm">
            <Row k="Completed transactions" v={r.completed.toLocaleString("en-US")} />
            <Row k="Paid transactions" v={r.paid.toLocaleString("en-US")} />
            <Row k="Annual revenue" v={usd(r.revenue)} />
            <Row k="Variable operating costs" v={usd(r.variable)} />
            <div className="flex justify-between border-t pt-2 font-semibold text-navy-900"><dt>Illustrative operating result</dt><dd className="tabular-nums" data-stress-result>{usd(r.result)}</dd></div>
          </dl>
        ) : <p role="alert" className="text-sm text-claret-600">Enter whole numbers; percentages up to 100.</p>}
        <p className="mt-3 text-[11px] text-muted-foreground">Includes abandoned deals, free closings, fixed overhead and acquisition. Excludes taxes and initial development. Assumptions, not forecasts.</p>
      </div>
    </div>
  );
}

/** Side-by-side cost at one price using benchmarks the team enters. Not an equivalent-service comparison. */
export function PriceComparison() {
  const [price, setPrice] = useState("575000");
  const [escrow, setEscrow] = useState("449");
  const [bps, setBps] = useState("150");
  const [min, setMin] = useState("300");
  const [max, setMax] = useState("3000");
  const r = useMemo(() => {
    const nums = [price, escrow, bps, min, max].map((s) => (/^\d{1,11}$/.test(s) ? Number(s) : NaN));
    if (nums.some(Number.isNaN) || nums[0]! <= 0) return null;
    const [p, e, b, lo, hi] = nums as [number, number, number, number, number];
    const ours = feeFor(p * 100).feeMinor;
    return { ours, withEscrow: ours + e * 100, competitor: percentWithBounds(p * 100, b, lo * 100, hi * 100) };
  }, [price, escrow, bps, min, max]);
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="grid gap-3 sm:grid-cols-2">
        <F id="pc-price" label="Purchase price ($)" v={price} set={setPrice} />
        <F id="pc-escrow" label="Escrow benchmark ($)" v={escrow} set={setEscrow} />
        <F id="pc-bps" label="Competitor fee (basis points)" v={bps} set={setBps} />
        <F id="pc-min" label="Competitor minimum ($)" v={min} set={setMin} />
        <F id="pc-max" label="Competitor maximum ($)" v={max} set={setMax} />
      </div>
      <div className="rounded-lg border bg-card p-5" aria-live="polite">
        {r ? (
          <dl className="space-y-2 text-sm">
            <Row k="CloseLayer fee (paid from commission)" v={usdMinor(r.ours)} />
            <Row k="CloseLayer + escrow benchmark" v={usdMinor(r.withEscrow)} />
            <Row k="Percentage-based closing service" v={usdMinor(r.competitor)} />
          </dl>
        ) : <p role="alert" className="text-sm text-claret-600">Enter whole numbers.</p>}
        <p className="mt-3 text-[11px] text-muted-foreground">Benchmarks are inputs the team must verify against each provider&apos;s current published pricing. Percentage-based services may include attorney, title and documentation work that CloseLayer does not provide — not an equivalent all-in comparison. Internal use only; do not publish comparative claims without legal review.</p>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between"><dt className="text-muted-foreground">{k}</dt><dd className="tabular-nums text-navy-900">{v}</dd></div>;
}
function F({ id, label, v, set }: { id: string; label: string; v: string; set: (s: string) => void }) {
  return <div className="space-y-1"><Label htmlFor={id} className="text-xs">{label}</Label><Input id={id} inputMode="numeric" value={v} onChange={(e) => set(e.target.value)} /></div>;
}
