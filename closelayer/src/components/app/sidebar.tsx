"use client";

import { Boxes, Building2, Calculator, CreditCard, FileLock2, LayoutDashboard, Menu, PlugZap, Scale, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";

const NAV = [
  { href: "/app", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/app/transactions", label: "Transactions", icon: Scale },
  { href: "/app/assets", label: "Assets", icon: Boxes },
  { href: "/app/documents", label: "Document vault", icon: FileLock2 },
];
const ADMIN = [
  { href: "/app/organization", label: "Organization", icon: Building2 },
  { href: "/app/billing", label: "Billing", icon: CreditCard },
  { href: "/app/integrations", label: "Integrations", icon: PlugZap },
  { href: "/app/economics", label: "Validation model", icon: Calculator },
];

export function Sidebar({ userName, orgName, portal, signOut }: { userName: string; orgName: string; portal: string; signOut: () => Promise<void> }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  const link = (item: (typeof NAV)[number] & { exact?: boolean }) => {
    const active = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + "/");
    const Icon = item.icon;
    return (
      <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
        className={cn("group flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
          active ? "bg-navy-800 text-ivory-50" : "text-ivory-200/75 hover:bg-navy-800/60 hover:text-ivory-50")}>
        <Icon className={cn("size-4", active ? "text-gold-400" : "text-ivory-300/60 group-hover:text-gold-300")} aria-hidden />
        {item.label}
      </Link>
    );
  };

  const panel = (
    <div className="flex h-full flex-col bg-navy-900 text-ivory-100">
      <div className="flex h-16 items-center px-5"><Link href="/app" aria-label="CloseLayer home"><Logo light /></Link></div>
      <div className="mx-5 hairline" />
      <div className="px-5 pt-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-400">{portal}</p>
        <p className="mt-0.5 truncate text-sm text-ivory-100" title={orgName}>{orgName}</p>
      </div>
      <nav className="mt-5 flex-1 space-y-1 px-3" aria-label="Main">
        {NAV.map(link)}
        <p className="px-3 pb-1 pt-6 text-[10px] font-semibold uppercase tracking-[0.18em] text-ivory-300/50">Administration</p>
        {ADMIN.map(link)}
      </nav>
      <div className="border-t border-navy-700 p-4">
        <p className="truncate text-sm text-ivory-50">{userName}</p>
        <form action={signOut}>
          <button type="submit" className="mt-1 text-xs text-ivory-300/70 underline-offset-4 hover:text-gold-300 hover:underline">Sign out</button>
        </form>
      </div>
    </div>
  );

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{panel}</aside>
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-navy-900 px-4 lg:hidden">
        <Logo light />
        <button type="button" onClick={() => setOpen(true)} className="rounded-md p-2 text-ivory-100" aria-label="Open navigation" aria-expanded={open}>
          <Menu className="size-5" />
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button type="button" className="absolute inset-0 bg-navy-950/60" aria-label="Close navigation" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 shadow-xl">
            {panel}
            <button type="button" onClick={() => setOpen(false)} className="absolute right-3 top-4 rounded-md p-1 text-ivory-200" aria-label="Close navigation">
              <X className="size-5" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
