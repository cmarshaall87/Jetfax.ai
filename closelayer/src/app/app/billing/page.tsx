import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { Money } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { SimBadge, StatusPill } from "@/components/app/status";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { getIntegrations } from "@/integrations/registry";
import { cn, formatDate } from "@/lib/utils";
import { getSubscription } from "@/server/services/billing";
import { getActorContext } from "@/server/services/context";
import { changePlanAction } from "../actions";

export const metadata: Metadata = { title: "Billing" };

export default async function Billing() {
  const ctx = await getActorContext();
  const m = ctx.memberships[0];
  if (!m) return <Alert>No organization.</Alert>;
  const sub = await getSubscription(ctx.user.id, m.orgId);
  const billing = getIntegrations().billing;
  const plans = billing.plans();
  const invoices = sub ? await billing.listInvoices(sub.providerCustomerRef, sub.plan) : [];
  const admin = m.role === "owner" || m.role === "admin";
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Pay at closing" title="Billing" description={<>Software fees for {m.orgName}. Nothing upfront: the closing fee is paid from your commission at settlement, with your consent. <SimBadge /> Stripe is replaced by a mock adapter: no cards are collected and no charges are made.</>} />
      {sub && (
        <Card>
          <CardHeader><CardTitle>Current subscription</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-4">
            <div><p className="text-xs uppercase tracking-wider text-muted-foreground">Plan</p><p className="mt-1 font-serif text-2xl text-navy-900">{plans.find((p) => p.key === sub.plan)?.name ?? sub.plan}</p></div>
            <div><p className="text-xs uppercase tracking-wider text-muted-foreground">Status</p><p className="mt-2"><StatusPill status={sub.status} /></p></div>
            <div><p className="text-xs uppercase tracking-wider text-muted-foreground">Seats</p><p className="mt-1 font-serif text-2xl text-navy-900">{sub.seats}</p></div>
            <div><p className="text-xs uppercase tracking-wider text-muted-foreground">Renews</p><p className="mt-1 text-sm text-navy-900">{sub.amountMinor === 0 ? "No subscription fee" : <><Money minor={sub.amountMinor} currency={sub.currency} /> / {sub.billingInterval}</>} · {formatDate(sub.currentPeriodEnd)}</p></div>
          </CardContent>
        </Card>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {plans.map((p) => (
          <Card key={p.key} className={cn(sub?.plan === p.key && "border-gold-500 ring-1 ring-gold-400")}>
            <CardHeader><p className="eyebrow">{p.audience}</p><CardTitle>{p.name}</CardTitle><CardDescription>{p.key === "enterprise" ? "Volume pricing" : "$0 upfront — pay only when a deal closes"}</CardDescription></CardHeader>
            <CardContent>
              <ul className="space-y-1.5 text-sm">{p.features.map((f) => <li key={f} className="flex gap-2"><span className="mt-2 size-1 rounded-full bg-gold-500" aria-hidden />{f}</li>)}</ul>
              {admin && sub?.plan !== p.key && (
                <ActionForm action={changePlanAction} className="mt-4" compact>
                  <input type="hidden" name="organizationId" value={m.orgId} /><input type="hidden" name="plan" value={p.key} />
                  <SubmitButton size="sm" variant="outline" className="w-full">Switch to {p.name} (simulated)</SubmitButton>
                </ActionForm>
              )}
              {sub?.plan === p.key && <p className="mt-4 text-xs font-medium text-gold-700">Current plan</p>}
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Closing fee by deal size</CardTitle>
          <CardDescription>A fixed software fee — never a percentage of your commission. With your recorded consent, the independent escrow provider pays it from your commission disbursement at settlement; it appears on the closing statement every party approves. If the deal does not close, nothing is payable. Same price points in USD, EUR, GBP and CHF. Proposed test prices — not established market rates. Escrow, FX and insurance are quoted and billed separately by those providers.</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <THead><TR><TH>Purchase price</TH><TH className="text-right">Fee at closing</TH></TR></THead>
            <TBody>{billing.transactionFees().map((f) => <TR key={f.key}><TD>{f.label}</TD><TD className="text-right" data-fee-tier={f.key}><Money minor={f.feeMinor} currency="USD" /></TD></TR>)}</TBody>
          </Table>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Invoices</CardTitle><CardDescription>Simulated invoices from the billing mock.</CardDescription></CardHeader>
        <CardContent className="px-0">
          <Table>
            <THead><TR><TH>Invoice</TH><TH>Period start</TH><TH className="text-right">Amount</TH><TH>Status</TH></TR></THead>
            <TBody>{invoices.map((i) => <TR key={i.id}><TD className="font-mono text-xs">{i.number}</TD><TD className="text-xs">{formatDate(i.periodStart)}</TD><TD className="text-right"><Money minor={i.amountMinor} currency={i.currency} /></TD><TD><StatusPill status={i.status === "paid" ? "confirmed" : "pending"} label={i.status} /></TD></TR>)}</TBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
