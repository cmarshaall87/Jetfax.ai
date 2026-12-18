import { CheckCircle2, Circle, CircleSlash, FileCheck2, Landmark, ShieldCheck, XCircle } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { StatusPill } from "@/components/app/status";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { canAddCondition, canRequestVerification, canResolveCondition } from "@/core/authz/policy";
import { isLocked } from "@/core/engine/states";
import type { ClosingCondition } from "@/core/types";
import { cn, formatDateTime, humanize } from "@/lib/utils";
import { addConditionAction, requestVerificationAction, resolveConditionAction } from "../../../actions";
import { loadRoom } from "../room";

const ICON = { open: Circle, satisfied: CheckCircle2, waived: CircleSlash, failed: XCircle };

export default async function Conditions({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { room } = await loadRoom(id);
  const { transaction: tx, actor, readiness } = room;
  const locked = isLocked(tx.status) || tx.status === "draft";
  const groups = ["verification", "funding", "inspection", "documentation", "legal", "regulatory", "custom"] as const;
  const docsWithFiles = room.documents.filter((d) => d.currentVersion > 0);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Conditional closing milestones</CardTitle>
          <CardDescription>
            Each condition is resolved by its responsible party (or counsel). Conditions backed by partner verifications, escrow funding or
            evidence documents cannot be satisfied until that record exists — enforced in the database. Changing any condition makes existing approvals stale.
            {tx.status === "draft" && " Open the closing room (move to due diligence) before resolving conditions."}
          </CardDescription>
        </CardHeader>
      </Card>

      {groups.map((g) => {
        const items = room.conditions.filter((c) => c.category === g);
        if (!items.length) return null;
        return (
          <section key={g} aria-labelledby={`grp-${g}`}>
            <h2 id={`grp-${g}`} className="mb-3 text-lg font-semibold text-navy-900">{humanize(g)}</h2>
            <ol className="space-y-3">
              {items.map((c) => <ConditionRow key={c.id} c={c} />)}
            </ol>
          </section>
        );
      })}

      {canAddCondition(actor).allowed && !locked && (
        <Card>
          <CardHeader><CardTitle>Add a closing condition</CardTitle><CardDescription>Adds to this transaction only. Adding a required condition invalidates existing approvals.</CardDescription></CardHeader>
          <CardContent>
            <ActionForm action={addConditionAction} className="grid gap-3 md:grid-cols-2" resetOnSuccess>
              <input type="hidden" name="transactionId" value={tx.id} />
              <div className="space-y-1 md:col-span-2"><Label htmlFor="c-title">Title</Label><Input id="c-title" name="title" required minLength={3} maxLength={200} /></div>
              <div className="space-y-1 md:col-span-2"><Label htmlFor="c-desc">Description</Label><Textarea id="c-desc" name="description" maxLength={1000} /></div>
              <div className="space-y-1"><Label htmlFor="c-cat">Category</Label><Select id="c-cat" name="category">{["inspection", "documentation", "legal", "regulatory", "custom"].map((x) => <option key={x} value={x}>{humanize(x)}</option>)}</Select></div>
              <div className="space-y-1"><Label htmlFor="c-resp">Responsible party</Label><Select id="c-resp" name="responsible">{["buyer", "seller", "buyer_broker", "seller_broker", "buyer_counsel", "seller_counsel", "escrow_agent"].map((x) => <option key={x} value={x}>{humanize(x)}</option>)}</Select></div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="required" defaultChecked /> Required for closing</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="requiresEvidence" /> Requires an evidence document</label>
              <div className="md:col-span-2"><SubmitButton>Add condition</SubmitButton></div>
            </ActionForm>
          </CardContent>
        </Card>
      )}
    </div>
  );

  function ConditionRow({ c }: { c: ClosingCondition }) {
    const Icon = ICON[c.status];
    const eligibility = readiness.eligibility[c.id];
    const verification = c.linkedVerificationId ? room.verifications.find((v) => v.id === c.linkedVerificationId) : undefined;
    const evidence = c.evidenceDocumentId ? room.documents.find((d) => d.id === c.evidenceDocumentId) : undefined;
    const funding = c.linkedFundingKind ? room.funding.find((f) => f.kind === c.linkedFundingKind && f.status === "confirmed") : undefined;
    const canResolve = !locked && canResolveCondition(actor, c, "satisfied").allowed;
    const canWaive = !locked && canResolveCondition(actor, c, "waived").allowed;
    const resolved = c.status === "satisfied" || c.status === "waived";
    const hidden = (
      <>
        <input type="hidden" name="transactionId" value={tx.id} />
        <input type="hidden" name="conditionId" value={c.id} />
        <input type="hidden" name="expectedVersion" value={c.version} />
      </>
    );
    return (
      <li className={cn("rounded-lg border bg-card p-4 shadow-soft", resolved && "bg-ivory-50")} data-condition={c.code}>
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="flex min-w-0 gap-3">
            <Icon className={cn("mt-0.5 size-5 shrink-0", c.status === "satisfied" ? "text-sage-500" : c.status === "waived" ? "text-gold-500" : c.status === "failed" ? "text-claret-600" : "text-muted-foreground")} aria-hidden />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium text-navy-900">{c.title}</p>
                <StatusPill status={c.status} />
                {!c.required && <Badge variant="muted">Optional</Badge>}
              </div>
              {c.description && <p className="mt-1 text-sm text-muted-foreground">{c.description}</p>}
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span>Responsible: <strong className="text-navy-800">{humanize(c.responsiblePartyRole)}</strong></span>
                {c.verificationKind && <span className="inline-flex items-center gap-1"><ShieldCheck className="size-3" />{humanize(c.verificationKind)}: {verification ? <StatusPill status={verification.status} /> : "not requested"}</span>}
                {c.linkedFundingKind && <span className="inline-flex items-center gap-1"><Landmark className="size-3" />Escrow {c.linkedFundingKind}: {funding ? <StatusPill status="confirmed" /> : "awaiting partner"}</span>}
                {c.requiresEvidence && <span className="inline-flex items-center gap-1"><FileCheck2 className="size-3" />Evidence: {evidence ? evidence.title : "required"}</span>}
                {c.resolvedAt && <span>{humanize(c.status)} by {c.resolvedByName ?? "partner/system"} · {formatDateTime(c.resolvedAt)}</span>}
              </div>
              {c.waiverReason && <p className="mt-2 rounded bg-gold-300/20 px-2 py-1 text-xs text-gold-700">Waiver reason: {c.waiverReason}</p>}
              {c.status === "open" && eligibility && !eligibility.eligible && (
                <p className="mt-2 text-xs text-claret-600">Blocked: {eligibility.blockers.join(" ")}</p>
              )}
            </div>
          </div>

          {!locked && (canResolve || canWaive || canRequestVerification(actor).allowed) && (
            <div className="flex w-full shrink-0 flex-col gap-2 md:w-72">
              {c.status === "open" && canResolve && (
                <ActionForm action={resolveConditionAction} compact className="space-y-2">
                  {hidden}
                  <input type="hidden" name="target" value="satisfied" />
                  {c.requiresEvidence && (
                    <Select name="evidenceDocumentId" defaultValue={c.evidenceDocumentId ?? ""} aria-label="Evidence document" className="h-9 text-xs">
                      <option value="">Select evidence document…</option>
                      {docsWithFiles.map((d) => <option key={d.id} value={d.id}>{d.title} (v{d.currentVersion})</option>)}
                    </Select>
                  )}
                  <SubmitButton size="sm" className="w-full">Mark satisfied</SubmitButton>
                </ActionForm>
              )}
              {c.status === "open" && c.verificationKind && verification?.status !== "verified" && canRequestVerification(actor).allowed && (
                <ActionForm action={requestVerificationAction} compact>
                  <input type="hidden" name="transactionId" value={tx.id} />
                  <input type="hidden" name="conditionId" value={c.id} />
                  <SubmitButton size="sm" variant="outline" className="w-full">Request partner verification (simulated)</SubmitButton>
                </ActionForm>
              )}
              {c.status === "open" && canWaive && (
                <details className="rounded-md border px-3 py-2">
                  <summary className="cursor-pointer text-xs text-muted-foreground">Waive (counsel)</summary>
                  <ActionForm action={resolveConditionAction} compact className="mt-2 space-y-2">
                    {hidden}
                    <input type="hidden" name="target" value="waived" />
                    <Textarea name="waiverReason" required minLength={10} placeholder="Reason recorded in the audit trail" className="text-xs" aria-label="Waiver reason" />
                    <SubmitButton size="sm" variant="outline" className="w-full">Record waiver</SubmitButton>
                  </ActionForm>
                </details>
              )}
              {resolved && canResolve && (
                <ActionForm action={resolveConditionAction} compact>
                  {hidden}
                  <input type="hidden" name="target" value="open" />
                  <SubmitButton size="sm" variant="ghost" className="w-full">Reopen</SubmitButton>
                </ActionForm>
              )}
            </div>
          )}
        </div>
      </li>
    );
  }
}
