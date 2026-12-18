import { ArrowRightLeft, Calculator, Fingerprint, Landmark, ShieldHalf } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { FxExposureCalculator } from "@/components/app/fx-exposure-calculator";
import { Money } from "@/components/app/money";
import { SimBadge, StatusPill } from "@/components/app/status";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Alert, EmptyState } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { canAcceptFx, canRequestFx, canRequestPartnerStatus } from "@/core/authz/policy";
import { exponentOf, SUPPORTED_CURRENCIES } from "@/core/money";
import { getIntegrations } from "@/integrations/registry";
import { formatDate, formatDateTime, humanize } from "@/lib/utils";
import { acceptFxAction, requestFundingAction, requestFxAction } from "../../../actions";
import { loadRoom } from "../room";

export default async function Funding({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { room } = await loadRoom(id);
  const { transaction: tx, actor, readiness: r } = room;
  const active = ["active", "ready_to_close", "authorized"].includes(tx.status);
  const canPoll = canRequestPartnerStatus(actor).allowed && active;
  const dueAtClosing = r.settlement?.buyer.dueAtClosing ?? tx.priceMinor - tx.depositMinor;
  const protection = getIntegrations().protection;
  const protectionQuote = await protection.getIndicativeOptions({ transactionRef: tx.reference, assetClass: tx.assetClass, amountMinor: tx.priceMinor, currency: tx.currency });

  return (
    <div className="space-y-6">
      <Alert variant="warning" title="Simulation only">
        Partner results below are produced by mock adapters for candidate partners (Sumsub, PayKeeper, Ebury, Marsh). No identity data is processed, no funds exist, no FX trade is executed and no insurance is bound.
        In production, independent contracted institutions hold client money, execute FX and authorize disbursements; CloseLayer coordinates and records their confirmations and never instructs or moves funds.
      </Alert>

      <Card>
        <CardHeader className="flex-row items-center gap-2 space-y-0"><Fingerprint className="size-4 text-gold-500" /><CardTitle>Buyer & seller verification</CardTitle></CardHeader>
        <CardContent className="px-0">
          <Table>
            <THead><TR><TH>Check</TH><TH>Subject</TH><TH>Provider</TH><TH>Result</TH><TH>Valid until</TH></TR></THead>
            <TBody>
              {room.verifications.map((v) => (
                <TR key={v.id}>
                  <TD><p className="font-medium text-navy-900">{humanize(v.kind)}</p><p className="max-w-md text-xs text-muted-foreground">{v.summary}</p></TD>
                  <TD>{v.subjectOrgName}</TD>
                  <TD className="text-xs">{v.provider}<br /><span className="font-mono text-muted-foreground">{v.providerReference}</span></TD>
                  <TD><StatusPill status={v.status} />{v.amountMinor !== null && v.currency && <p className="mt-1 text-xs text-muted-foreground">≥ <Money minor={v.amountMinor} currency={v.currency} /></p>}</TD>
                  <TD className="text-xs">{formatDate(v.expiresAt)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
          {room.verifications.length === 0 && <div className="px-6"><EmptyState title="No verifications yet">Request them from the Milestones tab.</EmptyState></div>}
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Landmark className="size-4 text-gold-500" /> Escrow funding status <SimBadge /></CardTitle>
            <CardDescription>Confirmations are partner records, separate from closing conditions and approvals. Duplicate partner events are ignored.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <FundingTile label="Deposit" amount={<Money minor={tx.depositMinor} currency={tx.currency} />} confirmed={r.funding.depositConfirmed} />
              <FundingTile label="Balance due at closing" amount={<Money minor={dueAtClosing} currency={tx.currency} />} confirmed={r.funding.balanceConfirmed} />
            </div>
            {canPoll && (
              <div className="flex flex-wrap gap-2">
                {(["deposit", "balance"] as const).map((k) => (
                  <ActionForm key={k} action={requestFundingAction} compact>
                    <input type="hidden" name="transactionId" value={tx.id} />
                    <input type="hidden" name="kind" value={k} />
                    <SubmitButton size="sm" variant="outline" disabled={k === "deposit" ? r.funding.depositConfirmed : r.funding.balanceConfirmed}>
                      Request {k} status from escrow partner
                    </SubmitButton>
                  </ActionForm>
                ))}
              </div>
            )}
            <ul className="divide-y rounded-md border text-sm">
              {room.funding.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span><strong className="text-navy-900">{humanize(f.kind)}</strong> <span className="text-xs text-muted-foreground">· {f.provider} · {f.providerReference} · {formatDateTime(f.confirmedAt ?? f.createdAt)}</span></span>
                  <span className="flex items-center gap-2"><Money minor={f.amountMinor} currency={f.currency} /><StatusPill status={f.status} /></span>
                </li>
              ))}
              {room.funding.length === 0 && <li className="px-3 py-2 text-muted-foreground">No partner records yet.</li>}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ArrowRightLeft className="size-4 text-gold-500" /> Institutional FX <SimBadge /></CardTitle>
            <CardDescription>Indicative quotes for the balance due ({tx.currency}). Quotes expire after 15 minutes; accepting a quote records intent only.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {canRequestFx(actor).allowed && active && (
              <ActionForm action={requestFxAction} className="flex items-end gap-2" compact>
                <input type="hidden" name="transactionId" value={tx.id} />
                <div className="flex-1"><label htmlFor="sellCurrency" className="text-xs text-muted-foreground">Funding currency</label>
                  <Select id="sellCurrency" name="sellCurrency" defaultValue={tx.currency === "USD" ? "EUR" : "USD"}>
                    {SUPPORTED_CURRENCIES.filter((c) => c !== tx.currency).map((c) => <option key={c} value={c}>{c}</option>)}
                  </Select></div>
                <SubmitButton size="default" variant="outline">Request quote</SubmitButton>
              </ActionForm>
            )}
            <ul className="space-y-2">
              {room.fxQuotes.map((q) => (
                <li key={q.id} className="rounded-md border bg-ivory-50 p-3 text-sm" data-fx-status={q.status}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-navy-900">{q.sellCurrency} → {q.buyCurrency}</span>
                    <StatusPill status={q.status} />
                  </div>
                  <p className="mt-1 tabular">1 {q.buyCurrency} = {Number(q.rate).toFixed(6)} {q.sellCurrency} <span className="text-xs text-muted-foreground">(incl. {q.marginBps} bps)</span></p>
                  <p className="tabular text-muted-foreground">Sell <Money minor={q.sellAmountMinor} currency={q.sellCurrency} /> · Buy <Money minor={q.buyAmountMinor} currency={q.buyCurrency} /></p>
                  <p className="text-xs text-muted-foreground">{q.provider} · {q.providerReference} · valid until {formatDateTime(q.validUntil)}</p>
                  {q.status === "indicative" && canAcceptFx(actor).allowed && (
                    <ActionForm action={acceptFxAction} compact className="mt-2">
                      <input type="hidden" name="transactionId" value={tx.id} />
                      <input type="hidden" name="quoteId" value={q.id} />
                      <SubmitButton size="sm">Accept quote (simulated)</SubmitButton>
                    </ActionForm>
                  )}
                </li>
              ))}
              {room.fxQuotes.length === 0 && <li className="text-sm text-muted-foreground">No quotes requested.</li>}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Calculator className="size-4 text-gold-500" /> Currency exposure on the balance</CardTitle>
          <CardDescription>What the balance would cost an unhedged buyer if the exchange rate moves before closing. Adjust the rates to test scenarios.</CardDescription>
        </CardHeader>
        <CardContent>
          <FxExposureCalculator defaults={{
            price: minorToPlain(tx.priceMinor, tx.currency), priceCurrency: tx.currency, fundingCurrency: tx.currency === "USD" ? "EUR" : "USD",
            depositPct: tx.priceMinor > 0 ? ((tx.depositMinor * 100) / tx.priceMinor).toFixed(2).replace(/\.?0+$/, "") : "0",
            initialRate: tx.currency === "USD" ? "0.92" : "1.10", closingRate: tx.currency === "USD" ? "0.96" : "1.15",
          }} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ShieldHalf className="size-4 text-gold-500" /> Transaction protection options <SimBadge /></CardTitle>
          <CardDescription>Access to independently underwritten protection through {protection.vendor} (candidate broker, mock adapter). CloseLayer does not underwrite, sell or bind insurance.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert variant="warning" title="Not insured unless confirmed in writing">{protectionQuote.disclaimer}</Alert>
          <ul className="grid gap-3 md:grid-cols-3">
            {protectionQuote.options.map((o) => (
              <li key={o.key} className="rounded-md border bg-ivory-50 p-3 text-sm" data-protection={o.key}>
                <div className="flex items-start justify-between gap-2"><p className="font-medium text-navy-900">{o.label}</p><StatusPill status="pending" label="Indicative · not bound" /></div>
                <p className="mt-1 text-muted-foreground">{o.covers}</p>
                <p className="mt-2 text-xs"><span className="text-muted-foreground">Would protect: </span><strong className="text-navy-800">{humanize(o.insured)}</strong></p>
                {o.indicativeLimitMinor !== null && <p className="text-xs text-muted-foreground">Indicative limit sought: <Money minor={o.indicativeLimitMinor} currency={o.currency} /></p>}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">If the parties elect cover, file the insurer&apos;s written confirmation against the optional condition &ldquo;Transaction protection confirmed in writing&rdquo;: {protectionQuote.options[0]?.requiresWrittenConfirmation.join(", ").toLowerCase()}.</p>
        </CardContent>
      </Card>
    </div>
  );
}

function minorToPlain(minor: number, currency: string): string {
  const exp = exponentOf(currency);
  if (exp === 0) return String(minor);
  const s = String(minor).padStart(exp + 1, "0");
  return `${s.slice(0, -exp)}.${s.slice(-exp)}`;
}

function FundingTile({ label, amount, confirmed }: { label: string; amount: React.ReactNode; confirmed: boolean }) {
  return (
    <div className={`rounded-md border p-3 ${confirmed ? "border-sage-500/30 bg-sage-100/50" : "bg-ivory-50"}`}>
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 font-serif text-xl text-navy-900">{amount}</p>
      <p className="mt-1"><StatusPill status={confirmed ? "confirmed" : "pending"} label={confirmed ? "Partner confirmed" : "Awaiting partner"} /></p>
    </div>
  );
}
