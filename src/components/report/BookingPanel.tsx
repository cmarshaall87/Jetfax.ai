import Link from "next/link";
import type { AircraftReport } from "@/lib/types";
import { money } from "@/lib/format";

export function BookingPanel({ r }: { r: AircraftReport }) {
  const a = r.availability;
  return (
    <div className="card border-gold-500/25 bg-gradient-to-br from-ink-900/90 to-ink-800/50">
      <p className="label text-gold-400">Book or buy — direct, no brokers</p>

      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl border border-white/5 bg-ink-800/60 p-3">
          <p className="label">Charter rate</p>
          <p className="mt-1 font-bold text-white">
            {a.hourlyRateUsd ? `${money(a.hourlyRateUsd)}/hr` : "On request"}
          </p>
        </div>
        <div className="rounded-xl border border-white/5 bg-ink-800/60 p-3">
          <p className="label">Status</p>
          <p className="mt-1 font-bold text-white">{a.forSale ? "For sale" : "Not listed"}</p>
        </div>
      </div>

      {a.forSale && a.askingPriceUsd && (
        <p className="mt-3 text-sm text-slate-300">
          Asking price <span className="font-bold text-white">{money(a.askingPriceUsd)}</span>
        </p>
      )}

      <div className="mt-5 space-y-3">
        {a.charterAvailable && (
          <Link href={`/book/${r.tail}`} className="btn-gold w-full">
            Request a charter
          </Link>
        )}
        <Link href={`/buy/${r.tail}`} className="btn-ghost w-full">
          {a.forSale ? "Make an offer" : "Make an offer anyway"}
        </Link>
      </div>

      {!a.forSale && a.acceptsOffers && (
        <p className="mt-3 text-xs leading-relaxed text-slate-400">
          Not officially for sale? On JetFax you can still send a direct offer — we&apos;ll pass it
          straight to the owner. Every plane has a price.
        </p>
      )}

      <p className="mt-4 border-t border-white/5 pt-3 text-xs text-slate-500">
        Operated by {a.operator}
      </p>
    </div>
  );
}
