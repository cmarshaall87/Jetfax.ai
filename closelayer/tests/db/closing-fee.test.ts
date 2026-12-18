import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { feeFor } from "@/core/pricing";
import { adminQuery, closePool } from "@/server/db/pool";
import { addLineItem, authorizeClosingFee, removeLineItem, withdrawClosingFee } from "@/server/services/settlement";
import { asUser, ORG, resetTestDatabase, room, TX, txRow, U } from "./helpers";

beforeAll(() => resetTestDatabase(), 120_000);
afterAll(async () => { await closePool(); });

async function commissionId(payee: string) {
  const r = await room(U.buyerCounsel);
  return r.schedule!.items.find((i) => i.category === "commission" && i.payeeLabel === payee)!.id;
}
const sched = () => adminQuery(async (db) => (await db.query("select * from public.settlement_schedules where transaction_id = $1", [TX.aur])).rows[0]);

describe("pay-at-closing fee", () => {
  it("is seeded as consented by the buyer's broker and carved out of its commission", async () => {
    const r = await room(U.seller);
    expect(r.schedule!.fee).toMatchObject({ feeMinor: 199_900, authorizedRole: "buyer_broker" });
    const s = r.readiness.settlement!;
    expect(s.closingFee).toMatchObject({ feeMinor: 199_900, brokerNetMinor: 125_000_000 - 199_900 });
    expect(s.issues).toEqual([]);
    expect(s.disbursements.some((d) => d.category === "closing_fee" && d.amountMinor === 199_900)).toBe(true);
  });

  it("SQL and TypeScript fee schedules agree", async () => {
    for (const price of [1, 25_000_000, 25_000_001, 100_000_000, 100_000_001, 500_000_000, 1_500_000_000, 1_500_000_001, 9_000_000_000]) {
      const r = await adminQuery(async (db) => (await db.query("select public.closing_fee_minor($1, 'USD') as f", [price])).rows[0]);
      expect(Number(r.f)).toBe(feeFor(price).feeMinor);
    }
    const sgd = await adminQuery(async (db) => (await db.query("select public.closing_fee_minor(100, 'SGD') as f")).rows[0]);
    expect(sgd.f).toBeNull();
  });

  it("only a broker on the deal can consent; principals, counsel and outsiders cannot", async () => {
    const item = await commissionId("Northmoor Yachting SAS");
    await expect(authorizeClosingFee(U.buyer, { transactionId: TX.aur, itemId: item })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(authorizeClosingFee(U.buyerCounsel, { transactionId: TX.aur, itemId: item })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(authorizeClosingFee(U.outsider, { transactionId: TX.aur, itemId: item })).rejects.toMatchObject({ code: "NOT_FOUND" });
    // the database refuses even when called directly with someone else's organization
    await expect(asUser(U.buyer, "select public.authorize_closing_fee($1, $2, $3)", [TX.aur, item, ORG.buyer])).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("fee columns cannot be written directly", async () => {
    await expect(asUser(U.buyerCounsel, "update public.settlement_schedules set fee_minor = 1 where transaction_id = $1", [TX.aur]))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(Number((await sched()).fee_minor)).toBe(199_900);
  });

  it("another broker cannot redirect the fee onto a different commission", async () => {
    const item = await commissionId("Northmoor Yachting SAS");
    await expect(authorizeClosingFee(U.sellerBroker, { transactionId: TX.aur, itemId: item })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(withdrawClosingFee(U.sellerBroker, TX.aur)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("must come from a commission line large enough to cover it", async () => {
    const legal = (await room(U.buyerCounsel)).schedule!.items.find((i) => i.category === "legal_fees")!.id;
    await expect(authorizeClosingFee(U.buyerBroker, { transactionId: TX.aur, itemId: legal })).rejects.toMatchObject({ code: "INCONSISTENT" });
    await addLineItem(U.buyerBroker, { transactionId: TX.aur, party: "seller", direction: "debit", category: "commission", description: "Referral share", payeeLabel: "Aster & Keel Yacht Brokerage", amount: "100.00" });
    const tiny = (await room(U.buyerBroker)).schedule!.items.find((i) => i.description === "Referral share")!.id;
    await expect(authorizeClosingFee(U.buyerBroker, { transactionId: TX.aur, itemId: tiny })).rejects.toMatchObject({ code: "INCONSISTENT" });
    await removeLineItem(U.buyerBroker, TX.aur, tiny);
  });

  it("brokers can document commission lines but nothing else", async () => {
    await expect(addLineItem(U.buyerBroker, { transactionId: TX.aur, party: "buyer", direction: "debit", category: "adjustment", description: "Sneaky", payeeLabel: "X", amount: "1.00" }))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(asUser(U.buyerBroker,
      `insert into public.settlement_line_items (schedule_id, transaction_id, party, direction, category, description, amount_minor, currency)
       select id, transaction_id, 'buyer', 'debit', 'adjustment', 'Sneaky', 100, 'EUR' from public.settlement_schedules where transaction_id = $1`, [TX.aur]))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("consent changes invalidate approvals and are audited; withdrawal blocks authorization", async () => {
    const before = await txRow();
    await withdrawClosingFee(U.buyerBroker, TX.aur);
    expect((await txRow()).approval_epoch).toBeGreaterThan(before.approval_epoch);
    const r = await room(U.buyerBroker);
    expect(r.schedule!.fee).toBeNull();
    expect(r.readiness.gates.authorize.reasons.join(" ")).toMatch(/not yet consented/);
    const fee = await authorizeClosingFee(U.buyerBroker, { transactionId: TX.aur, itemId: await commissionId("Aster & Keel Yacht Brokerage") });
    expect(fee).toBe(199_900);
    const audit = await adminQuery(async (db) => (await db.query(
      "select action from public.audit_events where transaction_id = $1 and action like 'settlement.closing_fee_%' order by seq", [TX.aur])).rows.map((x) => x.action));
    expect(audit).toEqual(["settlement.closing_fee_authorized", "settlement.closing_fee_withdrawn", "settlement.closing_fee_authorized"]);
  });

  it("removing the source commission line leaves an issue that blocks authorization", async () => {
    const id = await commissionId("Aster & Keel Yacht Brokerage");
    await removeLineItem(U.buyerBroker, TX.aur, id);
    const r = await room(U.buyerBroker);
    expect(r.readiness.settlement!.issues.join(" ")).toMatch(/removed/);
    await addLineItem(U.buyerBroker, { transactionId: TX.aur, party: "seller", direction: "debit", category: "commission", description: "Brokerage commission — buyer's broker (5%)", payeeLabel: "Aster & Keel Yacht Brokerage", amount: "1250000.00" });
    await authorizeClosingFee(U.buyerBroker, { transactionId: TX.aur, itemId: await commissionId("Aster & Keel Yacht Brokerage") });
    expect((await room(U.buyerBroker)).readiness.settlement!.issues).toEqual([]);
  });
});
