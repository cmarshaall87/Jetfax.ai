import Link from "next/link";
import { TailSearch } from "@/components/TailSearch";

export default function NotFound() {
  return (
    <div className="container-app py-24">
      <div className="mx-auto max-w-xl text-center">
        <p className="label text-gold-400">404 · Off course</p>
        <h1 className="mt-3 text-4xl font-black text-white">This page didn&apos;t file a flight plan.</h1>
        <p className="mt-4 text-slate-400">
          Let&apos;s get you back on track. Run a report on any tail number, or head home.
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
