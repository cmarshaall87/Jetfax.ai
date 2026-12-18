import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { canManageParticipants, canTransition, canView, type TxActor } from "@/core/authz/policy";
import { DomainError } from "@/core/engine/errors";
import { evaluateReadiness, type Readiness } from "@/core/engine/readiness";
import { bpsOf, parseMajorToMinor, SUPPORTED_CURRENCIES } from "@/core/money";
import {
  PARTY_ROLES, TX_STATUSES, type ApprovalRecord, type AuditEvent, type ClosingCondition, type FundingConfirmation,
  type FxQuote, type Participant, type SettlementSchedule, type Transaction, type TxDocument, type TxStatus,
  type VerificationRecord,
} from "@/core/types";
import { getTemplate } from "@/modules/assets/registry";
import { sequential, withUser, type Db } from "../db/pool";
import {
  mapApproval, mapAudit, mapCondition, mapDocument, mapFee, mapFunding, mapFx, mapItem, mapParticipant, mapTransaction,
  mapVerification, mapVersion,
} from "../db/mappers";
import { loadTxActor } from "./context";
import { listInvitations, type InvitationRow } from "./invitations";
import { fail } from "./result";

export interface AssetSummary { id: string; name: string; assetClass: string; jurisdiction: string; identifiers: Record<string, string>; attributes: Record<string, unknown>; ownerOrgName: string }

export interface ClosingRoom {
  transaction: Transaction;
  asset: AssetSummary;
  participants: Participant[];
  conditions: ClosingCondition[];
  documents: TxDocument[];
  verifications: VerificationRecord[];
  funding: FundingConfirmation[];
  fxQuotes: FxQuote[];
  approvals: ApprovalRecord[];
  schedule: SettlementSchedule | null;
  audit: AuditEvent[];
  invitations: InvitationRow[];
  actor: TxActor;
  readiness: Readiness;
}

const uuid = z.string().uuid();

export async function loadTransaction(db: Db, txId: string): Promise<Transaction> {
  if (!uuid.safeParse(txId).success) fail("NOT_FOUND", "Transaction not found.");
  const r = await db.query("select * from public.transactions where id = $1", [txId]);
  // RLS makes another tenant's transaction indistinguishable from a missing one.
  if (!r.rows[0]) fail("NOT_FOUND", "Transaction not found.");
  return mapTransaction(r.rows[0]);
}

export async function getClosingRoom(userId: string, txId: string): Promise<ClosingRoom> {
  return withUser(userId, async (db) => {
    const transaction = await loadTransaction(db, txId);
    const actor = await loadTxActor(db, txId, userId);
    const v = canView(actor);
    if (!v.allowed) fail("NOT_FOUND", "Transaction not found.");

    const [asset, parts, conds, docs, vers, verifs, funding, fx, approvals, sched, items, audit, invitations] = await sequential([
      () => db.query(`select a.*, o.name as owner_org_name from public.assets a
                  left join public.organizations o on o.id = a.owner_org_id where a.id = $1`, [transaction.assetId]),
      () => db.query(`select p.*, o.name as org_name, o.kind as org_kind, o.jurisdiction as org_jurisdiction, u.full_name as lead_user_name
                  from public.transaction_participants p join public.organizations o on o.id = p.organization_id
                  left join public.users u on u.id = p.lead_user_id
                 where p.transaction_id = $1
                 order by array_position(array['buyer','seller','buyer_broker','seller_broker','buyer_counsel','seller_counsel','escrow_agent','observer'], p.party_role)`, [txId]),
      () => db.query(`select c.*, u.full_name as resolved_by_name from public.closing_conditions c
                  left join public.users u on u.id = c.resolved_by where c.transaction_id = $1 order by c.sort_order, c.created_at`, [txId]),
      () => db.query(`select d.*, o.name as owner_org_name from public.documents d
                  left join public.organizations o on o.id = d.owner_org_id where d.transaction_id = $1 order by d.created_at`, [txId]),
      () => db.query(`select v.*, u.full_name as uploaded_by_name from public.document_versions v
                  left join public.users u on u.id = v.uploaded_by where v.transaction_id = $1 order by v.version desc`, [txId]),
      () => db.query(`select v.*, o.name as subject_org_name from public.verification_records v
                  left join public.organizations o on o.id = v.subject_org_id where v.transaction_id = $1 order by v.created_at`, [txId]),
      () => db.query("select * from public.funding_confirmations where transaction_id = $1 order by created_at", [txId]),
      () => db.query("select * from public.fx_quotes where transaction_id = $1 order by created_at desc", [txId]),
      () => db.query(`select a.*, o.name as org_name, u.full_name as decided_by_name from public.approval_records a
                  left join public.organizations o on o.id = a.organization_id
                  left join public.users u on u.id = a.decided_by where a.transaction_id = $1 order by a.created_at`, [txId]),
      () => db.query(`select s.*, o.name as fee_org_name from public.settlement_schedules s
                  left join public.organizations o on o.id = s.fee_authorized_org where s.transaction_id = $1`, [txId]),
      () => db.query("select * from public.settlement_line_items where transaction_id = $1 order by party, sort_order, created_at", [txId]),
      () => db.query(`select e.*, u.full_name as actor_name from public.audit_events e
                  left join public.users u on u.id = e.actor_user_id
                 where e.transaction_id = $1 order by e.seq desc limit 250`, [txId]),
      () => listInvitations(db, txId),
    ]);

    const versionsByDoc = new Map<string, ReturnType<typeof mapVersion>[]>();
    for (const row of vers.rows) {
      const mv = mapVersion(row);
      versionsByDoc.set(mv.documentId, [...(versionsByDoc.get(mv.documentId) ?? []), mv]);
    }
    const a = asset.rows[0];
    const documents = docs.rows.map((d) => mapDocument(d, versionsByDoc.get(d.id) ?? []));
    const s = sched.rows[0];
    const schedule: SettlementSchedule | null = s ? {
      id: s.id, transactionId: s.transaction_id, currency: s.currency.trim(), scheduledClosingAt: s.scheduled_closing_at,
      closingLocation: s.closing_location, notes: s.notes, items: items.rows.map(mapItem), fee: mapFee(s),
    } : null;
    const room = {
      transaction,
      asset: { id: a.id, name: a.name, assetClass: a.asset_class, jurisdiction: a.jurisdiction, identifiers: a.identifiers, attributes: a.attributes, ownerOrgName: a.owner_org_name ?? "" },
      participants: parts.rows.map(mapParticipant),
      conditions: conds.rows.map(mapCondition),
      documents,
      verifications: verifs.rows.map(mapVerification),
      funding: funding.rows.map(mapFunding),
      fxQuotes: fx.rows.map(mapFx),
      approvals: approvals.rows.map(mapApproval),
      schedule,
      audit: audit.rows.map(mapAudit),
      invitations,
      actor,
    };
    const readiness = evaluateReadiness({
      transaction, conditions: room.conditions, approvals: room.approvals, verifications: room.verifications,
      funding: room.funding, documents, schedule,
    });
    return { ...room, readiness };
  });
}

export interface TxListItem extends Transaction {
  assetName: string; openRequired: number; totalRequired: number; myRoles: string[]; counterpartyNames: string[];
}

export async function listTransactions(userId: string): Promise<TxListItem[]> {
  return withUser(userId, async (db) => {
    const r = await db.query(
      `select t.*, a.name as asset_name,
              (select count(*) from public.closing_conditions c where c.transaction_id = t.id and c.required and c.status not in ('satisfied','waived'))::int as open_required,
              (select count(*) from public.closing_conditions c where c.transaction_id = t.id and c.required)::int as total_required,
              coalesce((select array_agg(distinct p.party_role) from public.transaction_participants p
                         join public.memberships m on m.organization_id = p.organization_id and m.user_id = auth.uid()
                        where p.transaction_id = t.id), '{}') as my_roles,
              coalesce((select array_agg(o.name order by p.party_role) from public.transaction_participants p
                         join public.organizations o on o.id = p.organization_id
                        where p.transaction_id = t.id and p.party_role in ('buyer','seller')), '{}') as principals
         from public.transactions t join public.assets a on a.id = t.asset_id
        order by t.updated_at desc`);
    return r.rows.map((row) => ({
      ...mapTransaction(row), assetName: row.asset_name, openRequired: row.open_required, totalRequired: row.total_required,
      myRoles: row.my_roles, counterpartyNames: row.principals,
    }));
  });
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------
export const createTransactionSchema = z.object({
  organizationId: uuid,
  assetId: uuid,
  templateKey: z.string().min(3).max(80),
  title: z.string().trim().min(3).max(200),
  currency: z.string().refine((c) => SUPPORTED_CURRENCIES.includes(c), "unsupported currency"),
  price: z.string().trim().min(1).max(24),
  deposit: z.string().trim().max(24).optional().default(""),
  targetClosingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  partyRole: z.enum(PARTY_ROLES).refine((r) => r !== "observer", "choose your role"),
  idempotencyKey: z.string().uuid(),
});

function newReference(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(5);
  return `CL-${new Date().getUTCFullYear()}-${Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("")}`;
}

export async function createTransaction(userId: string, input: z.input<typeof createTransactionSchema>): Promise<{ id: string; created: boolean }> {
  const p = createTransactionSchema.parse(input);
  return withUser(userId, (db) => insertTransaction(db, p));
}

/**
 * Creates a transaction inside an existing user-scoped (RLS) database
 * transaction: the transaction row, the creator's participant row, the
 * template's closing conditions and the initial settlement schedule.
 */
export async function insertTransaction(db: Db, p: z.output<typeof createTransactionSchema>): Promise<{ id: string; created: boolean }> {
  const priceMinor = parseMajorToMinor(p.price, p.currency);
  const { module: assetModule, template } = getTemplate(p.templateKey);
  const depositMinor = p.deposit ? parseMajorToMinor(p.deposit, p.currency) : bpsOf(priceMinor, template.defaultDepositBps);
  if (priceMinor <= 0) throw new DomainError("VALIDATION", "Price must be positive.");
  if (depositMinor > priceMinor) throw new DomainError("VALIDATION", "Deposit cannot exceed the price.");

  // duplicate submission (double-click / retry) returns the original transaction
  const dup = await db.query("select id from public.transactions where idempotency_key = $1", [p.idempotencyKey]);
  if (dup.rows[0]) return { id: dup.rows[0].id, created: false };

  const asset = await db.query("select id, asset_class from public.assets where id = $1", [p.assetId]);
  if (!asset.rows[0]) fail("NOT_FOUND", "Asset not found.");
  if (asset.rows[0].asset_class !== assetModule.key) fail("VALIDATION", `Template ${template.label} does not apply to this asset class.`);

  // The id is generated here rather than via RETURNING: the new row is not yet
  // visible under the SELECT policy until the creator's participant row exists.
  const txId = randomUUID();
  await db.query(
    `insert into public.transactions (id, reference, title, asset_id, asset_class, template_key, created_by_org_id, created_by,
       currency, price_minor, deposit_minor, target_closing_date, idempotency_key)
     values ($12,$1,$2,$3,$4,$5,$6,auth.uid(),$7,$8,$9,$10,$11)`,
    [newReference(), p.title, p.assetId, assetModule.key, template.key, p.organizationId, p.currency, priceMinor, depositMinor,
      p.targetClosingDate || null, p.idempotencyKey, txId]);

  await db.query(
    `insert into public.transaction_participants (transaction_id, organization_id, party_role, lead_user_id, added_by)
     values ($1,$2,$3,auth.uid(),auth.uid())`, [txId, p.organizationId, p.partyRole]);

  for (const [i, c] of template.conditions.entries()) {
    await db.query(
      `insert into public.closing_conditions (transaction_id, code, title, description, category, responsible_party_role, required,
         requires_evidence, linked_funding_kind, verification_kind, verification_subject_role, sort_order)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [txId, c.code, c.title, c.description, c.category, c.responsible, c.required, !!c.requiresEvidence,
        c.fundingKind ?? null, c.verification?.kind ?? null, c.verification?.subject ?? null, (i + 1) * 10]);
  }
  await db.query("select public.initialize_settlement_schedule($1)", [txId]);
  return { id: txId, created: true };
}

// ---------------------------------------------------------------------------
// State transitions (optimistic concurrency on `version`)
// ---------------------------------------------------------------------------
export async function transitionTransaction(userId: string, txId: string, to: TxStatus, expectedVersion: number): Promise<Transaction> {
  if (!TX_STATUSES.includes(to)) fail("VALIDATION", "Unknown status.");
  return withUser(userId, async (db) => {
    const tx = await loadTransaction(db, txId);
    const actor = await loadTxActor(db, txId, userId);
    if (tx.status === to) return tx; // duplicate submission: already in the requested state
    const d = canTransition(actor, tx.status, to);
    if (!d.allowed) fail("FORBIDDEN", d.reason);
    const r = await db.query(
      "update public.transactions set status = $1 where id = $2 and version = $3 returning *", [to, txId, expectedVersion]);
    if (!r.rows[0]) fail("CONFLICT", "This transaction changed since you loaded it. Refresh the page and try again.");
    return mapTransaction(r.rows[0]);
  });
}

// ---------------------------------------------------------------------------
// Participants
// ---------------------------------------------------------------------------
export async function addParticipant(userId: string, txId: string, orgSlug: string, partyRole: string) {
  const role = z.enum(PARTY_ROLES).parse(partyRole);
  return withUser(userId, async (db) => {
    await loadTransaction(db, txId);
    const actor = await loadTxActor(db, txId, userId);
    const d = canManageParticipants(actor);
    if (!d.allowed) fail("FORBIDDEN", d.reason);
    const org = await db.query("select * from public.lookup_organization_by_slug($1)", [orgSlug]);
    if (!org.rows[0]) fail("NOT_FOUND", "No organization with that exact workspace ID.");
    await db.query(
      `insert into public.transaction_participants (transaction_id, organization_id, party_role, added_by)
       values ($1,$2,$3,auth.uid())`, [txId, org.rows[0].id, role]);
    return { name: org.rows[0].name as string };
  });
}

export interface ActionItem { transactionId: string; reference: string; title: string; kind: "condition" | "approval"; label: string; role: string }

/** Open work items for the caller across all transactions they act on. */
export async function listMyActionItems(userId: string): Promise<ActionItem[]> {
  return withUser(userId, async (db) => {
    const r = await db.query(
      `with mine as (
         select distinct p.transaction_id, p.party_role from public.transaction_participants p
           join public.memberships m on m.organization_id = p.organization_id and m.user_id = auth.uid()
          where m.role in ('owner','admin','member'))
       select t.id, t.reference, t.title, 'condition' as kind, c.title as label, c.responsible_party_role as role
         from public.closing_conditions c join public.transactions t on t.id = c.transaction_id
         join mine on mine.transaction_id = c.transaction_id and mine.party_role = c.responsible_party_role
        where c.status = 'open' and c.required and t.status in ('active','ready_to_close','authorized')
       union all
       select t.id, t.reference, t.title, 'approval', case when mine.party_role like '%counsel' then 'Give legal authorization' else 'Give release consent' end, mine.party_role
         from public.transactions t join mine on mine.transaction_id = t.id
        where t.status = 'ready_to_close' and mine.party_role in ('buyer','seller','buyer_counsel','seller_counsel')
          and not exists (select 1 from public.approval_records a where a.transaction_id = t.id and a.party_role = mine.party_role
                          and a.approval_epoch = t.approval_epoch and a.decision = 'approve')
       order by 2 limit 20`);
    return r.rows.map((x) => ({ transactionId: x.id, reference: x.reference, title: x.title, kind: x.kind, label: x.label, role: x.role }));
  });
}
