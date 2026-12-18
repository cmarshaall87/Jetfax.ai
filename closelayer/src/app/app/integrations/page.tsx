import { Ban, CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/misc";
import { listProviders } from "@/integrations/registry";
import { humanize } from "@/lib/utils";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Integrations" };

export default async function Integrations() {
  await requireUser();
  const providers = listProviders();
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Partner architecture" title="Integrations" description="CloseLayer connects a broker's existing CRM, purchase agreement and banking relationships to independent institutions. Every adapter in this prototype is a local mock — no production or sandbox API is contacted." />
      <Alert variant="warning" title="Candidate partners — no confirmed partnerships">
        Named institutions are researched candidates, not confirmed partnerships or operational integrations. Before any agreement, licences, permitted jurisdictions, transaction limits, pricing, insurance terms, API access and contractual liability must be verified. No vendor endpoints are implemented or assumed; any future sandbox adapter must be built from that vendor&apos;s official documentation.
      </Alert>
      <Alert title="Fiat-only by design">
        Bank transfers to independent escrow, institutional FX and independently underwritten protection. No cryptocurrency, stablecoins, digital wallets or proprietary currency. Tamper-evident records use a hash-chained audit log in the database, not a blockchain.
      </Alert>
      <div className="grid gap-4 md:grid-cols-2">
        {providers.map((p) => (
          <Card key={p.key}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2"><p className="eyebrow">{humanize(p.category)}</p>
                <span className="flex gap-1.5">{p.partnerStatus === "candidate" && <Badge variant="outline">Candidate partner</Badge>}<Badge variant="gold">Mock adapter</Badge></span></div>
              <CardTitle>{p.vendor}</CardTitle>
              <CardDescription>{p.description}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
              <div><p className="text-xs uppercase tracking-wider text-muted-foreground">Simulated capabilities</p>
                <ul className="mt-1 space-y-1">{p.capabilities.map((c) => <li key={c} className="flex gap-1.5"><CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-sage-500" />{c}</li>)}</ul></div>
              <div><p className="text-xs uppercase tracking-wider text-muted-foreground">Out of scope by design</p>
                <ul className="mt-1 space-y-1">{p.excluded.map((c) => <li key={c} className="flex gap-1.5"><Ban className="mt-0.5 size-3.5 shrink-0 text-claret-600" />{c}</li>)}</ul></div>
              {p.alternatives && p.alternatives.length > 0 && (
                <div className="sm:col-span-2"><p className="text-xs uppercase tracking-wider text-muted-foreground">Alternative candidates (no adapter)</p>
                  <ul className="mt-1 space-y-1">{p.alternatives.map((a) => <li key={a.vendor}><strong className="text-navy-900">{a.vendor}</strong> <span className="text-muted-foreground">— {a.note}</span></li>)}</ul></div>
              )}
              {p.diligence && p.diligence.length > 0 && (
                <div className="sm:col-span-2"><p className="text-xs uppercase tracking-wider text-muted-foreground">To confirm before any agreement</p>
                  <p className="mt-1 text-muted-foreground">{p.diligence.join(" · ")}</p></div>
              )}
              <p className="font-mono text-[11px] text-muted-foreground sm:col-span-2">adapter: {p.key}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
