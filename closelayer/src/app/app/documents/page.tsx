import { Download, EyeOff, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { formatDateTime, humanize } from "@/lib/utils";
import { requireUser } from "@/server/auth/session";
import { listAllDocuments } from "@/server/services/documents";

export const metadata: Metadata = { title: "Document vault" };

export default async function Vault() {
  const user = await requireUser();
  const docs = await listAllDocuments(user.id);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Private storage" title="Document vault" description={<span className="inline-flex items-center gap-1.5"><Lock className="size-3.5" /> Documents across your transactions. Access links are authorized per request, logged, and expire after 60 seconds.</span>} />
      <Card><CardContent className="p-0">
        {docs.length === 0 ? <div className="p-6"><EmptyState title="No documents" /></div> : (
          <Table>
            <THead><TR><TH>Document</TH><TH>Transaction</TH><TH>Owner</TH><TH>Review</TH><TH>Updated</TH><TH /></TR></THead>
            <TBody>
              {docs.map((d) => (
                <TR key={d.id}>
                  <TD><p className="font-medium text-navy-900">{d.title}</p><p className="text-xs text-muted-foreground">{humanize(d.category)} · v{d.currentVersion} {d.visibility === "owner_only" && <Badge variant="outline" className="ml-1"><EyeOff className="size-3" />Private</Badge>}</p></TD>
                  <TD><Link href={`/app/transactions/${d.transactionId}/documents`} className="font-mono text-xs text-navy-900 hover:text-gold-700">{d.reference}</Link></TD>
                  <TD className="text-xs">{d.ownerOrgName}</TD>
                  <TD><StatusPill status={d.reviewStatus} /></TD>
                  <TD className="text-xs text-muted-foreground">{formatDateTime(d.updatedAt)}</TD>
                  <TD>{d.latestVersionId && <Button asChild size="sm" variant="ghost"><a href={`/api/documents/version/${d.latestVersionId}`}><Download /> Open</a></Button>}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </CardContent></Card>
    </div>
  );
}
