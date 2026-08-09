import type { Metadata } from "next";
import { TailSearch } from "@/components/TailSearch";

export const metadata: Metadata = {
  title: "Pilot history — coming in v2.0",
  description: "JetFax v2.0 brings pilot history: certificates, ratings, total time, and incident records — so you can vet the crew as thoroughly as the aircraft.",
};

const PLANNED = [
  ["Certificates & ratings", "ATP, commercial, type ratings, and medical class — pulled from the FAA Airmen registry."],
  ["Total & type time", "Total flight hours and time in the specific type you're chartering."],
  ["Incident & enforcement history", "NTSB involvement and FAA enforcement actions, in plain English."],
  ["Currency & recency", "Recent flight activity and recurrent training status."],
];

export default function PilotsPage() {
  return (
    <div className="container-app py-12">
      <div className="max-w-2xl">
        <span className="pill mb-4 border-sky-brand/30 text-sky-brand">Version 2.0 · On the roadmap</span>
        <h1 className="text-4xl font-black text-white">Vet the crew, not just the plane.</h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-300">
          A safe aircraft is only half the story. JetFax v2.0 adds pilot history — certificates,
          ratings, total time, and incident records — from the public FAA Airmen registry and NTSB
          data, so you know exactly who&apos;s in the left seat.
        </p>
      </div>

      <div className="mt-10 grid gap-5 sm:grid-cols-2">
        {PLANNED.map(([t, d]) => (
          <div key={t} className="card border-sky-brand/15">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-brand/15 text-sky-brand">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <h3 className="font-semibold text-white">{t}</h3>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">{d}</p>
          </div>
        ))}
      </div>

      {/* Mock pilot card preview */}
      <div className="mt-12">
        <p className="label mb-3 text-slate-400">Preview — what a pilot report will look like</p>
        <div className="card max-w-xl opacity-90">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-widest text-slate-500">Pilot in command</p>
              <p className="mt-1 text-xl font-bold text-white">Capt. R. Vasquez</p>
              <p className="text-sm text-slate-400">ATP · 8,400 hrs total · 1,900 hrs in type</p>
            </div>
            <span className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-emerald-400/60 text-lg font-black text-emerald-400">
              A
            </span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3 text-center text-sm">
            {[["Ratings", "ATP / CFII"], ["Medical", "Class 1"], ["Incidents", "0"]].map(([l, v]) => (
              <div key={l} className="rounded-xl border border-white/5 bg-ink-800/60 p-3">
                <p className="label">{l}</p>
                <p className="mt-1 font-semibold text-white">{v}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-center text-xs text-slate-500">Illustrative preview — not a real airman record.</p>
        </div>
      </div>

      <div className="mt-14 max-w-xl">
        <p className="text-slate-300">In the meantime, run a full report on any aircraft:</p>
        <div className="mt-4">
          <TailSearch size="sm" />
        </div>
      </div>
    </div>
  );
}
