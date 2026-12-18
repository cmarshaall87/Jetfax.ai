import { Check } from "lucide-react";
import Link from "next/link";
import { Money } from "@/components/app/money";
import { SimBadge, TxStatusBadge } from "@/components/app/status";
import { LIFECYCLE, STATUS_LABEL } from "@/core/engine/states";
import { cn, formatDate } from "@/lib/utils";
import { getAssetModule } from "@/modules/assets/registry";
import { loadRoom } from "./room";
import { RoomTabs } from "./tabs";

export default async function RoomLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { room } = await loadRoom(id);
  const tx = room.transaction;
  const r = room.readiness;
  const stage = LIFECYCLE.indexOf(tx.status);
  return (
    <div className="space-y-6">
      <div>
        <Link href="/app/transactions" className="text-xs text-muted-foreground hover:text-navy-900">← Transactions</Link>
        <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="eyebrow">{getAssetModule(tx.assetClass).label} · {tx.reference} · Digital closing room</p>
            <h1 className="mt-1 truncate text-3xl font-semibold text-navy-900 md:text-4xl">{tx.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <TxStatusBadge status={tx.status} /><SimBadge />
              <span>Target closing {formatDate(tx.targetClosingDate)}</span>
              <span aria-hidden>·</span><span>Terms v{tx.approvalEpoch}</span>
            </div>
          </div>
          <dl className="grid grid-cols-3 gap-6 rounded-lg border bg-card px-6 py-4 shadow-soft">
            <div><dt className="text-[11px] uppercase tracking-wider text-muted-foreground">Price</dt><dd className="mt-1 font-serif text-xl text-navy-900"><Money minor={tx.priceMinor} currency={tx.currency} /></dd></div>
            <div><dt className="text-[11px] uppercase tracking-wider text-muted-foreground">Deposit</dt><dd className="mt-1 font-serif text-xl text-navy-900"><Money minor={tx.depositMinor} currency={tx.currency} compact /></dd></div>
            <div><dt className="text-[11px] uppercase tracking-wider text-muted-foreground">Conditions</dt><dd className="mt-1 font-serif text-xl text-navy-900 tabular">{r.progress.resolved}/{r.progress.total}</dd></div>
          </dl>
        </div>
      </div>

      <ol className="grid grid-cols-3 gap-2 md:grid-cols-6" aria-label="Lifecycle">
        {LIFECYCLE.map((s, i) => {
          const done = stage > i || tx.status === "closed";
          const current = stage === i && tx.status !== "closed";
          return (
            <li key={s} className={cn("flex items-center gap-2 rounded-md border px-3 py-2 text-xs",
              done ? "border-sage-500/30 bg-sage-100/60 text-sage-500" : current ? "border-gold-500 bg-gold-300/20 font-medium text-navy-900" : "bg-card text-muted-foreground")}
              aria-current={current ? "step" : undefined}>
              <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full border text-[10px]", done ? "border-sage-500 bg-sage-500 text-white" : current ? "border-gold-500 text-gold-700" : "")}>
                {done ? <Check className="size-3" /> : i + 1}
              </span>
              <span className="truncate">{STATUS_LABEL[s]}</span>
            </li>
          );
        })}
      </ol>
      {(tx.status === "on_hold" || tx.status === "cancelled") && (
        <p className="rounded-md border border-claret-600/30 bg-claret-100 px-4 py-2 text-sm text-claret-600">This transaction is {STATUS_LABEL[tx.status].toLowerCase()}.</p>
      )}

      <RoomTabs base={`/app/transactions/${tx.id}`} counts={{
        conditions: r.outstanding.length ? String(r.outstanding.length) : undefined,
        documents: String(room.documents.length),
        approvals: tx.status === "ready_to_close" ? `${r.approvals.filter((a) => a.state === "current").length}/4` : undefined,
      }} />
      <div>{children}</div>
    </div>
  );
}
