import "server-only";
import { z } from "zod";
import { canAddCondition, canResolveCondition } from "@/core/authz/policy";
import { conditionEligibility } from "@/core/engine/conditions";
import { sequential, withUser } from "../db/pool";
import { mapCondition, mapDocument, mapFunding, mapVerification } from "../db/mappers";
import { loadTxActor } from "./context";
import { fail } from "./result";
import { loadTransaction } from "./transactions";

export const resolveConditionSchema = z.object({
  transactionId: z.string().uuid(),
  conditionId: z.string().uuid(),
  target: z.enum(["satisfied", "waived", "open", "failed"]),
  expectedVersion: z.coerce.number().int().min(1),
  evidenceDocumentId: z.string().uuid().optional().or(z.literal("")).transform((v) => v || null),
  waiverReason: z.string().trim().max(1000).optional().default(""),
});

export async function resolveCondition(userId: string, input: z.input<typeof resolveConditionSchema>): Promise<{ changed: boolean }> {
  const p = resolveConditionSchema.parse(input);
  return withUser(userId, async (db) => {
    await loadTransaction(db, p.transactionId);
    const r = await db.query("select * from public.closing_conditions where id = $1 and transaction_id = $2", [p.conditionId, p.transactionId]);
    if (!r.rows[0]) fail("NOT_FOUND", "Condition not found.");
    const c = mapCondition(r.rows[0]);
    // Duplicate submission of the same outcome is a no-op, not a second event.
    if (c.status === p.target && (p.target !== "satisfied" || !p.evidenceDocumentId || p.evidenceDocumentId === c.evidenceDocumentId)) {
      return { changed: false };
    }
    const actor = await loadTxActor(db, p.transactionId, userId);
    const d = canResolveCondition(actor, c, p.target);
    if (!d.allowed) fail("FORBIDDEN", d.reason);
    if (p.target === "satisfied") {
      const [v, f, docs] = await sequential([
        () => db.query("select * from public.verification_records where transaction_id = $1", [p.transactionId]),
        () => db.query("select * from public.funding_confirmations where transaction_id = $1", [p.transactionId]),
        () => db.query("select * from public.documents where transaction_id = $1", [p.transactionId]),
      ]);
      const e = conditionEligibility(c, {
        verifications: v.rows.map(mapVerification), funding: f.rows.map(mapFunding), documents: docs.rows.map((x) => mapDocument(x, [])),
      }, p.evidenceDocumentId ?? c.evidenceDocumentId);
      if (!e.eligible) fail("CONDITION_NOT_ELIGIBLE", e.blockers.join(" "));
    }
    if (p.target === "waived" && p.waiverReason.length < 10) fail("VALIDATION", "A waiver requires a written reason (at least 10 characters).");
    const u = await db.query(
      `update public.closing_conditions
          set status = $1, evidence_document_id = coalesce($2, evidence_document_id), waiver_reason = $3
        where id = $4 and version = $5 returning id`,
      [p.target, p.evidenceDocumentId, p.target === "waived" ? p.waiverReason : null, p.conditionId, p.expectedVersion]);
    if (!u.rows[0]) fail("CONFLICT", "This condition was updated by someone else. Refresh and review before trying again.");
    return { changed: true };
  });
}

export const addConditionSchema = z.object({
  transactionId: z.string().uuid(),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(1000).default(""),
  category: z.enum(["inspection", "documentation", "legal", "regulatory", "custom"]),
  responsible: z.enum(["buyer", "seller", "buyer_broker", "seller_broker", "buyer_counsel", "seller_counsel", "escrow_agent"]),
  required: z.coerce.boolean().default(true),
  requiresEvidence: z.coerce.boolean().default(false),
});

export async function addCondition(userId: string, input: z.input<typeof addConditionSchema>) {
  const p = addConditionSchema.parse(input);
  return withUser(userId, async (db) => {
    await loadTransaction(db, p.transactionId);
    const actor = await loadTxActor(db, p.transactionId, userId);
    const d = canAddCondition(actor);
    if (!d.allowed) fail("FORBIDDEN", d.reason);
    const code = `custom.${p.title.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40)}_${Date.now().toString(36)}`;
    await db.query(
      `insert into public.closing_conditions (transaction_id, code, title, description, category, responsible_party_role, required, requires_evidence, sort_order)
       values ($1,$2,$3,$4,$5,$6,$7,$8, (select coalesce(max(sort_order),0) + 5 from public.closing_conditions where transaction_id = $1))`,
      [p.transactionId, code, p.title, p.description, p.category, p.responsible, p.required, p.requiresEvidence]);
  });
}
