"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function RoomTabs({ base, counts }: { base: string; counts: Record<string, string | undefined> }) {
  const pathname = usePathname();
  const tabs = [
    { href: base, label: "Overview" },
    { href: `${base}/conditions`, label: "Milestones", count: counts.conditions },
    { href: `${base}/documents`, label: "Document vault", count: counts.documents },
    { href: `${base}/funding`, label: "Verification, funding & FX" },
    { href: `${base}/settlement`, label: "Settlement & approvals", count: counts.approvals },
    { href: `${base}/audit`, label: "Audit trail" },
  ];
  return (
    <nav className="-mb-px flex gap-1 overflow-x-auto border-b" aria-label="Closing room sections">
      {tabs.map((t) => {
        const active = pathname === t.href;
        return (
          <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined}
            className={cn("whitespace-nowrap border-b-2 px-3 py-3 text-sm transition-colors",
              active ? "border-gold-500 font-medium text-navy-900" : "border-transparent text-muted-foreground hover:text-navy-900")}>
            {t.label}
            {t.count && <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] tabular">{t.count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
