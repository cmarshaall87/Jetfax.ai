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
      <PageHeader eyebrow="Partner architecture" title="Integrations" description="Replaceable provider interfaces. Every adapter in this prototype is a local mock — no production or sandbox API is contacted." />
      <Alert variant="warning" title="No live connections">
        Vendor names identify the intended integration category only. No vendor endpoints are implemented or assumed; any future sandbox adapter must be built from that vendor&apos;s official documentation and contractual terms.
      </Alert>
      <div className="grid gap-4 md:grid-cols-2">
        {providers.map((p) => (
          <Card key={p.key}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2"><p className="eyebrow">{humanize(p.category)}</p><Badge variant="gold">Mock adapter</Badge></div>
              <CardTitle>{p.vendor}</CardTitle>
              <CardDescription>{p.description}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
              <div><p className="text-xs uppercase tracking-wider text-muted-foreground">Simulated capabilities</p>
                <ul className="mt-1 space-y-1">{p.capabilities.map((c) => <li key={c} className="flex gap-1.5"><CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-sage-500" />{c}</li>)}</ul></div>
              <div><p className="text-xs uppercase tracking-wider text-muted-foreground">Out of scope by design</p>
                <ul className="mt-1 space-y-1">{p.excluded.map((c) => <li key={c} className="flex gap-1.5"><Ban className="mt-0.5 size-3.5 shrink-0 text-claret-600" />{c}</li>)}</ul></div>
              <p className="font-mono text-[11px] text-muted-foreground sm:col-span-2">adapter: {p.key}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
