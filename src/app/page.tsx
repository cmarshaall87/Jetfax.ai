import Link from "next/link";
import { TailSearch } from "@/components/TailSearch";
import { SafetyBadge } from "@/components/SafetyBadge";
import { listAircraft } from "@/lib/data";

const FEATURES = [
  {
    title: "One tail number, the whole story",
    body: "Type in any registration and we pull the aircraft's safety, maintenance, ownership, and accident history into a single, readable report.",
    icon: "M4 6h16M4 12h16M4 18h10",
  },
  {
    title: "A safety grade you can trust",
    body: "Every plane gets a transparent JetFax Safety Score from A+ to F — with the exact factors behind it, never a black box.",
    icon: "M12 2 4 6v6c0 5 3.4 8.5 8 10 4.6-1.5 8-5 8-10V6l-8-4Z",
  },
  {
    title: "Book or buy direct — no brokers",
    body: "See empty legs and hourly rates, request a charter, or make an offer on any aircraft — even ones that aren't officially for sale.",
    icon: "M3 12h18M13 5l7 7-7 7",
  },
  {
    title: "Built on public records",
    body: "Aircraft records are public. We aggregate the FAA registry, Airworthiness Directives, and NTSB accident data so you don't have to.",
    icon: "M12 3v18M5 8l7-5 7 5",
  },
];

const STEPS = [
  { n: "01", t: "Enter the tail number", d: "From the ticket, the tarmac, or a charter listing — start with the N-number." },
  { n: "02", t: "Read the JetFax report", d: "Safety score, maintenance timeline, ownership chain, and every NTSB record in plain English." },
  { n: "03", t: "Book or make an offer", d: "Charter it, grab an empty leg, or send a direct purchase offer. The broker markup disappears." },
];

const FAQ = [
  {
    q: "Where does the data come from?",
    a: "Aircraft records are public. JetFax aggregates the FAA Aircraft Registry, the FAA Airworthiness Directives database, FAA Service Difficulty Reports, and the NTSB Aviation Accident Database into one clean report.",
  },
  {
    q: "What is the JetFax Safety Score?",
    a: "A 0–100 grade (A+ to F) computed from accident history, airworthiness compliance, maintenance currency, airframe age and utilization, and ownership provenance. We always show the factors behind the number.",
  },
  {
    q: "Can I really book without a broker?",
    a: "Yes. JetFax connects you directly with operators for charters and empty legs, and lets you send a purchase offer on any aircraft — even one that isn't listed for sale.",
  },
  {
    q: "What's coming in version 2.0?",
    a: "Pilot history and credentials — certificates, ratings, total time, and incident records — so you can vet the crew as thoroughly as the aircraft.",
  },
];

export default function HomePage() {
  const reports = listAircraft();

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="container-app grid gap-12 py-16 lg:grid-cols-[1.1fr_0.9fr] lg:py-24">
          <div className="animate-fade-up">
            <span className="pill mb-6">
              <span className="h-1.5 w-1.5 rounded-full bg-gold-400" />
              Safety &amp; diligence for charter and ownership
            </span>
            <h1 className="text-4xl font-black leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-6xl">
              The <span className="text-gold-400">Carfax</span> for aircraft.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-300">
              Enter a tail number and get an honest snapshot of any plane&apos;s safety, maintenance,
              and ownership history in seconds. Then book or buy it directly. Fly informed.
            </p>

            <div id="lookup" className="mt-9 scroll-mt-24">
              <TailSearch />
            </div>

            <dl className="mt-10 grid max-w-lg grid-cols-3 gap-6 border-t border-white/10 pt-6">
              {[
                ["300k+", "US aircraft on record"],
                ["100%", "Public safety data"],
                ["$0", "Broker fees"],
              ].map(([v, l]) => (
                <div key={l}>
                  <dt className="text-2xl font-bold text-white">{v}</dt>
                  <dd className="mt-1 text-xs text-slate-400">{l}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Hero report preview */}
          <div className="relative animate-fade-up [animation-delay:120ms]">
            <div className="card relative">
              <div className="flex items-center justify-between">
                <div>
                  <p className="label">JetFax Report</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-white">{reports[0].tail}</p>
                  <p className="text-sm text-slate-400">
                    {reports[0].specs.manufacturer} {reports[0].specs.model} · {reports[0].specs.yearManufactured}
                  </p>
                </div>
                <SafetyBadge safety={reports[0].safety} />
              </div>
              <p className="mt-4 rounded-xl border border-white/5 bg-white/5 p-3 text-sm text-slate-300">
                {reports[0].safety.headline}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                {[
                  ["Airframe hours", reports[0].totalAirframeHours.toLocaleString()],
                  ["Owners", String(reports[0].ownerCount)],
                  ["Open ADs", String(reports[0].openADs)],
                  ["NTSB records", String(reports[0].accidents.length)],
                ].map(([l, v]) => (
                  <div key={l} className="rounded-xl border border-white/5 bg-ink-800/60 p-3">
                    <p className="label">{l}</p>
                    <p className="mt-1 font-semibold text-white">{v}</p>
                  </div>
                ))}
              </div>
              <Link href={`/report/${reports[0].tail}`} className="btn-ghost mt-5 w-full">
                Open full report
              </Link>
            </div>
            <div className="pointer-events-none absolute -inset-6 -z-10 rounded-[2rem] bg-gradient-to-tr from-gold-500/10 via-transparent to-sky-brand/10 blur-2xl" />
          </div>
        </div>
      </section>

      {/* Mission */}
      <section id="mission" className="container-app scroll-mt-24 py-16">
        <div className="card border-gold-500/20 bg-gradient-to-br from-ink-900/80 to-ink-800/40">
          <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr] lg:items-center">
            <div>
              <p className="label text-gold-400">Why we built this</p>
              <h2 className="mt-3 text-3xl font-bold text-white">Nobody should charter a plane blind.</h2>
            </div>
            <p className="text-lg leading-relaxed text-slate-300">
              JetFax started with a bad empty-leg charter — an unreliable operator and an aircraft
              nobody could tell us anything about. Every one of those records is <em>public</em>. So
              we asked the obvious question: why isn&apos;t there a place to type in a tail number and
              see the whole history — maintenance, safety, ratings — before you step on board? That&apos;s
              JetFax. Diligence for everyone renting, chartering, or buying an aircraft.
            </p>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="container-app py-8">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="card hover:border-gold-500/30 transition-colors">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold-500/10 text-gold-400">
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d={f.icon} />
                </svg>
              </span>
              <h3 className="mt-4 font-semibold text-white">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="container-app py-16">
        <div className="mx-auto max-w-2xl text-center">
          <p className="label text-gold-400">How it works</p>
          <h2 className="mt-3 text-3xl font-bold text-white">Three steps to fly informed.</h2>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.n} className="relative rounded-2xl border border-white/10 bg-ink-900/50 p-7">
              <span className="text-4xl font-black text-white/10">{s.n}</span>
              <h3 className="mt-2 text-lg font-semibold text-white">{s.t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Sample reports */}
      <section id="sample-reports" className="container-app scroll-mt-24 py-8">
        <div className="flex items-end justify-between">
          <div>
            <p className="label text-gold-400">See it in action</p>
            <h2 className="mt-3 text-3xl font-bold text-white">Sample reports</h2>
          </div>
          <Link href="/charters" className="hidden text-sm font-medium text-gold-400 hover:text-gold-500 sm:inline">
            Browse charters →
          </Link>
        </div>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {reports.map((r) => (
            <Link key={r.tail} href={`/report/${r.tail}`} className="card group hover:border-gold-500/30 transition-colors">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-mono text-lg font-bold text-white">{r.tail}</p>
                  <p className="text-xs text-slate-400">{r.specs.category}</p>
                </div>
                <SafetyBadge safety={r.safety} size="sm" />
              </div>
              <p className="mt-3 text-sm font-medium text-slate-200">
                {r.specs.manufacturer} {r.specs.model}
              </p>
              <p className="text-xs text-slate-500">{r.specs.yearManufactured} · {r.totalAirframeHours.toLocaleString()} hrs</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-gold-400 group-hover:gap-2 transition-all">
                View report →
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="container-app scroll-mt-24 py-16">
        <div className="mx-auto max-w-2xl text-center">
          <p className="label text-gold-400">FAQ</p>
          <h2 className="mt-3 text-3xl font-bold text-white">Questions, answered.</h2>
        </div>
        <div className="mx-auto mt-10 max-w-3xl divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-ink-900/50">
          {FAQ.map((f) => (
            <details key={f.q} className="group px-6 py-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer items-center justify-between text-left font-semibold text-white">
                {f.q}
                <span className="ml-4 text-gold-400 transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-slate-400">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="container-app py-10">
        <div className="card relative overflow-hidden border-gold-500/20 text-center">
          <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-r from-gold-500/10 via-transparent to-sky-brand/10" />
          <h2 className="text-3xl font-bold text-white">Know before you fly.</h2>
          <p className="mx-auto mt-3 max-w-lg text-slate-300">
            Pull a full history on any aircraft in seconds — then book it or buy it, direct.
          </p>
          <div className="mt-7 flex justify-center">
            <TailSearch size="sm" />
          </div>
        </div>
      </section>
    </>
  );
}
