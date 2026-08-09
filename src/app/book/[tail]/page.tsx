import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getReport } from "@/lib/data";
import { money, longDate } from "@/lib/format";
import { SafetyBadge } from "@/components/SafetyBadge";
import { RequestForm } from "@/components/RequestForm";

export async function generateMetadata({ params }: { params: Promise<{ tail: string }> }): Promise<Metadata> {
  const { tail } = await params;
  const r = getReport(tail);
  return { title: r ? `Charter ${r.tail} — ${r.specs.model}` : "Charter request" };
}

export default async function BookPage({ params }: { params: Promise<{ tail: string }> }) {
  const { tail } = await params;
  const r = getReport(tail);
  if (!r) notFound();

  return (
    <div className="container-app py-10">
      <Link href={`/report/${r.tail}`} className="text-sm text-slate-400 hover:text-white">
        ← Back to {r.tail} report
      </Link>

      <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        {/* Aircraft summary */}
        <div className="space-y-6">
          <div className="card">
            <div className="flex items-center gap-4">
              <SafetyBadge safety={r.safety} size="sm" />
              <div>
                <h1 className="font-mono text-2xl font-bold text-white">{r.tail}</h1>
                <p className="text-sm text-slate-300">
                  {r.specs.manufacturer} {r.specs.model}
                </p>
                <p className="text-xs text-slate-500">Grade {r.safety.grade} · {r.specs.category}</p>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl border border-white/5 bg-ink-800/60 p-3">
                <p className="label">Hourly rate</p>
                <p className="mt-1 font-bold text-white">
                  {r.availability.hourlyRateUsd ? `${money(r.availability.hourlyRateUsd)}/hr` : "On request"}
                </p>
              </div>
              <div className="rounded-xl border border-white/5 bg-ink-800/60 p-3">
                <p className="label">Seats</p>
                <p className="mt-1 font-bold text-white">{r.specs.seats}</p>
              </div>
            </div>
          </div>

          {r.availability.emptyLegs.length > 0 && (
            <div className="card">
              <p className="label text-gold-400">Discounted empty legs</p>
              <ul className="mt-3 space-y-3">
                {r.availability.emptyLegs.map((leg) => (
                  <li key={leg.id} className="rounded-xl border border-white/10 bg-ink-800/50 p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-white">
                        {leg.from} → {leg.to}
                      </p>
                      <p className="text-sm font-bold text-gold-400">{money(leg.priceUsd)}</p>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {longDate(leg.date)} · up to {leg.seats} seats
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Form */}
        <div>
          <p className="label text-gold-400">Direct charter request</p>
          <h2 className="mt-2 text-2xl font-bold text-white">Book {r.tail}, broker-free.</h2>
          <p className="mt-2 mb-5 text-sm text-slate-400">
            Your request goes straight to {r.availability.operator}. No middleman, no markup.
          </p>
          <RequestForm mode="booking" tail={r.tail} />
        </div>
      </div>
    </div>
  );
}
