import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { SUPPORTED_CURRENCIES } from "@/core/money";
import { ASSET_MODULES } from "@/modules/assets/registry";
import { getActorContext } from "@/server/services/context";
import { quickStartAction } from "../../actions";

export const metadata: Metadata = { title: "Start a closing" };

const ROLES = [
  { value: "seller_broker", label: "Seller's broker / central agent" },
  { value: "buyer_broker", label: "Buyer's broker" },
  { value: "seller", label: "Private seller" },
  { value: "buyer", label: "Buyer" },
];

export default async function StartClosing() {
  const ctx = await getActorContext();
  const actingOrgs = ctx.memberships.filter((m) => m.role !== "viewer");
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader eyebrow="One deal · one link · one closing" title="Start a closing"
        description="Under three minutes. Your CRM, listing and purchase agreement stay where they are — CloseLayer adds the shared closing checklist, verification and escrow coordination." />
      {actingOrgs.length === 0 && <Alert variant="danger">Your membership is read-only; you cannot start a closing.</Alert>}
      <Card>
        <CardHeader>
          <CardTitle>The deal</CardTitle>
          <CardDescription>The buyer and seller each receive a secure link showing only the actions required from them. Asset identifiers and documents can be added afterwards.</CardDescription>
        </CardHeader>
        <CardContent>
          <ActionForm action={quickStartAction} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="idempotencyKey" value={randomUUID()} />
            {actingOrgs.length > 1 ? (
              <div className="space-y-1 sm:col-span-2"><Label htmlFor="qs-org">Acting for</Label>
                <Select id="qs-org" name="organizationId">{actingOrgs.map((m) => <option key={m.orgId} value={m.orgId}>{m.orgName}</option>)}</Select></div>
            ) : <input type="hidden" name="organizationId" value={actingOrgs[0]?.orgId ?? ""} />}
            <div className="space-y-1"><Label htmlFor="qs-class">Asset type</Label>
              <Select id="qs-class" name="assetClass" defaultValue="yacht">{Object.values(ASSET_MODULES).map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</Select></div>
            <div className="space-y-1"><Label htmlFor="qs-role">Your role</Label>
              <Select id="qs-role" name="partyRole" defaultValue="seller_broker">{ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</Select></div>
            <div className="space-y-1 sm:col-span-2"><Label htmlFor="qs-name">Asset</Label>
              <Input id="qs-name" name="assetName" required minLength={2} maxLength={160} placeholder="e.g. 2026 Blackfin 40" /></div>
            <div className="space-y-1"><Label htmlFor="qs-price">Purchase price</Label>
              <Input id="qs-price" name="price" required inputMode="decimal" placeholder="575000" /></div>
            <div className="space-y-1"><Label htmlFor="qs-ccy">Currency</Label>
              <Select id="qs-ccy" name="currency" defaultValue="USD">{SUPPORTED_CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select></div>
            <div className="space-y-1"><Label htmlFor="qs-buyer">Buyer email</Label>
              <Input id="qs-buyer" name="buyerEmail" type="email" autoComplete="off" placeholder="buyer@example.com" /></div>
            <div className="space-y-1"><Label htmlFor="qs-seller">Seller email</Label>
              <Input id="qs-seller" name="sellerEmail" type="email" autoComplete="off" placeholder="seller@example.com" /></div>
            <div className="sm:col-span-2"><SubmitButton size="lg" disabled={actingOrgs.length === 0}>Create closing &amp; invitation links</SubmitButton></div>
          </ActionForm>
        </CardContent>
      </Card>
      <p className="text-center text-xs text-muted-foreground">
        Need a specific template, deposit or closing date? <Link className="underline" href="/app/transactions/new">Use the detailed form</Link>.
        Simulation only — escrow, FX and insurance are provided and charged separately by independent institutions.
      </p>
    </div>
  );
}
