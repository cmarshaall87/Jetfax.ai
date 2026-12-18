import Link from "next/link";
import { Logo } from "@/components/app/logo";
import { SimulationBanner } from "@/components/app/simulation-banner";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-ivory-100">
      <SimulationBanner />
      <div className="grid flex-1 lg:grid-cols-[1fr_1.1fr]">
        <aside className="relative hidden overflow-hidden bg-navy-900 p-12 text-ivory-100 lg:flex lg:flex-col lg:justify-between">
          <Link href="/"><Logo light /></Link>
          <div>
            <p className="eyebrow text-gold-400">Closing operating system</p>
            <p className="mt-4 max-w-md font-serif text-4xl leading-tight">Verification, conditions, authorizations and partner confirmations — each on the record.</p>
          </div>
          <p className="text-xs text-ivory-300/60">Prototype · simulation mode · fictional data only</p>
          <div className="pointer-events-none absolute -right-24 top-1/3 size-96 rounded-full border border-gold-500/20" />
          <div className="pointer-events-none absolute -right-10 top-1/3 size-64 rounded-full border border-gold-500/10" />
        </aside>
        <main className="flex items-center justify-center p-6 md:p-12">{children}</main>
      </div>
    </div>
  );
}
