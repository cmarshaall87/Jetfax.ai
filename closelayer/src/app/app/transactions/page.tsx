import type { Metadata } from "next";
import Link from "next/link";
import { Money } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { TxStatusBadge } from "@/components/app/status";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Progress } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { formatDate, humanize } from "@/lib/utils";
import { getAssetModule } from "@/modules/assets/registry";
import { requireUser } from "@/server/auth/session";
import { listTransactions } from "@/server/services/transactions";

export const metadata: Metadata = { title: "Transactions" };

export default async function Transactions() {
  const user = await requireUser();
  const txs = await listTransactions(user.id);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Transaction dashboard" title="Transactions" description="Only transactions your organization has been explicitly invited to are visible." actions={<div className="flex gap-2"><Button asChild variant="outline"><Link href="/app/transactions/new">Detailed setup</Link></Button><Button asChild><Link href="/app/transactions/start">Start a closing</Link></Button></div>} />
      <Card>
        <CardContent className="p-0">
          {txs.length === 0 ? <div className="p-6"><EmptyState title="No transactions">Register an asset, then open a closing room.</EmptyState></div> : (
            <Table>
              <THead><TR><TH>Reference</TH><TH>Asset</TH><TH>Principals</TH><TH>Your role</TH><TH>Status</TH><TH className="text-right">Price</TH><TH>Progress</TH><TH>Target close</TH></TR></THead>
              <TBody>
                {txs.map((t) => {
                  const done = t.totalRequired - t.openRequired;
                  return (
                    <TR key={t.id}>
                      <TD className="font-mono text-xs"><Link href={`/app/transactions/${t.id}`} className="text-navy-900 hover:text-gold-700">{t.reference}</Link></TD>
                      <TD><Link href={`/app/transactions/${t.id}`} className="font-medium text-navy-900 hover:text-gold-700">{t.assetName}</Link><p className="text-xs text-muted-foreground">{getAssetModule(t.assetClass).label}</p></TD>
                      <TD className="max-w-[220px] text-xs text-muted-foreground">{t.counterpartyNames.join(" · ") || "—"}</TD>
                      <TD className="text-xs">{t.myRoles.map(humanize).join(", ") || "Creator"}</TD>
                      <TD><TxStatusBadge status={t.status} /></TD>
                      <TD className="text-right"><Money minor={t.priceMinor} currency={t.currency} /></TD>
                      <TD className="w-36"><Progress value={t.totalRequired ? (done / t.totalRequired) * 100 : 0} /><span className="text-[11px] text-muted-foreground tabular">{done}/{t.totalRequired} conditions</span></TD>
                      <TD className="text-xs">{formatDate(t.targetClosingDate)}</TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
