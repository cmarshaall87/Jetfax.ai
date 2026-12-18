export function Logo({ className = "", light = false }: { className?: string; light?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
        <rect x="1" y="1" width="30" height="30" rx="6" fill={light ? "#f8f5ec" : "#0a1a33"} />
        <path d="M9 11h14M9 16h14M9 21h9" stroke="#b08d57" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      <span className={`font-serif text-[1.35rem] font-semibold tracking-tight ${light ? "text-ivory-100" : "text-navy-900"}`}>
        Close<span className="text-gold-500">Layer</span>
      </span>
    </span>
  );
}
