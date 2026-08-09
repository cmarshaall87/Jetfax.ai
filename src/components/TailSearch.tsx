"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const SAMPLES = ["N918JF", "N447CX", "N203TL", "N771BM"];

export function TailSearch({ size = "lg" }: { size?: "lg" | "sm" }) {
  const router = useRouter();
  const [value, setValue] = useState("");

  function go(tail: string) {
    const t = tail.trim();
    if (!t) return;
    router.push(`/report/${encodeURIComponent(t)}`);
  }

  return (
    <div className={size === "lg" ? "w-full max-w-xl" : "w-full max-w-md"}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(value);
        }}
        className="flex flex-col gap-3 sm:flex-row"
      >
        <div className="relative flex-1">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" strokeLinecap="round" />
            </svg>
          </span>
          <input
            value={value}
            onChange={(e) => setValue(e.target.value.toUpperCase())}
            placeholder="Enter a tail number, e.g. N918JF"
            aria-label="Tail number"
            className="input pl-11 uppercase tracking-wide"
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        <button type="submit" className="btn-gold whitespace-nowrap">
          Get the JetFax report
        </button>
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
        <span className="text-slate-500">Try a sample:</span>
        {SAMPLES.map((s) => (
          <button
            key={s}
            onClick={() => go(s)}
            className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-medium text-slate-300 transition-colors hover:border-gold-500/40 hover:text-gold-400"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
