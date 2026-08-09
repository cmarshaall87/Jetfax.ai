import type { Metadata } from "next";
import { TailSearch } from "@/components/TailSearch";

export const metadata: Metadata = {
  title: "How it works",
  description: "How JetFax turns public aircraft records into a single, trustworthy history report — and how the safety score is calculated.",
};

const SOURCES = [
  {
    name: "FAA Aircraft Registry",
    what: "Registration status, current & prior owners, make/model/year, serial number, airworthiness date.",
  },
  {
    name: "FAA Airworthiness Directives (DRS)",
    what: "Mandatory safety fixes issued for a make/model, and whether this aircraft has complied.",
  },
  {
    name: "FAA Service Difficulty Reports",
    what: "Mechanical difficulties reported in service — early signals of recurring problems.",
  },
  {
    name: "NTSB Aviation Accident Database",
    what: "Every accident and incident, with severity, injuries, phase of flight, and probable cause.",
  },
];

const FACTORS = [
  ["Accident & incident history", "32%", "NTSB records, weighted by damage severity and injuries. Documented repairs recover some trust."],
  ["Airworthiness & compliance", "24%", "Open vs. complied Airworthiness Directives, plus registration validity."],
  ["Maintenance currency", "22%", "How recently the aircraft was inspected, and whether any findings remain open."],
  ["Airframe age & utilization", "12%", "Age and hours flown per year — a soft signal, not a hard penalty."],
  ["Ownership & provenance", "10%", "Number of owners and any disclosed prior damage. Stable ownership scores higher."],
];

export default function HowItWorksPage() {
  return (
    <div className="container-app py-12">
      <div className="max-w-2xl">
        <p className="label text-gold-400">How it works</p>
        <h1 className="mt-3 text-4xl font-black text-white">Public records, one honest report.</h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-300">
          Every aircraft leaves a paper trail, and almost all of it is public. JetFax pulls those
          scattered records together, reads them for you, and turns them into a single grade you can
          trust — plus the receipts behind it.
        </p>
      </div>

      <div className="mt-10">
        <TailSearch size="sm" />
      </div>

      {/* Sources */}
      <section className="mt-16">
        <h2 className="text-2xl font-bold text-white">Where the data comes from</h2>
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          {SOURCES.map((s) => (
            <div key={s.name} className="card">
              <h3 className="font-semibold text-gold-400">{s.name}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{s.what}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Score factors */}
      <section className="mt-16">
        <h2 className="text-2xl font-bold text-white">How the JetFax Safety Score is built</h2>
        <p className="mt-2 max-w-2xl text-slate-400">
          A transparent 0–100 grade from A+ to F. Never a black box — we always show every factor and
          what it contributes.
        </p>
        <div className="mt-6 space-y-3">
          {FACTORS.map(([name, weight, detail]) => (
            <div key={name} className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-ink-900/50 p-5 sm:flex-row sm:items-center">
              <div className="flex w-full items-center gap-4 sm:w-64 sm:shrink-0">
                <span className="text-xl font-black text-gold-400">{weight}</span>
                <span className="font-semibold text-white">{name}</span>
              </div>
              <p className="text-sm text-slate-400">{detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* API */}
      <section className="mt-16">
        <h2 className="text-2xl font-bold text-white">Built for developers, too</h2>
        <p className="mt-2 max-w-2xl text-slate-400">
          Every report is available as JSON. Pull a full history programmatically:
        </p>
        <pre className="mt-4 overflow-x-auto rounded-2xl border border-white/10 bg-ink-950 p-5 text-sm text-slate-200">
          <code>{`GET /api/aircraft/N918JF

{
  "tail": "N918JF",
  "safety": { "grade": "A+", "score": 96, ... },
  "accidents": [],
  "maintenance": [ ... ],
  "ownership": [ ... ]
}`}</code>
        </pre>
      </section>
    </div>
  );
}
