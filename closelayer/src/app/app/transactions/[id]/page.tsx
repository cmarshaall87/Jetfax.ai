import { AlertTriangle, CheckCircle2, Users } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { ClosingTracker } from "@/components/app/closing-tracker";
import { Money } from "@/components/app/money";
import { PrincipalView } from "@/components/app/principal-view";
import { StatusPill } from "@/components/app/status";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Alert, Progress } from "@/components/ui/misc";
import { canManageParticipants, canTransition } from "@/core/authz/policy";
import { STATUS_LABEL, TRANSITIONS } from "@/core/engine/states";
import { closingTracker, nextStepsFor } from "@/core/engine/tracker";
import type { TxStatus } from "@/core/types";
import { formatDate, humanize } from "@/lib/utils";
import { getAssetModule } from "@/modules/assets/registry";
import { addParticipantAction, createInvitationAction, revokeInvitationAction, transitionAction } from "../../actions";
import { loadRoom } from "./room";

export default async function Overview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { room } = await loadRoom(id);
  const { transaction: tx, readiness: r, actor } = room;
  const assetModule = getAssetModule(tx.assetClass);
  const gateFor: Partial<Record<TxStatus, { ok: boolean; reasons: string[] }>> = { ready_to_close: r.gates.markReady, authorized: r.gates.authorize };
  const transitions = TRANSITIONS[tx.status].filter((to) => to !== "settlement_confirmed" && canTransition(actor, tx.status, to).allowed);
  const myRoles = actor.viewRoles.map(humanize).join(", ") || (actor.isCreatorOrgMember ? "Creating organization" : "—");
  const readOnly = actor.actingRoles.length === 0 && !actor.isCreatorOrgActor;

  const steps = closingTracker(room);
  // Buyers and sellers (principals only) get the simple view; brokers, counsel and escrow get the full workspace.
  const principalOnly = actor.viewRoles.length > 0 && actor.viewRoles.every((r) => r === "buyer" || r === "seller");
  if (principalOnly) {
    const broker = room.participants.find((p) => p.partyRole === "seller_broker" || p.partyRole === "buyer_broker");
    return (
      <PrincipalView txId={tx.id} roleLabel={actor.viewRoles.map((r) => (r === "buyer" ? "buyer" : "seller")).join(" & ")} steps={steps}
        next={readOnly ? [] : nextStepsFor(actor.actingRoles, room)} priceMinor={tx.priceMinor} depositMinor={tx.depositMinor}
        dueMinor={r.settlement?.buyer.dueAtClosing ?? tx.priceMinor - tx.depositMinor} currency={tx.currency} brokerName={broker?.organizationName ?? null} />
    );
  }
  const canInvite = canManageParticipants(actor).allowed && !["closed", "cancelled", "settlement_confirmed"].includes(tx.status);
  const pendingInvites = room.invitations.filter((i) => i.status === "pending");

  return (
    <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Closing progress</CardTitle>
            <CardDescription>Where this closing stands, in plain terms. Financial steps only complete when the responsible independent provider confirms them.</CardDescription>
          </CardHeader>
          <CardContent><ClosingTracker steps={steps} /></CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Closing readiness</CardTitle>
            <CardDescription>Evaluated live from conditions, approvals and partner confirmations. You participate as: <strong className="text-navy-900">{myRoles}</strong>{readOnly && " (read-only)"}.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <div className="flex justify-between text-xs text-muted-foreground"><span>Required conditions resolved</span><span className="tabular">{r.progress.pct}%</span></div>
              <Progress value={r.progress.pct} className="mt-2 h-2" />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Gate label="Conditions" ok={r.outstanding.length === 0} detail={r.outstanding.length ? `${r.outstanding.length} outstanding` : "All resolved"} />
              <Gate label="Approvals (current terms)" ok={r.approvalsComplete} detail={`${r.approvals.filter((a) => a.state === "current").length}/4 current${r.staleApprovals ? ` · ${r.staleApprovals} stale` : ""}`} />
              <Gate label="Partner confirmations" ok={r.funding.depositConfirmed && r.funding.balanceConfirmed} detail={`Deposit ${r.funding.depositConfirmed ? "✓" : "—"} · Balance ${r.funding.balanceConfirmed ? "✓" : "—"}`} />
            </div>
            {r.nextSteps.length > 0 && (
              <div>
                <p className="eyebrow">Next steps</p>
                <ul className="mt-2 space-y-1.5 text-sm">
                  {r.nextSteps.map((s, i) => <li key={i} className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-gold-500" aria-hidden />{s}</li>)}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Transaction controls</CardTitle><CardDescription>State changes are checked against your party role here and again in the database. The platform never moves funds.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            {transitions.length === 0 && <p className="text-sm text-muted-foreground">No state changes are available to your role in the current state.</p>}
            {transitions.map((to) => {
              const gate = gateFor[to];
              return (
                <ActionForm key={to} action={transitionAction} className="flex flex-col gap-2 rounded-md border bg-ivory-50 p-3 sm:flex-row sm:items-center sm:justify-between" compact>
                  <input type="hidden" name="transactionId" value={tx.id} />
                  <input type="hidden" name="to" value={to} />
                  <input type="hidden" name="expectedVersion" value={tx.version} />
                  <div>
                    <p className="text-sm font-medium text-navy-900">Move to “{STATUS_LABEL[to]}”</p>
                    {gate && !gate.ok && <p className="text-xs text-claret-600">{gate.reasons.join(" ")}</p>}
                  </div>
                  <SubmitButton size="sm" variant={to === "cancelled" ? "destructive" : to === "on_hold" ? "outline" : "default"}>
                    {to === "cancelled" ? "Cancel transaction" : `Move to ${STATUS_LABEL[to].toLowerCase()}`}
                  </SubmitButton>
                </ActionForm>
              );
            })}
            {tx.status === "authorized" && <Alert variant="info">Settlement can only be confirmed by the escrow partner. Present authorizations from the <strong>Settlement &amp; approvals</strong> tab.</Alert>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center gap-2 space-y-0"><Users className="size-4 text-gold-500" /><CardTitle>Parties</CardTitle></CardHeader>
          <CardContent>
            <ul className="grid gap-3 sm:grid-cols-2">
              {room.participants.map((p) => (
                <li key={p.id} className="rounded-md border bg-ivory-50 p-3">
                  <p className="eyebrow">{humanize(p.partyRole)}</p>
                  <p className="mt-1 text-sm font-medium text-navy-900">{p.organizationName}</p>
                  <p className="text-xs text-muted-foreground">{p.jurisdiction}{p.leadUserName ? ` · Lead: ${p.leadUserName}` : ""}</p>
                </li>
              ))}
            </ul>
            {room.invitations.length > 0 && (
              <ul className="mt-4 divide-y rounded-md border" aria-label="Invitations">
                {room.invitations.slice(0, 8).map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm" data-invitation={i.status}>
                    <span><span className="font-medium text-navy-900">{humanize(i.partyRole)}</span> <span className="text-muted-foreground">· {i.email}</span></span>
                    <span className="flex items-center gap-2">
                      <StatusPill status={i.status === "pending" ? "pending" : i.status === "accepted" ? "confirmed" : "cancelled"} label={i.status === "pending" ? `Invited · expires ${formatDate(i.expiresAt)}` : humanize(i.status)} />
                      {canInvite && i.status === "pending" && (
                        <ActionForm action={revokeInvitationAction} compact>
                          <input type="hidden" name="transactionId" value={tx.id} /><input type="hidden" name="invitationId" value={i.id} />
                          <SubmitButton size="sm" variant="ghost">Revoke</SubmitButton>
                        </ActionForm>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {canInvite && (
              <div className="mt-4 space-y-3">
                <ActionForm action={createInvitationAction} className="grid gap-3 rounded-md border p-3 sm:grid-cols-[1fr_190px_auto] sm:items-end" resetOnSuccess>
                  <input type="hidden" name="transactionId" value={tx.id} />
                  <div className="space-y-1"><Label htmlFor="inviteEmail">Invite by email</Label><Input id="inviteEmail" name="email" type="email" placeholder="name@firm.com" required autoComplete="off" /></div>
                  <div className="space-y-1"><Label htmlFor="inviteRole">As</Label>
                    <Select id="inviteRole" name="partyRole" defaultValue={pendingInvites.length === 0 && !room.participants.some((p) => p.partyRole === "buyer") ? "buyer" : "buyer_counsel"}>
                      {["buyer", "seller", "buyer_broker", "seller_broker", "buyer_counsel", "seller_counsel", "escrow_agent"].map((r) => <option key={r} value={r}>{humanize(r)}</option>)}
                    </Select></div>
                  <SubmitButton size="default">Create link</SubmitButton>
                </ActionForm>
                <details className="rounded-md border p-3">
                  <summary className="cursor-pointer text-sm text-muted-foreground">Add an organization that already uses CloseLayer (workspace ID)</summary>
                  <ActionForm action={addParticipantAction} className="mt-3 grid gap-3 sm:grid-cols-[1fr_200px_auto] sm:items-end" resetOnSuccess>
                    <input type="hidden" name="transactionId" value={tx.id} />
                    <div className="space-y-1"><Label htmlFor="orgSlug">Workspace ID (exact)</Label><Input id="orgSlug" name="orgSlug" placeholder="e.g. harbourline-escrow" required /></div>
                    <div className="space-y-1"><Label htmlFor="partyRole">Party role</Label>
                      <Select id="partyRole" name="partyRole">{["buyer", "seller", "buyer_broker", "seller_broker", "buyer_counsel", "seller_counsel", "escrow_agent", "observer"].map((r) => <option key={r} value={r}>{humanize(r)}</option>)}</Select></div>
                    <SubmitButton size="default">Add</SubmitButton>
                  </ActionForm>
                </details>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle>{room.asset.name}</CardTitle><CardDescription>{assetModule.label} · registered by {room.asset.ownerOrgName} · fictional</CardDescription></CardHeader>
          <CardContent>
            <dl className="divide-y text-sm">
              {[...Object.entries(room.asset.identifiers), ...Object.entries(room.asset.attributes)].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-muted-foreground">{[...assetModule.identifierFields, ...assetModule.attributeFields].find((f) => f.name === k)?.label ?? humanize(k)}</dt><dd className="text-right text-navy-900">{String(v)}</dd></div>
              ))}
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Verification status</CardTitle><CardDescription>Results reported by partner adapters (simulated).</CardDescription></CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {room.verifications.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0"><p className="truncate text-navy-900">{humanize(v.kind)} · {v.subjectOrgName}</p><p className="text-xs text-muted-foreground">{v.provider} · expires {formatDate(v.expiresAt)}</p></div>
                  <StatusPill status={v.status} />
                </li>
              ))}
              {room.verifications.length === 0 && <li className="py-2 text-muted-foreground">No verifications requested yet.</li>}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Escrow funding</CardTitle><CardDescription>Partner confirmations only — CloseLayer holds no funds.</CardDescription></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {room.funding.map((f) => (
              <div key={f.id} className="flex items-center justify-between gap-3">
                <span className="text-navy-900">{humanize(f.kind)} <span className="text-xs text-muted-foreground">· {f.providerReference}</span></span>
                <span className="flex items-center gap-2"><Money minor={f.amountMinor} currency={f.currency} /><StatusPill status={f.status} /></span>
              </div>
            ))}
            {room.funding.length === 0 && <p className="text-muted-foreground">No partner funding confirmations yet.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Gate({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  return (
    <div className={`rounded-md border p-3 ${ok ? "border-sage-500/30 bg-sage-100/50" : "bg-ivory-50"}`}>
      <div className="flex items-center gap-2">
        {ok ? <CheckCircle2 className="size-4 text-sage-500" /> : <AlertTriangle className="size-4 text-gold-600" />}
        <p className="text-xs font-medium uppercase tracking-wider text-navy-900">{label}</p>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
    </div>
  );
}
