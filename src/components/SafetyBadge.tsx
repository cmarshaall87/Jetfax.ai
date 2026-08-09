import type { SafetyScore } from "@/lib/types";

const GRADE_COLOR: Record<string, string> = {
  "A+": "#34d399",
  A: "#34d399",
  B: "#a3e635",
  C: "#f6c96b",
  D: "#fb923c",
  F: "#f87171",
};

export function SafetyBadge({ safety, size = "lg" }: { safety: SafetyScore; size?: "lg" | "sm" }) {
  const color = GRADE_COLOR[safety.grade] ?? "#f6c96b";
  const dim = size === "lg" ? "h-32 w-32" : "h-20 w-20";
  const gradeText = size === "lg" ? "text-4xl" : "text-2xl";
  const scoreText = size === "lg" ? "text-xs" : "text-[10px]";

  return (
    <div
      className={`grade-ring relative ${dim} shrink-0 rounded-full p-[6px]`}
      style={{ ["--pct" as string]: String(safety.score), ["--ring-color" as string]: color }}
    >
      <div className="flex h-full w-full flex-col items-center justify-center rounded-full bg-ink-900">
        <span className={`font-black leading-none ${gradeText}`} style={{ color }}>
          {safety.grade}
        </span>
        <span className={`mt-1 font-semibold tracking-wide text-slate-400 ${scoreText}`}>
          {safety.score}/100
        </span>
      </div>
    </div>
  );
}
