export function Section({
  id,
  title,
  count,
  children,
}: {
  id?: string;
  title: string;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="card scroll-mt-24">
      <div className="mb-5 flex items-center gap-3">
        <h2 className="text-lg font-bold text-white">{title}</h2>
        {count != null && (
          <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-xs font-semibold text-slate-300">
            {count}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

const SEVERITY_DOT: Record<string, string> = {
  info: "bg-sky-brand",
  minor: "bg-gold-400",
  major: "bg-orange-400",
  critical: "bg-red-400",
};

export function TimelineDot({ severity }: { severity: string }) {
  return (
    <span className="relative flex h-3 w-3 shrink-0 items-center justify-center">
      <span className={`h-3 w-3 rounded-full ring-4 ring-ink-900 ${SEVERITY_DOT[severity] ?? "bg-slate-400"}`} />
    </span>
  );
}
