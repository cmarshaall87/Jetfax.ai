import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminQuery, closePool } from "@/server/db/pool";
import { recordApproval } from "@/server/services/approvals";
import { verifyAuditChain } from "@/server/services/audit";
import { resolveCondition } from "@/server/services/conditions";
import { issueDocumentAccess, uploadDocument } from "@/server/services/documents";
import { acceptFxQuote, requestFxQuote } from "@/server/services/fx";
import { addMember, listMembers } from "@/server/services/organizations";
import { requestFundingStatus } from "@/server/services/partners";
import { addParticipant, getClosingRoom, listTransactions, transitionTransaction } from "@/server/services/transactions";
import { asUser, condition, key, ORG, pdf, resetTestDatabase, TX, txRow, U } from "./helpers";

beforeAll(() => resetTestDatabase(), 120_000);
afterAll(async () => { await closePool(); });

describe("cross-tenant isolation (RLS + server-side checks)", () => {
  it("lists only transactions the user's organization participates in", async () => {
    expect((await listTransactions(U.buyer)).map((t) => t.id).sort()).toEqual([TX.aur, TX.sol].sort());
    expect((await listTransactions(U.outsider)).map((t) => t.id)).toEqual([TX.alt]);
    expect((await listTransactions(U.seller)).map((t) => t.id)).toEqual([TX.aur]);
  });

  it("returns NOT_FOUND (not FORBIDDEN) for another tenant's closing room, avoiding an existence oracle", async () => {
    await expect(getClosingRoom(U.outsider, TX.aur)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(getClosingRoom(U.buyer, TX.alt)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("hides every tenant-scoped table from outsiders at the database layer", async () => {
    for (const table of ["transactions", "transaction_participants", "documents", "document_versions", "closing_conditions", "approval_records",
      "verification_records", "funding_confirmations", "fx_quotes", "settlement_line_items", "settlement_schedules"]) {
      const r = await asUser(U.outsider, `select count(*)::int as n from public.${table} where transaction_id = $1`.replace("transaction_id", table === "transactions" ? "id" : "transaction_id"), [TX.aur]);
      expect((r.rows[0] as { n: number }).n, table).toBe(0);
    }
    const audit = await asUser<{ n: number }>(U.outsider, "select count(*)::int as n from public.audit_events where transaction_id = $1", [TX.aur]);
    expect(audit.rows[0]!.n).toBe(0);
    const orgs = await asUser<{ id: string }>(U.outsider, "select id from public.organizations");
    expect(orgs.rows.map((o) => o.id)).toEqual([ORG.outsider]);
    const subs = await asUser<{ n: number }>(U.outsider, "select count(*)::int as n from public.subscriptions where organization_id = $1", [ORG.buyer]);
    expect(subs.rows[0]!.n).toBe(0);
  });

  it("silently affects zero rows when an outsider writes directly", async () => {
    const r = await asUser(U.outsider, "update public.transactions set title = 'pwned' where id = $1", [TX.aur]);
    expect(r.rowCount).toBe(0);
    const d = await asUser(U.outsider, "update public.closing_conditions set status = 'waived' where transaction_id = $1", [TX.aur]);
    expect(d.rowCount).toBe(0);
  });

  it("rejects outsider inserts into another tenant's transaction", async () => {
    await expect(asUser(U.outsider, `insert into public.approval_records (transaction_id, kind, party_role, organization_id, decided_by, decision, approval_epoch)
      values ($1,'release_consent','buyer',$2,$3,'approve',1)`, [TX.aur, ORG.outsider, U.outsider])).rejects.toBeTruthy();
    await expect(asUser(U.outsider, "insert into public.transaction_participants (transaction_id, organization_id, party_role) values ($1,$2,'buyer_broker')",
      [TX.aur, ORG.outsider])).rejects.toBeTruthy();
  });

  it("denies all service operations to outsiders", async () => {
    const c = await condition(U.buyerCounsel, "delivery.protocol");
    await expect(resolveCondition(U.outsider, { transactionId: TX.aur, conditionId: c.id, target: "satisfied", expectedVersion: c.version })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(recordApproval(U.outsider, { transactionId: TX.aur, kind: "release_consent", partyRole: "buyer", decision: "approve", reviewedEpoch: 1 })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(uploadDocument(U.outsider, { transactionId: TX.aur, category: "other", title: "x doc", idempotencyKey: key() }, pdf("x"))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(requestFundingStatus(U.outsider, TX.aur, "balance")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(addParticipant(U.outsider, TX.aur, "corvid-ridge", "buyer_broker")).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await listMembers(U.outsider, ORG.buyer)).toEqual([]); // RLS: invisible, not an error
    await expect(addMember(U.outsider, ORG.buyer, "oscar.lindgren@corvid-ridge.example", "admin", "x")).rejects.toBeTruthy();
  });

  it("does not let users read documents of another tenant, or owner-only documents of a counterparty", async () => {
    const versions = await adminQuery(async (db) => (await db.query(
      `select v.id, d.visibility from public.document_versions v join public.documents d on d.id = v.document_id where d.transaction_id = $1`, [TX.aur])).rows);
    const ownerOnly = versions.find((v) => v.visibility === "owner_only")!;
    const shared = versions.find((v) => v.visibility === "all_parties")!;
    await expect(issueDocumentAccess(U.outsider, shared.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(issueDocumentAccess(U.seller, ownerOnly.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await issueDocumentAccess(U.buyer, ownerOnly.id)).toMatch(/token=/);
    expect(await issueDocumentAccess(U.seller, shared.id)).toMatch(/token=/);
  });

  it("read-only members can view but cannot act", async () => {
    await expect(getClosingRoom(U.buyerViewer, TX.aur)).resolves.toBeTruthy();
    const c = await condition(U.buyer, "inspection.condition_survey");
    await expect(resolveCondition(U.buyerViewer, { transactionId: TX.aur, conditionId: c.id, target: "satisfied", expectedVersion: c.version })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const r = await asUser(U.buyerViewer, "update public.closing_conditions set status = 'satisfied' where id = $1", [c.id]);
    expect(r.rowCount).toBe(0);
  });

  it("partner-sourced records cannot be forged by any end user", async () => {
    await expect(asUser(U.escrow, `insert into public.funding_confirmations (transaction_id, provider, kind, status, amount_minor, currency, provider_reference, provider_event_id)
      values ($1,'paykeeper-mock','balance','confirmed',1,'EUR','forged','forged-1')`, [TX.aur])).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(asUser(U.buyerCounsel, `update public.verification_records set status = 'verified' where transaction_id = $1`, [TX.aur])).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(asUser(U.buyerCounsel, "update public.transactions set status = 'settlement_confirmed' where id = $1", [TX.aur])).rejects.toBeTruthy();
  });

  it("FX: only the buyer side may request or accept, and only for its own transaction", async () => {
    await expect(requestFxQuote(U.seller, TX.aur, "SGD")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(requestFxQuote(U.outsider, TX.aur, "SGD")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await requestFxQuote(U.buyer, TX.aur, "USD");
    const q = await adminQuery(async (db) => (await db.query("select id from public.fx_quotes where transaction_id = $1 and status = 'indicative' and sell_currency = 'USD'", [TX.aur])).rows[0]);
    await expect(acceptFxQuote(U.outsider, TX.aur, q.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(acceptFxQuote(U.seller, TX.aur, q.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("audit trail", () => {
  it("is append-only for users and for the privileged role", async () => {
    await expect(asUser(U.buyerCounsel, "delete from public.audit_events where transaction_id = $1", [TX.aur])).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(asUser(U.buyerCounsel, "update public.audit_events set payload = '{}' where transaction_id = $1", [TX.aur])).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(adminQuery((db) => db.query("delete from public.audit_events"))).rejects.toThrow(/append-only/);
    await expect(adminQuery((db) => db.query("update public.audit_events set payload = '{}'"))).rejects.toThrow(/append-only/);
    await expect(adminQuery((db) => db.query("truncate public.audit_events"))).rejects.toThrow(/append-only/);
  });
  it("hash chain verifies", async () => {
    expect((await verifyAuditChain(U.buyerCounsel)).ok).toBe(true);
  });
  it("cannot be written arbitrarily by users", async () => {
    await expect(asUser(U.buyer, "insert into public.audit_events (action, entity_type, prev_hash, hash) values ('x.y','x','0','1')")).rejects.toBeTruthy();
  });
});

describe("state machine enforcement", () => {
  it("rejects skipping states, even when the role would otherwise be allowed", async () => {
    const t = await txRow();
    await expect(transitionTransaction(U.buyerCounsel, TX.aur, "closed", t.version)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(asUser(U.buyerCounsel, "update public.transactions set status = 'authorized' where id = $1", [TX.aur])).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
  });
});
