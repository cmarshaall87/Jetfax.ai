import Link from "next/link";
import { Logo } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-white/5 bg-ink-950/60">
      <div className="container-app grid gap-10 py-14 md:grid-cols-4">
        <div className="md:col-span-2">
          <Logo />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
            The Carfax for aircraft. Enter a tail number and get an honest snapshot of any plane&apos;s
            safety, maintenance, and ownership history — then book or buy it directly. No brokers.
          </p>
          <p className="mt-4 text-xs text-slate-500">
            Built on public records: FAA Aircraft Registry, FAA Airworthiness Directives, and the NTSB
            Aviation Accident Database.
          </p>
        </div>
        <div>
          <h4 className="label mb-4">Product</h4>
          <ul className="space-y-2.5 text-sm text-slate-400">
            <li><Link href="/how-it-works" className="hover:text-white">How it works</Link></li>
            <li><Link href="/charters" className="hover:text-white">Empty legs &amp; charters</Link></li>
            <li><Link href="/pilots" className="hover:text-white">Pilot history (v2.0)</Link></li>
            <li><Link href="/#lookup" className="hover:text-white">Run a report</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="label mb-4">Company</h4>
          <ul className="space-y-2.5 text-sm text-slate-400">
            <li><Link href="/#mission" className="hover:text-white">Our mission</Link></li>
            <li><Link href="/#faq" className="hover:text-white">FAQ</Link></li>
            <li><a href="mailto:hello@jetfax.ai" className="hover:text-white">hello@jetfax.ai</a></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/5">
        <div className="container-app flex flex-col items-start justify-between gap-3 py-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>© {2026} JetFax.ai — Fly informed.</p>
          <p className="max-w-xl">
            JetFax reports aggregate public safety records for diligence purposes and are not a
            substitute for a pre-buy inspection or an operator&apos;s airworthiness determination.
          </p>
        </div>
      </div>
    </footer>
  );
}
