import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getReport } from "@/lib/data";
import { money } from "@/lib/format";
import { SafetyBadge } from "@/components/SafetyBadge";
import { RequestForm } from "@/components/RequestForm";

export async function generateMetadata({ params }: { params: Promise<{ tail: string }> }): Promise<Metadata> {
  const { tail } = await params;
  const r = getReport(tail);
  return { title: r ? `Make an offer on ${r.tail}` : "Make an offer" };
}

export default async function BuyPage({ params }: { params: Promise<{ tail: string }> }) {
  const { tail } = await params;
  const r = getReport(tail);
  if (!r) notFound();

  const listed = r.availability.forSale;

  return (
    <div className="container-app py-10">
      <Link href={`/report/${r.tail}`} className="text-sm text-slate-400 hover:text-white">
        ← Back to {r.tail} report
      </Link>

      <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-6">
          <div className="card">
            <div className="flex items-center gap-4">
              <SafetyBadge safety={r.safety} size="sm" />
              <div>
                <h1 className="font-mono text-2xl font-bold text-white">{r.tail}</h1>
                <p className="text-sm text-slate-300">
                  {r.specs.manufacturer} {r.specs.model} · {r.specs.yearManufactured}
                </p>
                <p className="text-xs text-slate-500">Grade {r.safety.grade} · {r.specs.category}</p>
              </div>
            </div>
            <div className="mt-5 rounded-xl border border-white/5 bg-ink-800/60 p-4">
              <p className="label">{listed ? "Asking price" : "Listing status"}</p>
              <p className="mt-1 text-xl font-bold text-white">
                {listed ? money(r.availability.askingPriceUsd) : "Not officially for sale"}
              </p>
            </div>
          </div>

          {!listed && (
            <div className="rounded-2xl border border-gold-500/25 bg-gold-500/5 p-5">
              <p className="text-sm font-semibold text-white">Not for sale? Make an offer anyway.</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                One of JetFax&apos;s core ideas: you shouldn&apos;t need a plane to be listed to buy it.
                Send a serious offer and we&apos;ll route it directly to the owner. Every plane has a price.
              </p>
            </div>
          )}
        </div>

        <div>
          <p className="label text-gold-400">Direct purchase offer</p>
          <h2 className="mt-2 text-2xl font-bold text-white">
            {listed ? `Make an offer on ${r.tail}` : `Offer on ${r.tail}, unlisted`}
          </h2>
          <p className="mt-2 mb-5 text-sm text-slate-400">
            Straight to the owner — no broker commission on either side.
          </p>
          <RequestForm mode="offer" tail={r.tail} suggestedAmount={r.availability.askingPriceUsd} />
        </div>
      </div>
    </div>
  );
}
