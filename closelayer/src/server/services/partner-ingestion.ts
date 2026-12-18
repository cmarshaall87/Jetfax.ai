import "server-only";
import type { PartnerEvent } from "@/integrations/types";
import { adminQuery } from "../db/pool";

/**
 * Ingests partner events (simulated). This is the ONLY path that writes
 * partner-sourced records (funding confirmations). It is idempotent: each
 * (provider, eventId) is processed exactly once; replays are ignored.
 *
 * Runs on the privileged connection because end users must never be able to
 * write partner confirmations themselves. Callers authorize first.
 */
export type EscrowEventData =
  | { kind: "deposit" | "balance"; status: "confirmed" | "pending"; amountMinor: number; currency: string; providerReference: string }
  | { kind: "disbursement"; status: "confirmed" | "pending"; amountMinor: number; currency: string; providerReference: string; approvalEpoch: number };

export type IngestOutcome =
  | { outcome: "duplicate_event" }
  | { outcome: "already_confirmed" }
  | { outcome: "recorded"; settlementConfirmed: boolean; staleForEpoch?: boolean };

export async function ingestEscrowEvent(event: PartnerEvent<EscrowEventData>, transactionId: string): Promise<IngestOutcome> {
  if (event.simulated !== true) throw new Error("only simulated partner events are accepted by this prototype");
  return adminQuery(async (db) => {
    const ins = await db.query(
      `insert into public.integration_events (provider, provider_event_id, event_type, transaction_id, payload)
       values ($1,$2,$3,$4,$5) on conflict (provider, provider_event_id) do nothing returning id`,
      [event.provider, event.eventId, event.type, transactionId, JSON.stringify(event.data)]);
    if (!ins.rows[0]) return { outcome: "duplicate_event" };

    const d = event.data;
    const tx = await db.query("select status, approval_epoch, currency from public.transactions where id = $1 for update", [transactionId]);
    if (!tx.rows[0]) throw new Error("unknown transaction");
    if (d.currency !== tx.rows[0].currency.trim()) throw new Error("partner event currency mismatch");

    if (d.kind !== "disbursement") {
      const existing = await db.query(
        "select 1 from public.funding_confirmations where transaction_id = $1 and kind = $2 and status = 'confirmed'", [transactionId, d.kind]);
      if (existing.rowCount) return { outcome: "already_confirmed" };
    }
    await db.query(
      `insert into public.funding_confirmations (transaction_id, provider, kind, status, amount_minor, currency, provider_reference,
         provider_event_id, approval_epoch, confirmed_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9, case when $4 = 'confirmed' then now() end)`,
      [transactionId, event.provider, d.kind, d.status, d.amountMinor, d.currency, d.providerReference, event.eventId,
        d.kind === "disbursement" ? d.approvalEpoch : null]);

    if (d.kind === "disbursement" && d.status === "confirmed") {
      const t = tx.rows[0];
      if (t.status !== "authorized" || t.approval_epoch !== d.approvalEpoch) {
        return { outcome: "recorded", settlementConfirmed: false, staleForEpoch: true };
      }
      // The database gate re-verifies the matching partner confirmation.
      await db.query("update public.transactions set status = 'settlement_confirmed' where id = $1 and status = 'authorized' and approval_epoch = $2",
        [transactionId, d.approvalEpoch]);
      return { outcome: "recorded", settlementConfirmed: true };
    }
    return { outcome: "recorded", settlementConfirmed: false };
  });
}

export async function ingestVerificationEvent(
  event: PartnerEvent<{ status: "verified" | "in_review" | "rejected"; providerReference: string; summary: string; expiresAt: string | null }>,
  args: { transactionId: string; conditionId: string; subjectOrgId: string; kind: string },
): Promise<IngestOutcome> {
  return adminQuery(async (db) => {
    const ins = await db.query(
      `insert into public.integration_events (provider, provider_event_id, event_type, transaction_id, payload)
       values ($1,$2,$3,$4,$5) on conflict (provider, provider_event_id) do nothing returning id`,
      [event.provider, event.eventId, event.type, args.transactionId, JSON.stringify(event.data)]);
    if (!ins.rows[0]) return { outcome: "duplicate_event" };
    const v = await db.query(
      `insert into public.verification_records (transaction_id, subject_org_id, kind, provider, status, provider_reference, summary, verified_at, expires_at)
       values ($1,$2,$3,$4,$5,$6,$7, case when $5 = 'verified' then now() end, $8) returning id`,
      [args.transactionId, args.subjectOrgId, args.kind, event.provider, event.data.status, event.data.providerReference, event.data.summary, event.data.expiresAt]);
    await db.query("update public.closing_conditions set linked_verification_id = $1 where id = $2 and transaction_id = $3",
      [v.rows[0].id, args.conditionId, args.transactionId]);
    return { outcome: "recorded", settlementConfirmed: false };
  });
}
