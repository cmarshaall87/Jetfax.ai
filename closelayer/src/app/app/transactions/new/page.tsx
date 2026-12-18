import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { SUPPORTED_CURRENCIES } from "@/core/money";
import { humanize } from "@/lib/utils";
import { ASSET_MODULES } from "@/modules/assets/registry";
import { listAssets } from "@/server/services/assets";
import { getActorContext } from "@/server/services/context";
import { createTransactionAction } from "../../actions";

export const metadata: Metadata = { title: "New transaction" };

export default async function NewTransaction() {
  const ctx = await getActorContext();
  const assets = await listAssets(ctx.user.id);
  const actingOrgs = ctx.memberships.filter((m) => m.role !== "viewer");
  const templates = Object.values(ASSET_MODULES).flatMap((m) => m.templates.map((t) => ({ ...t, assetClass: m.key, moduleLabel: m.label })));
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Transaction engine" title="Open a closing room" description="Choose an asset and an asset-specific template. The template generates the closing conditions and verification rules for that asset class." />
      {assets.length === 0 && <Alert variant="warning">Register an asset first. <Link className="underline" href="/app/assets/new">Register asset</Link></Alert>}
      {actingOrgs.length === 0 && <Alert variant="danger">Your membership is read-only; you cannot create transactions.</Alert>}
      <Card>
        <CardHeader><CardTitle>Transaction details</CardTitle><CardDescription>Amounts are entered in major units and stored exactly as integer minor units. Everything is simulated.</CardDescription></CardHeader>
        <CardContent>
          <ActionForm action={createTransactionAction} className="grid gap-4 md:grid-cols-2">
            <input type="hidden" name="idempotencyKey" value={randomUUID()} />
            <div className="space-y-1"><Label htmlFor="organizationId">Acting organization</Label>
              <Select id="organizationId" name="organizationId" required>{actingOrgs.map((m) => <option key={m.orgId} value={m.orgId}>{m.orgName}</option>)}</Select></div>
            <div className="space-y-1"><Label htmlFor="partyRole">Your organization&apos;s role</Label>
              <Select id="partyRole" name="partyRole" required>{["buyer", "seller", "buyer_broker", "seller_broker", "buyer_counsel", "seller_counsel", "escrow_agent"].map((r) => <option key={r} value={r}>{humanize(r)}</option>)}</Select></div>
            <div className="space-y-1"><Label htmlFor="assetId">Asset</Label>
              <Select id="assetId" name="assetId" required>{assets.map((a) => <option key={a.id} value={a.id}>{a.name} — {ASSET_MODULES[a.assetClass as keyof typeof ASSET_MODULES]?.label}</option>)}</Select></div>
            <div className="space-y-1"><Label htmlFor="templateKey">Template</Label>
              <Select id="templateKey" name="templateKey" required>{templates.map((t) => <option key={t.key} value={t.key}>{t.moduleLabel}: {t.label}</option>)}</Select></div>
            <div className="space-y-1 md:col-span-2"><Label htmlFor="title">Title</Label><Input id="title" name="title" required minLength={3} maxLength={200} placeholder="e.g. Acquisition of M/Y …" /></div>
            <div className="space-y-1"><Label htmlFor="currency">Currency</Label><Select id="currency" name="currency" defaultValue="EUR">{SUPPORTED_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</Select></div>
            <div className="space-y-1"><Label htmlFor="targetClosingDate">Target closing date</Label><Input id="targetClosingDate" name="targetClosingDate" type="date" /></div>
            <div className="space-y-1"><Label htmlFor="price">Agreed price</Label><Input id="price" name="price" inputMode="decimal" required placeholder="25000000.00" /></div>
            <div className="space-y-1"><Label htmlFor="deposit">Deposit (blank = template default)</Label><Input id="deposit" name="deposit" inputMode="decimal" placeholder="2500000.00" /></div>
            <div className="md:col-span-2"><SubmitButton size="lg" disabled={assets.length === 0 || actingOrgs.length === 0}>Create closing room</SubmitButton></div>
          </ActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
