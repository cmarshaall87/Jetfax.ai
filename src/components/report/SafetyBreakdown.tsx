import type { SafetyScore } from "@/lib/types";

function barColor(score: number): string {
  if (score >= 88) return "bg-emerald-400";
  if (score >= 78) return "bg-lime-400";
  if (score >= 65) return "bg-gold-400";
  if (score >= 50) return "bg-orange-400";
  return "bg-red-400";
}

export function SafetyBreakdown({ safety }: { safety: SafetyScore }) {
  return (
    <div className="space-y-5">
      {safety.breakdown.map((b) => (
        <div key={b.label}>
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm font-semibold text-white">{b.label}</p>
            <span className="shrink-0 text-sm font-bold text-slate-200">{Math.round(b.score)}</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
            <div className={`h-full rounded-full ${barColor(b.score)}`} style={{ width: `${b.score}%` }} />
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">{b.detail}</p>
        </div>
      ))}
    </div>
  );
}
