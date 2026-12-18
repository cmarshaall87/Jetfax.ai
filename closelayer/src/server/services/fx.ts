import "server-only";
import { z } from "zod";
import { canAcceptFx, canRequestFx } from "@/core/authz/policy";
import { computeSettlement } from "@/core/engine/settlement";
import { SUPPORTED_CURRENCIES } from "@/core/money";
import { getIntegrations } from "@/integrations/registry";
import { adminQuery, withUser } from "../db/pool";
import { mapItem } from "../db/mappers";
import { loadTxActor } from "./context";
import { fail } from "./result";
import { loadTransaction } from "./transactions";

/** Request a SIMULATED indicative institutional FX quote for the balance due. */
export async function requestFxQuote(userId: string, transactionId: string, sellCurrency: string) {
  const sell = z.string().refine((c) => SUPPORTED_CURRENCIES.includes(c)).parse(sellCurrency);
  const { tx, buyAmount } = await withUser(userId, async (db) => {
    const tx = await loadTransaction(db, transactionId);
    const actor = await loadTxActor(db, transactionId, userId);
    const d = canRequestFx(actor);
    if (!d.allowed) fail("FORBIDDEN", d.reason);
    if (sell === tx.currency) fail("VALIDATION", "Choose a currency different from the transaction currency.");
    if (["closed", "cancelled", "settlement_confirmed"].includes(tx.status)) fail("LOCKED", "FX quotes are no longer available for this transaction.");
    const items = await db.query("select * from public.settlement_line_items where transaction_id = $1", [transactionId]);
    const due = computeSettlement(tx, items.rows.map(mapItem)).buyer.dueAtClosing;
    return { tx, buyAmount: due > 0 ? due : tx.priceMinor - tx.depositMinor };
  });
  const q = await getIntegrations().fx.getIndicativeQuote({ sellCurrency: sell, buyCurrency: tx.currency, buyAmountMinor: buyAmount });
  // Partner-sourced record: written by the integration service only.
  await adminQuery(async (db) => {
    await db.query("update public.fx_quotes set status = 'superseded' where transaction_id = $1 and status = 'indicative'", [transactionId]);
    await db.query(
      `insert into public.fx_quotes (transaction_id, requested_by, provider, sell_currency, buy_currency, sell_amount_minor, buy_amount_minor,
         rate, margin_bps, status, valid_until, provider_reference)
       values ($1,$2,'ebury_mock',$3,$4,$5,$6,$7,$8,'indicative',$9,$10)`,
      [transactionId, userId, sell, tx.currency, q.sellAmountMinor, q.buyAmountMinor, q.rate, q.marginBps, q.validUntil, q.providerReference]);
  });
}

export async function acceptFxQuote(userId: string, transactionId: string, quoteId: string) {
  return withUser(userId, async (db) => {
    await loadTransaction(db, transactionId);
    const actor = await loadTxActor(db, transactionId, userId);
    const d = canAcceptFx(actor);
    if (!d.allowed) fail("FORBIDDEN", d.reason);
    const r = await db.query("update public.fx_quotes set status = 'accepted' where id = $1 and transaction_id = $2 and status = 'indicative' returning id", [quoteId, transactionId]);
    if (!r.rows[0]) fail("FX_QUOTE_INVALID", "This quote can no longer be accepted.");
  });
}
