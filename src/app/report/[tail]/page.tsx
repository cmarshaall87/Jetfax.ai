import type { Metadata } from "next";
import Link from "next/link";
import { getReport, normalizeTail } from "@/lib/data";
import { money, num, longDate } from "@/lib/format";
import { SafetyBadge } from "@/components/SafetyBadge";
import { SafetyBreakdown } from "@/components/report/SafetyBreakdown";
import { Section, TimelineDot } from "@/components/report/Section";
import { BookingPanel } from "@/components/report/BookingPanel";
import { TailSearch } from "@/components/TailSearch";

type Params = { tail: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { tail } = await params;
  const r = getReport(tail);
  if (!r) return { title: `${normalizeTail(tail)} — Report not found` };
  return {
    title: `${r.tail} — ${r.specs.manufacturer} ${r.specs.model} · JetFax Report`,
    description: `JetFax Safety Score ${r.safety.grade} (${r.safety.score}/100). ${r.ownerCount} owners, ${r.accidents.length} NTSB records, ${r.openADs} open ADs. ${r.safety.headline}`,
  };
}

const ACCIDENT_TONE: Record<string, string> = {
  None: "text-emerald-400",
  Minor: "text-gold-400",
  Substantial: "text-orange-400",
  Destroyed: "text-red-400",
};

export default async function ReportPage({ params }: { params: Promise<Params> }) {
  const { tail } = await params;
  const r = getReport(tail);
  const normalized = normalizeTail(tail);

  if (!r) {
    return (
      <div className="container-app py-24">
        <div className="mx-auto max-w-xl text-center">
          <p className="label text-gold-400">No report found</p>
          <h1 className="mt-3 font-mono text-4xl font-bold text-white">{normalized || "—"}</h1>
          <p className="mt-4 text-slate-400">
            We don&apos;t have a JetFax report for this tail number yet. Double-check the registration,
            or try one of our sample aircraft below.
          </p>
          <div className="mt-8 flex justify-center">
            <TailSearch size="sm" />
          </div>
          <Link href="/" className="mt-8 inline-block text-sm text-gold-400 hover:text-gold-500">
            ← Back home
          </Link>
        </div>
      </div>
    );
  }

  const specRows: [string, string][] = [
    ["Manufacturer", r.specs.manufacturer],
    ["Model", r.specs.model],
    ["Year", String(r.specs.yearManufactured)],
    ["Serial number", r.specs.serialNumber],
    ["Category", r.specs.category],
    ["Seats", String(r.specs.seats)],
    ["Engines", `${r.specs.engines} × ${r.specs.engineModel}`],
    ["Range", `${num(r.specs.rangeNm)} nm`],
    ["Cruise speed", `${num(r.specs.cruiseSpeedKts)} kts`],
    ["Max altitude", `${num(r.specs.maxAltitudeFt)} ft`],
    ["Airframe hours", num(r.totalAirframeHours)],
    ["Total cycles", num(r.totalCycles)],
  ];

  return (
    <div className="container-app py-10">
      <Link href="/" className="text-sm text-slate-400 hover:text-white">
        ← All reports
      </Link>

      {/* Header */}
      <div className="mt-4 card">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-6">
            <SafetyBadge safety={r.safety} />
            <div>
              <div className="flex items-center gap-3">
                <h1 className="font-mono text-3xl font-black text-white">{r.tail}</h1>
                <span className="pill">{r.registration.status}</span>
              </div>
              <p className="mt-1 text-lg text-slate-200">
                {r.specs.manufacturer} {r.specs.model}
              </p>
              <p className="text-sm text-slate-400">
                {r.specs.yearManufactured} · {r.specs.category} · {num(r.totalAirframeHours)} airframe hrs
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <Link href={`/book/${r.tail}`} className="btn-gold">Charter</Link>
            <Link href={`/buy/${r.tail}`} className="btn-ghost">Make an offer</Link>
          </div>
        </div>
        <p className="mt-5 rounded-xl border border-white/5 bg-white/5 p-4 text-sm text-slate-200">
          <span className="font-semibold text-white">JetFax verdict — Grade {r.safety.grade}.</span>{" "}
          {r.safety.headline}
        </p>
      </div>

      {/* Quick stats */}
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          ["Owners", String(r.ownerCount), "Ownership chain"],
          ["NTSB records", String(r.accidents.length), r.accidents.length ? "See details" : "Clean history"],
          ["Open ADs", String(r.openADs), r.openADs ? "Action required" : "Fully compliant"],
          ["Last inspection", r.lastInspection ? longDate(r.lastInspection.date) : "—", r.lastInspection?.type ?? ""],
        ].map(([l, v, sub]) => (
          <div key={l} className="card py-4">
            <p className="label">{l}</p>
            <p className="mt-1 text-xl font-bold text-white">{v}</p>
            <p className="mt-0.5 text-xs text-slate-500">{sub}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        {/* Left column */}
        <div className="space-y-6">
          {/* Safety score */}
          <Section title="JetFax Safety Score" id="safety">
            <SafetyBreakdown safety={r.safety} />
          </Section>

          {/* Accidents */}
          <Section title="Accident &amp; Incident History (NTSB)" count={r.accidents.length}>
            {r.accidents.length === 0 ? (
              <div className="flex items-center gap-3 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4">
                <span className="text-emerald-400">✓</span>
                <p className="text-sm text-slate-200">No accidents or incidents on record in the NTSB database.</p>
              </div>
            ) : (
              <ul className="space-y-4">
                {r.accidents.map((acc) => (
                  <li key={acc.ntsbNumber} className="rounded-xl border border-white/10 bg-ink-800/50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-mono text-sm font-semibold text-white">{acc.ntsbNumber}</p>
                      <span className={`text-sm font-semibold ${ACCIDENT_TONE[acc.severity]}`}>
                        {acc.severity} damage · {acc.injuries} injuries
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {longDate(acc.date)} · Phase of flight: {acc.phase}
                      {acc.repaired && " · Repaired & returned to service"}
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-slate-200">{acc.summary}</p>
                    {acc.probableCause && (
                      <p className="mt-2 text-xs text-slate-400">
                        <span className="font-semibold text-slate-300">Probable cause:</span>{" "}
                        {acc.probableCause}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {/* Maintenance timeline */}
          <Section title="Maintenance History" count={r.maintenance.length}>
            <ol className="relative space-y-6 border-l border-white/10 pl-6">
              {r.maintenance
                .slice()
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((m, i) => (
                  <li key={i} className="relative">
                    <span className="absolute -left-[30px] top-1">
                      <TimelineDot severity={m.severity} />
                    </span>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-white">{m.type}</p>
                      <span className="text-xs text-slate-400">{longDate(m.date)}</span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {m.facility} · {num(m.airframeHours)} hrs
                      {!m.passed && <span className="ml-1 text-orange-400">· open findings</span>}
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-300">{m.description}</p>
                  </li>
                ))}
            </ol>
          </Section>

          {/* Airworthiness Directives */}
          <Section title="Airworthiness Directives (FAA)" count={r.airworthinessDirectives.length}>
            <div className="overflow-hidden rounded-xl border border-white/10">
              <table className="w-full text-left text-sm">
                <thead className="bg-white/5 text-xs uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="px-4 py-3">AD number</th>
                    <th className="px-4 py-3">Subject</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {r.airworthinessDirectives.map((d) => (
                    <tr key={d.adNumber}>
                      <td className="px-4 py-3 font-mono text-xs text-slate-200">{d.adNumber}</td>
                      <td className="px-4 py-3 text-slate-300">
                        {d.subject}
                        {d.lastComplied && (
                          <span className="block text-xs text-slate-500">Last complied {longDate(d.lastComplied)}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`pill ${
                            d.status === "Open"
                              ? "border-red-400/30 text-red-300"
                              : d.status === "Recurring"
                                ? "border-gold-400/30 text-gold-300"
                                : "border-emerald-400/30 text-emerald-300"
                          }`}
                        >
                          {d.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          {/* Ownership */}
          <Section title="Ownership History" count={r.ownerCount}>
            <ol className="relative space-y-6 border-l border-white/10 pl-6">
              {r.ownership
                .slice()
                .sort((a, b) => b.from.localeCompare(a.from))
                .map((o, i) => (
                  <li key={i} className="relative">
                    <span className="absolute -left-[30px] top-1">
                      <TimelineDot severity={o.to === null ? "info" : "minor"} />
                    </span>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-white">{o.owner}</p>
                      {o.to === null && <span className="pill border-emerald-400/30 text-emerald-300">Current owner</span>}
                    </div>
                    <p className="text-xs text-slate-500">
                      {o.type} · {o.location}
                    </p>
                    <p className="mt-1 text-sm text-slate-400">
                      {longDate(o.from)} — {o.to ? longDate(o.to) : "present"}
                      {o.registrationEvent && ` · ${o.registrationEvent}`}
                    </p>
                  </li>
                ))}
            </ol>
          </Section>
        </div>

        {/* Right column */}
        <div className="space-y-6">
          <div className="lg:sticky lg:top-20 space-y-6">
            <BookingPanel r={r} />

            <Section title="Aircraft Specifications">
              <dl className="divide-y divide-white/5 text-sm">
                {specRows.map(([l, v]) => (
                  <div key={l} className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-slate-400">{l}</dt>
                    <dd className="text-right font-medium text-slate-100">{v}</dd>
                  </div>
                ))}
              </dl>
            </Section>

            <Section title="Registration (FAA)">
              <dl className="divide-y divide-white/5 text-sm">
                {[
                  ["Status", r.registration.status],
                  ["Certificate issued", longDate(r.registration.certificateIssued)],
                  ["Expires", longDate(r.registration.expires)],
                  ["Airworthiness date", longDate(r.registration.airworthinessDate)],
                  ["FAA region", r.registration.faaRegion],
                ].map(([l, v]) => (
                  <div key={l} className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-slate-400">{l}</dt>
                    <dd className="text-right font-medium text-slate-100">{v}</dd>
                  </div>
                ))}
              </dl>
            </Section>

            <div className="rounded-2xl border border-sky-brand/20 bg-sky-brand/5 p-5">
              <p className="text-sm font-semibold text-white">Coming in v2.0 — Pilot history</p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                Vet the crew like you vet the aircraft: certificates, ratings, total time, and incident
                records for every pilot.
              </p>
              <Link href="/pilots" className="mt-3 inline-block text-xs font-semibold text-sky-brand hover:underline">
                Preview pilot reports →
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Data provenance */}
      <p className="mt-8 text-center text-xs text-slate-500">
        Sources: FAA Aircraft Registry · FAA Airworthiness Directives (DRS) · FAA Service Difficulty
        Reports · NTSB Aviation Accident Database. JetFax reports are for diligence and do not replace a
        pre-buy inspection or an operator&apos;s airworthiness determination.
      </p>
    </div>
  );
}

export const dynamicParams = true;
