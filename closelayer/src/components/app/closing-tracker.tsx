import { Check } from "lucide-react";
import type { TrackerStep } from "@/core/engine/tracker";
import { cn } from "@/lib/utils";

/** Delivery-style closing status: the complexity stays behind the scenes. */
export function ClosingTracker({ steps }: { steps: TrackerStep[] }) {
  return (
    <ol className="relative space-y-0" aria-label="Closing progress">
      {steps.map((s, i) => (
        <li key={s.key} className="relative flex gap-4 pb-5 last:pb-0" data-step={s.key} data-state={s.state}>
          {i < steps.length - 1 && (
            <span aria-hidden className={cn("absolute left-[13px] top-7 h-[calc(100%-1.25rem)] w-px", s.state === "complete" ? "bg-sage-500/60" : "bg-border")} />
          )}
          <span className={cn("relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-medium",
            s.state === "complete" && "border-sage-500 bg-sage-500 text-white",
            s.state === "current" && "border-gold-500 bg-gold-300/30 text-gold-700 ring-4 ring-gold-300/20",
            s.state === "upcoming" && "bg-card text-muted-foreground")}>
            {s.state === "complete" ? <Check className="size-4" aria-hidden /> : i + 1}
          </span>
          <div className="min-w-0 pt-0.5">
            <p className={cn("text-sm font-medium", s.state === "upcoming" ? "text-muted-foreground" : "text-navy-900")}>
              {s.label}
              <span className="sr-only"> — {s.state === "complete" ? "complete" : s.state === "current" ? "in progress" : "not started"}</span>
              {s.state === "current" && <span className="ml-2 rounded-full bg-gold-300/30 px-2 py-0.5 text-[11px] font-medium text-gold-700">In progress</span>}
            </p>
            <p className="text-xs text-muted-foreground">{s.detail}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
