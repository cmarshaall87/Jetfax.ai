import { ArrowRight, Check, FileLock2, Fingerprint, Landmark, ScrollText, ShieldHalf, Workflow, X } from "lucide-react";
import Link from "next/link";
import { FxExposureCalculator } from "@/components/app/fx-exposure-calculator";
import { Logo } from "@/components/app/logo";
import { SimulationBanner } from "@/components/app/simulation-banner";
import { Button } from "@/components/ui/button";
import { ASSET_MODULES } from "@/modules/assets/registry";

const NOT_SELLING = ["Cryptocurrency or stablecoins", "Another listing platform", "A replacement CRM", "Our own escrow accounts", "Our own insurance policies", "Blockchain as a product"];
const SELLING = ["Transaction security", "Currency certainty, via institutional FX", "Seamless transaction completion", "Integration with existing brokerage systems", "Access to independent institutional escrow", "Verifiable, tamper-evident transaction records"];

const PAIN = [
  ["Fraudulent wire instructions", "Payment details are confirmed directly with the escrow provider through an authenticated channel — never relayed through email or CloseLayer."],
  ["Uncertainty over where funds are held", "Funding status comes from the independent escrow provider itself, recorded with its reference."],
  ["Sellers unsure the buyer has funds", "Institution-confirmed proof of funds, linked to the closing condition that depends on it."],
  ["Many banks, lawyers and providers", "One permission-controlled closing room for every party."],
  ["Currency movements before closing", "Access to institutional FX quotes and currency-protection options from regulated providers."],
  ["Broker commissions delayed or disputed", "Commissions are itemized in the agreed settlement schedule before closing, not left to after-the-fact payment."],
  ["Missing documents or conditions", "Asset-specific checklists; nothing advances until required conditions are met or formally waived by counsel."],
  ["Fraud exposure", "Access to independently underwritten protection — never described as insured without written confirmation."],
];

const FLOW = [
  { icon: Workflow, title: "Your existing systems", body: "CRM, listings, purchase agreement and client relationships stay where they are." },
  { icon: Fingerprint, title: "CloseLayer", body: "Identity and document verification, closing conditions, settlement schedule and a shared, tamper-evident record." },
  { icon: Landmark, title: "Independent institutions", body: "Escrow holds funds · FX converts currency · underwriters place protection. Each under its own licence and contract." },
  { icon: Check, title: "Verified closing", body: "Seller paid, broker paid, buyer receives ownership documents — released by the escrow provider per the agreed terms." },
];

export default function Landing() {
  const classes = Object.values(ASSET_MODULES).map((m) => m.label);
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
            <p className="eyebrow text-gold-400">The trust infrastructure for high-value transactions</p>
            <h1 className="mt-4 font-serif text-5xl font-semibold leading-[1.05] text-ivory-50 md:text-6xl">
              Buy with confidence.<br />Sell with certainty.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-ivory-200/80">
              CloseLayer provides secure, independent transaction infrastructure that makes buying and selling high-value assets simpler,
              more transparent and better protected. Independent escrow. Institutional foreign exchange. Verified transactions.
              One seamless closing experience.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild variant="gold" size="lg"><Link href="/login">Explore the demo closing room <ArrowRight /></Link></Button>
            </div>
          </div>
          <div className="rounded-lg border border-navy-700 bg-navy-800/60 p-6 text-ivory-100 shadow-2xl">
            <p className="eyebrow text-gold-400">Demo transaction · fictional</p>
            <p className="mt-3 font-serif text-2xl">M/Y Aurelia Nova · 62.4m</p>
            <p className="mt-1 text-sm text-ivory-300/80">Singapore family office acquiring from a European seller through Monaco brokers</p>
            <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
              <div><dt className="text-ivory-300/60">Purchase price</dt><dd className="mt-1 font-serif text-xl text-gold-300">€25,000,000</dd></div>
              <div><dt className="text-ivory-300/60">Deposit (simulated)</dt><dd className="mt-1 font-serif text-xl">€2,500,000</dd></div>
              <div><dt className="text-ivory-300/60">Parties</dt><dd className="mt-1">7 organizations</dd></div>
              <div><dt className="text-ivory-300/60">Settlement</dt><dd className="mt-1">Bank transfer to independent escrow</dd></div>
            </dl>
          </div>
        </div>
      </header>

      <main className="container space-y-24 py-20">
        <section className="grid gap-6 md:grid-cols-2">
          <div className="rounded-lg border bg-card p-8">
            <p className="eyebrow">What CloseLayer is not</p>
            <ul className="mt-4 space-y-2">{NOT_SELLING.map((t) => <li key={t} className="flex gap-2 text-sm text-muted-foreground"><X className="mt-0.5 size-4 shrink-0 text-claret-600" aria-hidden />{t}</li>)}</ul>
          </div>
          <div className="rounded-lg border border-gold-400/60 bg-card p-8">
            <p className="eyebrow">What CloseLayer provides</p>
            <ul className="mt-4 space-y-2">{SELLING.map((t) => <li key={t} className="flex gap-2 text-sm text-navy-900"><Check className="mt-0.5 size-4 shrink-0 text-sage-500" aria-hidden />{t}</li>)}</ul>
          </div>
        </section>

        <section>
          <p className="eyebrow">How it works</p>
          <h2 className="mt-2 font-serif text-3xl font-semibold text-navy-900">We connect existing infrastructure into one independently verified closing.</h2>
          <ol className="mt-8 grid gap-px overflow-hidden rounded-lg border bg-border md:grid-cols-4">
            {FLOW.map(({ icon: Icon, title, body }, i) => (
              <li key={title} className="bg-card p-6">
                <p className="font-mono text-xs text-gold-600">0{i + 1}</p>
                <Icon className="mt-3 size-5 text-gold-500" aria-hidden />
                <h3 className="mt-3 font-semibold text-navy-900">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-muted-foreground">CloseLayer coordinates the transaction. Independent contracted institutions retain custody, execute financial transactions and authorize disbursements. No cryptocurrency, no new bank account with CloseLayer, no digital wallet.</p>
        </section>

        <section>
          <p className="eyebrow">Why brokers use it</p>
          <h2 className="mt-2 font-serif text-3xl font-semibold text-navy-900">Problems in today&apos;s closings, solved through independent partners.</h2>
          <dl className="mt-8 grid gap-px overflow-hidden rounded-lg border bg-border md:grid-cols-2">
            {PAIN.map(([pain, fix]) => (
              <div key={pain} className="bg-card p-6"><dt className="font-medium text-navy-900">{pain}</dt><dd className="mt-1 text-sm leading-relaxed text-muted-foreground">{fix}</dd></div>
            ))}
          </dl>
        </section>

        <section className="rounded-lg border bg-card p-8">
          <p className="eyebrow">Currency exposure</p>
          <h2 className="mt-2 font-serif text-3xl font-semibold text-navy-900">A buyer holding dollars, a yacht priced in euros.</h2>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">A real financial problem solved through institutional FX — not through a stablecoin. Try your own numbers.</p>
          <FxExposureCalculator className="mt-6" defaults={{ price: "25000000", priceCurrency: "EUR", fundingCurrency: "USD", depositPct: "10", initialRate: "1.10", closingRate: "1.15" }} />
        </section>

        <section className="grid gap-8 md:grid-cols-[1fr_2fr] md:items-start">
          <div>
            <p className="eyebrow">Asset classes</p>
            <h2 className="mt-2 font-serif text-3xl font-semibold text-navy-900">One engine. Asset-specific procedures.</h2>
          </div>
          <div>
            <ul className="flex flex-wrap gap-2">{classes.map((c) => <li key={c} className="rounded-full border bg-card px-3 py-1 text-sm text-navy-900">{c}</li>)}</ul>
            <div className="mt-6 grid gap-4 text-sm text-muted-foreground sm:grid-cols-3">
              <p><FileLock2 className="mb-2 size-5 text-gold-500" aria-hidden />Private, versioned document vault with short-lived access links.</p>
              <p><ScrollText className="mb-2 size-5 text-gold-500" aria-hidden />Append-only, hash-chained transaction record — tamper-evident without a blockchain.</p>
              <p><ShieldHalf className="mb-2 size-5 text-gold-500" aria-hidden />Tenant isolation enforced in the database; parties see only what they are invited to.</p>
            </div>
          </div>
        </section>

        <p className="mx-auto max-w-3xl text-center text-xs leading-relaxed text-muted-foreground">
          CloseLayer is a software provider. It does not receive or hold customer funds, control custodial accounts, execute currency trades,
          underwrite insurance, issue digital currency or make decisions on behalf of an escrow agent. Named institutions are candidate partners,
          not confirmed partnerships. This is a prototype running in simulation mode with fictional data. It is not production-ready, regulated
          or certified, and nothing in it constitutes a real transaction, payment instruction, insurance cover or legal act.
        </p>
      </main>
    </div>
  );
}
