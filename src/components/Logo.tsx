import Link from "next/link";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`group inline-flex items-center gap-2.5 ${className}`}>
      <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-gold-400 to-gold-600 shadow-glow">
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-ink-950" fill="currentColor" aria-hidden>
          <path d="M2.5 12.5 21 4l-4.2 8.4L21 20l-8.5-3.5L4 21l3.2-6.2L2.5 12.5Z" />
        </svg>
      </span>
      <span className="text-lg font-bold tracking-tight text-white">
        Jet<span className="text-gold-400">Fax</span>
        <span className="text-slate-500">.ai</span>
      </span>
    </Link>
  );
}
