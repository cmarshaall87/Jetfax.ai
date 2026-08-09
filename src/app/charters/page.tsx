import type { Metadata } from "next";
import Link from "next/link";
import { listEmptyLegs } from "@/lib/data";
import { money, longDate } from "@/lib/format";
import { TailSearch } from "@/components/TailSearch";

export const metadata: Metadata = {
  title: "Empty legs & charters",
  description: "Book discounted empty-leg flights and charters directly — every aircraft comes with its JetFax safety grade. No brokers.",
};

const GRADE_COLOR: Record<string, string> = {
  "A+": "text-emerald-400",
  A: "text-emerald-400",
  B: "text-lime-400",
  C: "text-gold-400",
  D: "text-orange-400",
  F: "text-red-400",
};

export default function ChartersPage() {
  const legs = listEmptyLegs().sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="container-app py-12">
      <div className="max-w-2xl">
        <p className="label text-gold-400">Charters &amp; empty legs</p>
        <h1 className="mt-3 text-4xl font-black text-white">Every flight, safety-graded.</h1>
        <p className="mt-4 text-lg text-slate-300">
          The empty legs that had us worried is exactly why JetFax exists. Here, every aircraft shows
          its JetFax grade up front — so you book with your eyes open. Then you book direct, no broker.
        </p>
      </div>

      <div className="mt-8">
        <TailSearch size="sm" />
      </div>

      <div className="mt-10 overflow-hidden rounded-2xl border border-white/10">
        <table className="w-full text-left text-sm">
          <thead className="bg-white/5 text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="px-5 py-4">Route</th>
              <th className="px-5 py-4">Date</th>
              <th className="hidden px-5 py-4 sm:table-cell">Aircraft</th>
              <th className="px-5 py-4">Grade</th>
              <th className="px-5 py-4">Price</th>
              <th className="px-5 py-4"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {legs.map((leg) => (
              <tr key={leg.id} className="transition-colors hover:bg-white/5">
                <td className="px-5 py-4 font-medium text-white">
                  {leg.from} <span className="text-slate-500">→</span> {leg.to}
                  <span className="block text-xs text-slate-500 sm:hidden">{leg.aircraft}</span>
                </td>
                <td className="px-5 py-4 text-slate-300">{longDate(leg.date)}</td>
                <td className="hidden px-5 py-4 text-slate-300 sm:table-cell">
                  {leg.aircraft}
                  <span className="block text-xs text-slate-500">{leg.category} · {leg.seats} seats</span>
                </td>
                <td className="px-5 py-4">
                  <Link href={`/report/${leg.tail}`} className={`font-bold ${GRADE_COLOR[leg.safetyGrade]} hover:underline`}>
                    {leg.safetyGrade}
                  </Link>
                </td>
                <td className="px-5 py-4 font-semibold text-gold-400">{money(leg.priceUsd)}</td>
                <td className="px-5 py-4 text-right">
                  <Link href={`/book/${leg.tail}`} className="btn-gold px-4 py-2 text-xs">
                    Book
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-6 text-center text-xs text-slate-500">
        Tap any grade to read the full JetFax report before you book.
      </p>
    </div>
  );
}
