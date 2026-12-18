import "server-only";
import { z } from "zod";
import { canEditSettlement } from "@/core/authz/policy";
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
    const d = canEditSettlement(actor);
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
    const d = canEditSettlement(actor);
    if (!d.allowed) fail("FORBIDDEN", d.reason);
    const r = await db.query(
      "delete from public.settlement_line_items where id = $1 and transaction_id = $2 and category not in ('purchase_price','deposit_credit') returning id",
      [itemId, transactionId]);
    if (!r.rows[0]) fail("NOT_FOUND", "Line item not found or not removable.");
  });
}
