import { ArrowRight, FileLock2, Fingerprint, Landmark, Scale, ScrollText, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/app/logo";
import { SimulationBanner } from "@/components/app/simulation-banner";
import { Button } from "@/components/ui/button";

const PILLARS = [
  { icon: Scale, title: "Conditional closing engine", body: "Every closing condition, legal authorization and partner confirmation is a separate, auditable record. Nothing advances until the gates are met." },
  { icon: Fingerprint, title: "Verified counterparties", body: "Identity, proof-of-funds and sanctions results from institutional partners are linked to the conditions that depend on them." },
  { icon: FileLock2, title: "Private document vault", body: "Versioned, hash-fingerprinted documents in private storage, released only through short-lived, access-checked links." },
  { icon: Landmark, title: "Partners hold the funds", body: "Regulated escrow partners hold and release client money under their own controls. CloseLayer coordinates; it never holds or moves assets." },
  { icon: ScrollText, title: "Tamper-evident audit", body: "An append-only, hash-chained event history records who did what, when, and against which version of the terms." },
  { icon: ShieldCheck, title: "Tenant isolation by design", body: "Row-level security in the database ensures organizations only ever see transactions they have been explicitly invited to." },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-ivory-100">
      <SimulationBanner />
      <header className="bg-navy-900">
        <div className="container flex h-20 items-center justify-between">
          <Logo light />
          <nav className="flex items-center gap-3">
            <Link href="/login" className="text-sm text-ivory-200 hover:text-gold-300">Sign in</Link>
            <Button asChild variant="gold" size="sm"><Link href="/register">Request workspace</Link></Button>
          </nav>
        </div>
        <div className="container grid gap-12 pb-24 pt-16 lg:grid-cols-[1.2fr_1fr] lg:items-end">
          <div>
            <p className="eyebrow text-gold-400">Transaction security & closing operating system</p>
            <h1 className="mt-4 font-serif text-5xl font-semibold leading-[1.05] text-ivory-50 md:text-6xl">
              The closing room for assets that cannot afford a mistake.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-ivory-200/80">
              CloseLayer helps buyers, sellers, brokers, counsel and regulated institutions verify, coordinate and close international
              superyacht transactions — with an architecture ready for aircraft, real estate, fine art and more.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild variant="gold" size="lg"><Link href="/login">Explore the demo closing room <ArrowRight /></Link></Button>
            </div>
          </div>
          <div className="rounded-lg border border-navy-700 bg-navy-800/60 p-6 text-ivory-100 shadow-2xl">
            <p className="eyebrow text-gold-400">Demo transaction · fictional</p>
            <p className="mt-3 font-serif text-2xl">M/Y Aurelia Nova · 62.4m</p>
            <p className="mt-1 text-sm text-ivory-300/80">Singapore family office acquiring from a European seller</p>
            <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
              <div><dt className="text-ivory-300/60">Purchase price</dt><dd className="mt-1 font-serif text-xl text-gold-300">€25,000,000</dd></div>
              <div><dt className="text-ivory-300/60">Deposit (simulated)</dt><dd className="mt-1 font-serif text-xl">€2,500,000</dd></div>
              <div><dt className="text-ivory-300/60">Parties</dt><dd className="mt-1">7 organizations</dd></div>
              <div><dt className="text-ivory-300/60">Closing conditions</dt><dd className="mt-1">14 tracked</dd></div>
            </dl>
          </div>
        </div>
      </header>
      <main className="container py-20">
        <div className="grid gap-px overflow-hidden rounded-lg border bg-border md:grid-cols-2 lg:grid-cols-3">
          {PILLARS.map(({ icon: Icon, title, body }) => (
            <div key={title} className="bg-card p-8">
              <Icon className="size-5 text-gold-500" aria-hidden />
              <h2 className="mt-4 text-xl font-semibold text-navy-900">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
        <p className="mx-auto mt-16 max-w-3xl text-center text-xs leading-relaxed text-muted-foreground">
          CloseLayer is a software provider — not a bank, money transmitter, stablecoin issuer, escrow agent or digital-asset custodian.
          This is a prototype running in simulation mode with fictional data. It is not production-ready, regulated or certified, and
          nothing in it constitutes a real transaction, payment instruction or legal act.
        </p>
      </main>
    </div>
  );
}
