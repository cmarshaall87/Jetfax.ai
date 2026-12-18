import { ArrowRight, ArrowUpRight, CircleDot, Clock3, Landmark, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Money } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill, TxStatusBadge } from "@/components/app/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Progress } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { getAssetModule } from "@/modules/assets/registry";
import { formatDate, formatDateTime, humanize } from "@/lib/utils";
import { listRecentAudit } from "@/server/services/audit";
import { getActorContext, PORTAL_LABEL, portalFor } from "@/server/services/context";
import { listMyActionItems, listTransactions } from "@/server/services/transactions";

export const metadata: Metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const ctx = await getActorContext();
  const [txs, actions, activity] = await Promise.all([
    listTransactions(ctx.user.id), listMyActionItems(ctx.user.id), listRecentAudit(ctx.user.id, 12),
  ]);
  const live = txs.filter((t) => !["closed", "cancelled"].includes(t.status));
  const byCurrency = new Map<string, number>();
  for (const t of live) byCurrency.set(t.currency, (byCurrency.get(t.currency) ?? 0) + t.priceMinor);
  const openConditions = live.reduce((n, t) => n + t.openRequired, 0);
  const primary = ctx.memberships[0];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={PORTAL_LABEL[portalFor(primary)]}
        title={`Good day, ${ctx.user.fullName.split(" ")[0] || "there"}`}
        description={<>Overview of transactions your organization{ctx.memberships.length > 1 ? "s are" : " is"} party to. All values are simulated.</>}
        actions={<div className="flex gap-2"><Button asChild variant="outline"><Link href="/app/transactions/new">Detailed setup</Link></Button><Button asChild><Link href="/app/transactions/start">Start a closing</Link></Button></div>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={CircleDot} label="Active transactions" value={String(live.length)} sub={`${txs.length} total`} />
        <Kpi icon={Landmark} label="Value in progress" value={[...byCurrency.entries()].length ? undefined : "—"} sub="Agreed prices, simulated">
          {[...byCurrency.entries()].map(([c, v]) => <Money key={c} minor={v} currency={c} compact className="block font-serif text-2xl text-navy-900" />)}
        </Kpi>
        <Kpi icon={Clock3} label="Open required conditions" value={String(openConditions)} sub="Across active transactions" />
        <Kpi icon={ShieldCheck} label="Awaiting your action" value={String(actions.length)} sub="Conditions and approvals" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div><CardTitle>Transactions</CardTitle><CardDescription>Closing rooms you have been invited to.</CardDescription></div>
            <Button asChild variant="ghost" size="sm"><Link href="/app/transactions">View all <ArrowRight /></Link></Button>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            {txs.length === 0 ? <div className="px-6 pb-4"><EmptyState title="No transactions yet">Create one from a registered asset.</EmptyState></div> : (
              <Table>
                <THead><TR><TH>Transaction</TH><TH>Status</TH><TH className="text-right">Price</TH><TH className="w-40">Conditions</TH></TR></THead>
                <TBody>
                  {txs.slice(0, 6).map((t) => {
                    const pct = t.totalRequired ? Math.round(((t.totalRequired - t.openRequired) / t.totalRequired) * 100) : 0;
                    return (
                      <TR key={t.id}>
                        <TD>
                          <Link href={`/app/transactions/${t.id}`} className="font-medium text-navy-900 hover:text-gold-700">{t.assetName}</Link>
                          <p className="text-xs text-muted-foreground">{t.reference} · {getAssetModule(t.assetClass).label} · {t.myRoles.map(humanize).join(", ") || "Creator"}</p>
                        </TD>
                        <TD><TxStatusBadge status={t.status} /></TD>
                        <TD className="text-right"><Money minor={t.priceMinor} currency={t.currency} /></TD>
                        <TD><div className="flex items-center gap-2"><Progress value={pct} /><span className="tabular text-xs text-muted-foreground">{t.totalRequired - t.openRequired}/{t.totalRequired}</span></div></TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Your action queue</CardTitle><CardDescription>Items where your organization is the responsible party.</CardDescription></CardHeader>
          <CardContent>
            {actions.length === 0 ? <EmptyState title="Nothing awaiting you">You are up to date.</EmptyState> : (
              <ul className="divide-y">
                {actions.slice(0, 8).map((a, i) => (
                  <li key={i} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-navy-900">{a.label}</p>
                      <p className="text-xs text-muted-foreground">{a.reference} · as {humanize(a.role)}</p>
                    </div>
                    <Button asChild size="sm" variant="outline"><Link href={`/app/transactions/${a.transactionId}/${a.kind === "approval" ? "settlement" : "conditions"}`} aria-label={`Open ${a.label}`}><ArrowUpRight /></Link></Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Recent activity</CardTitle><CardDescription>From the append-only audit trail of transactions visible to you.</CardDescription></CardHeader>
        <CardContent>
          <ol className="grid gap-x-8 gap-y-3 md:grid-cols-2">
            {activity.map((e) => (
              <li key={e.id} className="flex items-start gap-3 text-sm">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-gold-500" aria-hidden />
                <div className="min-w-0">
                  <p className="text-navy-900"><span className="font-medium">{humanize(e.action)}</span> {e.txReference && <Badge variant="outline" className="ml-1">{e.txReference}</Badge>} {e.actorKind !== "user" && <StatusPill status="info" label={e.actorKind} />}</p>
                  <p className="text-xs text-muted-foreground">{e.actorName ?? (e.actorKind === "partner" ? "Partner (simulated)" : "System")} · {formatDateTime(e.createdAt)}</p>
                </div>
              </li>
            ))}
          </ol>
          {live[0]?.targetClosingDate && <p className="mt-6 text-xs text-muted-foreground">Next target closing: {formatDate(live[0].targetClosingDate)}</p>}
        </CardContent>
      </Card>
    </div>
  );
}

function Kpi({ icon: Icon, label, value, sub, children }: { icon: React.ElementType; label: string; value?: string; sub: string; children?: React.ReactNode }) {
  return (
    <Card className="relative overflow-hidden">
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
          <Icon className="size-4 text-gold-500" aria-hidden />
        </div>
        <div className="mt-3">{value !== undefined ? <p className="font-serif text-3xl text-navy-900">{value}</p> : children}</div>
        <p className="mt-1 text-xs text-muted-foreground">{sub}</p>
      </CardContent>
    </Card>
  );
}
