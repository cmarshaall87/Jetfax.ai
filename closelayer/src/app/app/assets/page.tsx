import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { humanize } from "@/lib/utils";
import { ASSET_MODULES, getAssetModule } from "@/modules/assets/registry";
import { requireUser } from "@/server/auth/session";
import { listAssets } from "@/server/services/assets";

export const metadata: Metadata = { title: "Assets" };

export default async function Assets() {
  const user = await requireUser();
  const assets = await listAssets(user.id);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Asset registry" title="Assets" description="Assets registered by your organization, plus those in transactions you participate in. All asset data is fictional." actions={<Button asChild><Link href="/app/assets/new">Register asset</Link></Button>} />
      {assets.length === 0 && <EmptyState title="No assets yet">Register a yacht, aircraft, property or other asset.</EmptyState>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {assets.map((a) => (
          <Card key={a.id}>
            <CardHeader>
              <p className="eyebrow">{getAssetModule(a.assetClass).label}</p>
              <CardTitle>{a.name}</CardTitle>
              <CardDescription>{a.ownerOrgName}{a.jurisdiction ? ` · ${a.jurisdiction}` : ""}</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="space-y-1 text-xs">
                {Object.entries(a.identifiers).slice(0, 3).map(([k, v]) => <div key={k} className="flex justify-between gap-2"><dt className="text-muted-foreground">{humanize(k)}</dt><dd className="font-mono text-navy-900">{v}</dd></div>)}
              </dl>
              <div className="mt-3"><Badge variant="outline">{a.txCount} transaction{a.txCount === 1 ? "" : "s"}</Badge></div>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader><CardTitle>Supported asset classes</CardTitle><CardDescription>Each class is a separate module with its own identifiers, validation rules and closing templates. The core transaction engine is asset-agnostic.</CardDescription></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-3">
          {Object.values(ASSET_MODULES).map((m) => (
            <div key={m.key} className="rounded-md border bg-ivory-50 p-3">
              <p className="font-medium text-navy-900">{m.label}</p>
              <p className="text-xs text-muted-foreground">{m.description}</p>
              <p className="mt-2 text-[11px] text-gold-700">{m.templates.map((t) => `${t.label} · ${t.conditions.length} conditions`).join("; ")}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
