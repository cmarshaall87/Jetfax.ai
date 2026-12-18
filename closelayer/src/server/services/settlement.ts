import "server-only";
import { z } from "zod";
import { canConsentToClosingFee, canEditSettlementItem } from "@/core/authz/policy";
import { parseMajorToMinor } from "@/core/money";
import { withUser } from "../db/pool";
import { loadTxActor } from "./context";
import { fail } from "./result";
import { loadTransaction } from "./transactions";

export const lineItemSchema = z.object({
  transactionId: z.string().uuid(),
  party: z.enum(["buyer", "seller"]),
  direction: z.enum(["debit", "credit"]),
  category: z.enum(["commission", "legal_fees", "escrow_fee", "registry_fee", "survey_fee", "lien_discharge", "tax", "adjustment"]),
  description: z.string().trim().min(2).max(200),
  payeeLabel: z.string().trim().max(160).default(""),
  amount: z.string().trim().min(1).max(24),
});

export async function addLineItem(userId: string, input: z.input<typeof lineItemSchema>) {
  const p = lineItemSchema.parse(input);
  return withUser(userId, async (db) => {
    const tx = await loadTransaction(db, p.transactionId);
    const actor = await loadTxActor(db, p.transactionId, userId);
    const d = canEditSettlementItem(actor, p.category);
    if (!d.allowed) fail("FORBIDDEN", d.reason);
    const amountMinor = parseMajorToMinor(p.amount, tx.currency);
    if (amountMinor <= 0) fail("VALIDATION", "Amount must be positive.");
    const s = await db.query("select id from public.settlement_schedules where transaction_id = $1", [p.transactionId]);
    if (!s.rows[0]) fail("NOT_FOUND", "No settlement schedule.");
    await db.query(
      `insert into public.settlement_line_items (schedule_id, transaction_id, party, direction, category, description, payee_label, amount_minor, currency, sort_order)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,(select coalesce(max(sort_order),0)+10 from public.settlement_line_items where transaction_id = $2))`,
      [s.rows[0].id, p.transactionId, p.party, p.direction, p.category, p.description, p.payeeLabel, amountMinor, tx.currency]);
  });
}

export async function removeLineItem(userId: string, transactionId: string, itemId: string) {
  return withUser(userId, async (db) => {
    await loadTransaction(db, transactionId);
    const actor = await loadTxActor(db, transactionId, userId);
    const it = await db.query("select category from public.settlement_line_items where id = $1 and transaction_id = $2", [itemId, transactionId]);
    if (!it.rows[0]) fail("NOT_FOUND", "Line item not found or not removable.");
    const d = canEditSettlementItem(actor, it.rows[0].category);
    if (!d.allowed) fail("FORBIDDEN", d.reason);
    const r = await db.query(
      "delete from public.settlement_line_items where id = $1 and transaction_id = $2 and category not in ('purchase_price','deposit_credit') returning id",
      [itemId, transactionId]);
    if (!r.rows[0]) fail("NOT_FOUND", "Line item not found or not removable.");
  });
}

const feeSchema = z.object({ transactionId: z.string().uuid(), itemId: z.string().uuid(), organizationId: z.string().uuid().optional() });

/**
 * A broker consents to the fixed CloseLayer closing fee being paid, at
 * settlement, by the escrow provider out of one of their commission lines.
 * Nothing is payable upfront or if the deal does not close. The database
 * computes the fee from the agreed price and invalidates earlier approvals.
 */
export async function authorizeClosingFee(userId: string, input: z.input<typeof feeSchema>): Promise<number> {
  const p = feeSchema.parse(input);
  return withUser(userId, async (db) => {
    await loadTransaction(db, p.transactionId);
    const actor = await loadTxActor(db, p.transactionId, userId);
    const d = canConsentToClosingFee(actor);
    if (!d.allowed) fail("FORBIDDEN", d.reason);
    // Default to the caller's own broker organization on this deal (the database re-checks it).
    const org = p.organizationId ?? (await db.query(
      `select p.organization_id from public.transaction_participants p
         join public.memberships m on m.organization_id = p.organization_id
        where p.transaction_id = $1 and m.user_id = $2 and m.role in ('owner','admin','member')
          and p.party_role in ('buyer_broker','seller_broker') order by p.party_role limit 1`, [p.transactionId, userId])).rows[0]?.organization_id;
    if (!org) fail("FORBIDDEN", "Only a broker on this transaction can consent to the closing fee.");
    const r = await db.query("select public.authorize_closing_fee($1, $2, $3) as fee", [p.transactionId, p.itemId, org]);
    return Number(r.rows[0].fee);
  });
}

export async function withdrawClosingFee(userId: string, transactionId: string) {
  z.string().uuid().parse(transactionId);
  return withUser(userId, async (db) => {
    await loadTransaction(db, transactionId);
    await db.query("select public.withdraw_closing_fee($1)", [transactionId]);
  });
}
