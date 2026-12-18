import { BadgeCheck, Gavel, HandCoins, Landmark, Trash2 } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { Money } from "@/components/app/money";
import { SimBadge, StatusPill } from "@/components/app/status";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { canConsentToClosingFee, canEditSettlement, canEditSettlementItem, canRecordApproval, canSubmitAuthorizations, canTransition } from "@/core/authz/policy";
import { APPROVAL_SLOTS } from "@/core/engine/approvals";
import { isLocked } from "@/core/engine/states";
import { feeDeductible, feeFor } from "@/core/pricing";
import type { SettlementLineItem } from "@/core/types";
import { cn, formatDateTime, humanize } from "@/lib/utils";
import { addLineItemAction, approvalAction, authorizeClosingFeeAction, removeLineItemAction, withdrawClosingFeeAction, submitAuthorizationsAction, transitionAction } from "../../../actions";
import { loadRoom } from "../room";

export default async function Settlement({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { room } = await loadRoom(id);
  const { transaction: tx, actor, readiness: r } = room;
  const s = r.settlement;
  const items = room.schedule?.items ?? [];
  const commissions = items.filter((i) => i.category === "commission");
  const open = !isLocked(tx.status) && tx.status !== "draft";
  const editable = canEditSettlement(actor).allowed && open;
  const commissionEditable = canEditSettlementItem(actor, "commission").allowed && open;
  const fee = room.schedule?.fee ?? null;
  const expectedFee = feeDeductible(tx.currency) ? feeFor(tx.priceMinor).feeMinor : null;
  const canConsent = canConsentToClosingFee(actor).allowed && !isLocked(tx.status);

  return (
    <div className="space-y-6">
      <Alert variant="info" title="Separation of duties">
        Closing conditions, legal authorizations / release consents, and the escrow partner&apos;s settlement confirmation are three separate records.
        CloseLayer cannot release funds: it presents the parties&apos; authorizations to the regulated escrow partner, which decides and executes under its own controls (simulated here).
      </Alert>

      {commissions.length > 0 && (
        <Alert title="Broker commissions documented before closing">
          {commissions.length} commission line item{commissions.length === 1 ? "" : "s"} ({commissions.map((c) => c.payeeLabel).join(", ")}) {commissions.length === 1 ? "is" : "are"} part of the agreed settlement schedule that every party approves.
          Brokers are paid by the escrow provider under the contractual settlement terms, rather than relying on the seller to pay after closing.
        </Alert>
      )}

      <Card data-closing-fee-card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><HandCoins className="size-4 text-gold-500" /> CloseLayer fee — paid at closing <SimBadge /></CardTitle>
          <CardDescription>
            Nothing upfront and nothing if the deal does not close. A fixed software fee by deal size (never a percentage of commission), paid by the escrow provider out of the consenting broker&apos;s commission at settlement.
            Buyer cost and seller net proceeds are unchanged. Proposed test price.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {expectedFee === null ? (
            <p className="text-muted-foreground">Deals in {tx.currency} are invoiced to the broker after closing instead of deducted.</p>
          ) : fee && s?.closingFee ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-navy-900" data-fee-status="consented">
                <strong><Money minor={fee.feeMinor} currency={tx.currency} /></strong> from “{s.closingFee.fromDescription}” — consented by {fee.authorizedOrgName || humanize(fee.authorizedRole)} on {formatDateTime(fee.authorizedAt)}.
                Broker receives <Money minor={s.closingFee.brokerNetMinor} currency={tx.currency} />.
              </p>
              {canConsent && (
                <ActionForm action={withdrawClosingFeeAction} compact>
                  <input type="hidden" name="transactionId" value={tx.id} />
                  <SubmitButton size="sm" variant="ghost">Withdraw consent</SubmitButton>
                </ActionForm>
              )}
            </div>
          ) : (
            <p className="text-navy-900" data-fee-status="pending">Fee for this deal: <strong><Money minor={expectedFee} currency={tx.currency} /></strong>. {commissions.length ? "A broker needs to choose which commission it is paid from." : "Add the broker commission first."}</p>
          )}
          {expectedFee !== null && canConsent && commissions.length > 0 && (
            <ActionForm action={authorizeClosingFeeAction} className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <input type="hidden" name="transactionId" value={tx.id} />
              <div className="flex-1 space-y-1">
                <Label htmlFor="fee-item">Pay the fee from my commission</Label>
                <Select id="fee-item" name="itemId" defaultValue={fee?.itemId ?? commissions[0]!.id}>
                  {commissions.map((c) => <option key={c.id} value={c.id}>{c.description} · {c.payeeLabel}</option>)}
                </Select>
              </div>
              <SubmitButton variant={fee ? "outline" : "gold"}>{fee ? "Change commission line" : "Consent: pay from this commission at closing"}</SubmitButton>
            </ActionForm>
          )}
        </CardContent>
      </Card>

      {s && s.issues.length > 0 && <Alert variant="danger" title="Schedule does not balance">{s.issues.join(" ")}</Alert>}

      <div className="grid gap-6 xl:grid-cols-2">
        <Statement title="Buyer closing statement" party="buyer" items={items} currency={tx.currency} editable={editable} txId={tx.id}
          footer={s && <>
            <Row label="Total cost to buyer" value={<Money minor={s.buyer.totalCost} currency={tx.currency} />} />
            <Row label="Less: credits (deposit held)" value={<Money minor={-s.buyer.credits} currency={tx.currency} />} />
            <Row strong label="Balance due at closing" value={<Money minor={s.buyer.dueAtClosing} currency={tx.currency} />} />
          </>} />
        <Statement title="Seller closing statement" party="seller" items={items} currency={tx.currency} editable={editable} txId={tx.id}
          footer={s && <>
            <Row label="Gross proceeds" value={<Money minor={s.seller.grossProceeds} currency={tx.currency} />} />
            <Row label="Less: deductions" value={<Money minor={-s.seller.deductions} currency={tx.currency} />} />
            <Row strong label="Net proceeds to seller" value={<Money minor={s.seller.netProceeds} currency={tx.currency} />} />
          </>} />
      </div>

      {s && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Landmark className="size-4 text-gold-500" /> Disbursement schedule <SimBadge /></CardTitle>
            <CardDescription>Order in which the escrow partner would disburse at closing{room.schedule?.closingLocation ? ` · ${room.schedule.closingLocation}` : ""}{room.schedule?.scheduledClosingAt ? ` · ${formatDateTime(room.schedule.scheduledClosingAt)}` : ""}. Sources {s.sources === s.uses ? "=" : "≠"} uses.</CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            <Table>
              <THead><TR><TH>#</TH><TH>Payee</TH><TH>Purpose</TH><TH className="text-right">Amount</TH></TR></THead>
              <TBody>
                {s.disbursements.map((d, i) => (
                  <TR key={i}><TD className="tabular text-muted-foreground">{i + 1}</TD><TD className="font-medium text-navy-900">{d.payee || "—"}</TD><TD className="text-muted-foreground">{d.description}</TD><TD className="text-right"><Money minor={d.amountMinor} currency={tx.currency} /></TD></TR>
                ))}
                <TR className="bg-ivory-100/60"><TD /><TD className="font-semibold">Total uses</TD><TD /><TD className="text-right font-semibold"><Money minor={s.uses} currency={tx.currency} /></TD></TR>
              </TBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {!editable && commissionEditable && (
        <Card>
          <CardHeader><CardTitle>Document a commission</CardTitle><CardDescription>Paid to you by the escrow provider at closing, on the statement every party approves. Any change invalidates existing approvals.</CardDescription></CardHeader>
          <CardContent>
            <ActionForm action={addLineItemAction} className="grid gap-3 md:grid-cols-6" resetOnSuccess>
              <input type="hidden" name="transactionId" value={tx.id} />
              <input type="hidden" name="party" value="seller" /><input type="hidden" name="direction" value="debit" /><input type="hidden" name="category" value="commission" />
              <div className="space-y-1 md:col-span-2"><Label htmlFor="cm-desc">Description</Label><Input id="cm-desc" name="description" required minLength={2} placeholder="Brokerage commission (10%)" /></div>
              <div className="space-y-1 md:col-span-2"><Label htmlFor="cm-payee">Paid to</Label><Input id="cm-payee" name="payeeLabel" required /></div>
              <div className="space-y-1"><Label htmlFor="cm-amt">Amount ({tx.currency})</Label><Input id="cm-amt" name="amount" inputMode="decimal" required /></div>
              <div className="flex items-end"><SubmitButton className="w-full">Add</SubmitButton></div>
            </ActionForm>
          </CardContent>
        </Card>
      )}

      {editable && (
        <Card>
          <CardHeader><CardTitle>Add a line item</CardTitle><CardDescription>Counsel only. Any change invalidates existing approvals.</CardDescription></CardHeader>
          <CardContent>
            <ActionForm action={addLineItemAction} className="grid gap-3 md:grid-cols-6" resetOnSuccess>
              <input type="hidden" name="transactionId" value={tx.id} />
              <div className="space-y-1"><Label htmlFor="li-party">Party</Label><Select id="li-party" name="party"><option value="buyer">Buyer</option><option value="seller">Seller</option></Select></div>
              <div className="space-y-1"><Label htmlFor="li-dir">Direction</Label><Select id="li-dir" name="direction"><option value="debit">Debit</option><option value="credit">Credit</option></Select></div>
              <div className="space-y-1"><Label htmlFor="li-cat">Category</Label><Select id="li-cat" name="category">{["commission", "legal_fees", "escrow_fee", "registry_fee", "survey_fee", "lien_discharge", "tax", "adjustment"].map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select></div>
              <div className="space-y-1 md:col-span-3"><Label htmlFor="li-desc">Description</Label><Input id="li-desc" name="description" required minLength={2} /></div>
              <div className="space-y-1 md:col-span-3"><Label htmlFor="li-payee">Payee</Label><Input id="li-payee" name="payeeLabel" /></div>
              <div className="space-y-1 md:col-span-2"><Label htmlFor="li-amt">Amount ({tx.currency})</Label><Input id="li-amt" name="amount" inputMode="decimal" placeholder="e.g. 12500.00" required /></div>
              <div className="flex items-end"><SubmitButton className="w-full">Add</SubmitButton></div>
            </ActionForm>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Gavel className="size-4 text-gold-500" /> Legal authorizations &amp; release consents</CardTitle>
          <CardDescription>
            Bound to the current terms (version {tx.approvalEpoch}). Any change to conditions, the settlement schedule or legal documents creates a new version and makes earlier approvals stale.
            {tx.status !== "ready_to_close" && tx.status !== "authorized" && " Approvals open once the transaction is ready to close."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-3 md:grid-cols-2">
            {r.approvals.map((slot) => {
              const def = APPROVAL_SLOTS.find((x) => x.key === slot.key)!;
              const mine = canRecordApproval(actor, def.kind, def.partyRole).allowed;
              return (
                <li key={slot.key} className={cn("rounded-md border p-4", slot.state === "current" ? "border-sage-500/30 bg-sage-100/40" : slot.state === "stale" ? "border-claret-600/20 bg-claret-100/40" : "bg-ivory-50")} data-slot={slot.key}>
                  <div className="flex items-center justify-between gap-2"><p className="text-sm font-medium text-navy-900">{slot.label}</p><StatusPill status={slot.state} /></div>
                  {slot.current && <p className="mt-1 text-xs text-muted-foreground">{slot.current.decidedByName} · {slot.current.organizationName} · {formatDateTime(slot.current.createdAt)}{slot.current.statement && <> · “{slot.current.statement}”</>}</p>}
                  {slot.state === "stale" && slot.lastAny && <p className="mt-1 text-xs text-claret-600">Last given for terms v{slot.lastAny.approvalEpoch} — terms have since changed.</p>}
                  {mine && tx.status === "ready_to_close" && slot.state !== "current" && (
                    <ActionForm action={approvalAction} className="mt-3 space-y-2" compact>
                      <input type="hidden" name="transactionId" value={tx.id} />
                      <input type="hidden" name="kind" value={def.kind} />
                      <input type="hidden" name="partyRole" value={def.partyRole} />
                      <input type="hidden" name="decision" value="approve" />
                      <input type="hidden" name="reviewedEpoch" value={tx.approvalEpoch} />
                      <Textarea name="statement" maxLength={1000} placeholder="Optional statement (recorded)" className="min-h-[56px] text-xs" aria-label="Approval statement" />
                      <SubmitButton size="sm"><BadgeCheck /> {def.kind === "legal_authorization" ? "Give legal authorization" : "Give release consent"}</SubmitButton>
                    </ActionForm>
                  )}
                  {mine && ["ready_to_close", "authorized"].includes(tx.status) && slot.state === "current" && (
                    <ActionForm action={approvalAction} className="mt-2" compact>
                      <input type="hidden" name="transactionId" value={tx.id} />
                      <input type="hidden" name="kind" value={def.kind} />
                      <input type="hidden" name="partyRole" value={def.partyRole} />
                      <input type="hidden" name="decision" value="revoke" />
                      <input type="hidden" name="reviewedEpoch" value={tx.approvalEpoch} />
                      <SubmitButton size="sm" variant="ghost">Revoke</SubmitButton>
                    </ActionForm>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="mt-6 space-y-3">
            {tx.status === "ready_to_close" && canTransition(actor, tx.status, "authorized").allowed && (
              <ActionForm action={transitionAction} className="flex flex-col gap-2 rounded-md border border-gold-400/50 bg-gold-300/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                <input type="hidden" name="transactionId" value={tx.id} />
                <input type="hidden" name="to" value="authorized" />
                <input type="hidden" name="expectedVersion" value={tx.version} />
                <div><p className="text-sm font-medium text-navy-900">Authorize closing</p>
                  <p className="text-xs text-muted-foreground">{r.gates.authorize.ok ? "All conditions resolved and all four approvals current." : r.gates.authorize.reasons.join(" ")}</p></div>
                <SubmitButton variant="gold">Authorize closing</SubmitButton>
              </ActionForm>
            )}
            {tx.status === "authorized" && canSubmitAuthorizations(actor).allowed && (
              <ActionForm action={submitAuthorizationsAction} className="flex flex-col gap-2 rounded-md border border-gold-400/50 bg-gold-300/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                <input type="hidden" name="transactionId" value={tx.id} />
                <div><p className="text-sm font-medium text-navy-900">Present authorizations to escrow partner <SimBadge /></p>
                  <p className="text-xs text-muted-foreground">{r.gates.partnerConfirmation.ok ? "Sends the authorization evidence and schedule fingerprint; the partner confirms settlement independently." : r.gates.partnerConfirmation.reasons.join(" ")}</p></div>
                <SubmitButton variant="gold">Request partner settlement confirmation</SubmitButton>
              </ActionForm>
            )}
            {tx.status === "settlement_confirmed" && canTransition(actor, tx.status, "closed").allowed && (
              <ActionForm action={transitionAction} className="flex flex-col gap-2 rounded-md border border-sage-500/40 bg-sage-100/40 p-4 sm:flex-row sm:items-center sm:justify-between">
                <input type="hidden" name="transactionId" value={tx.id} />
                <input type="hidden" name="to" value="closed" />
                <input type="hidden" name="expectedVersion" value={tx.version} />
                <div><p className="text-sm font-medium text-navy-900">Record transaction as closed</p><p className="text-xs text-muted-foreground">The escrow partner has confirmed settlement (simulated).</p></div>
                <SubmitButton>Record closing</SubmitButton>
              </ActionForm>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return <div className={cn("flex justify-between py-1.5 text-sm", strong && "border-t pt-2.5 font-semibold text-navy-900")}><span>{label}</span><span className="tabular">{value}</span></div>;
}

function Statement({ title, party, items, currency, footer, editable, txId }: {
  title: string; party: "buyer" | "seller"; items: SettlementLineItem[]; currency: string; footer: React.ReactNode; editable: boolean; txId: string;
}) {
  const rows = items.filter((i) => i.party === party);
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2">{title} <SimBadge /></CardTitle></CardHeader>
      <CardContent className="px-0">
        <Table>
          <THead><TR><TH>Item</TH><TH className="text-right">Debit</TH><TH className="text-right">Credit</TH>{editable && <TH className="w-10"><span className="sr-only">Remove</span></TH>}</TR></THead>
          <TBody>
            {rows.map((i) => (
              <TR key={i.id}>
                <TD><p className="text-navy-900">{i.description}</p><p className="text-xs text-muted-foreground">{humanize(i.category)}{i.payeeLabel ? ` · ${i.payeeLabel}` : ""}</p></TD>
                <TD className="text-right">{i.direction === "debit" ? <Money minor={i.amountMinor} currency={currency} /> : ""}</TD>
                <TD className="text-right">{i.direction === "credit" ? <Money minor={i.amountMinor} currency={currency} /> : ""}</TD>
                {editable && <TD>{!["purchase_price", "deposit_credit"].includes(i.category) && (
                  <ActionForm action={removeLineItemAction} compact>
                    <input type="hidden" name="transactionId" value={txId} /><input type="hidden" name="itemId" value={i.id} />
                    <SubmitButton size="icon" variant="ghost" aria-label={`Remove ${i.description}`}><Trash2 /></SubmitButton>
                  </ActionForm>)}</TD>}
              </TR>
            ))}
          </TBody>
        </Table>
        <div className="px-6 pt-3">{footer}</div>
      </CardContent>
    </Card>
  );
}
