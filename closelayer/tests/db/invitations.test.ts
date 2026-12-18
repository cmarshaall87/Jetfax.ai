import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminQuery, closePool } from "@/server/db/pool";
import { acceptInvitation, createInvitation, previewInvitation, quickStartClosing, revokeInvitation } from "@/server/services/invitations";
import { getClosingRoom, listTransactions } from "@/server/services/transactions";
import { asUser, key, ORG, resetTestDatabase, TX, U } from "./helpers";

const BROKER_ORG = "a0000000-0000-4000-8000-000000000003"; // Aster & Keel (buyer broker on the yacht deal)
const token = (path: string) => new URL(path, "http://x").searchParams.get("t")!;
const idOf = (path: string) => path.split("/").at(-1)!.split("?")[0]!;

beforeAll(() => resetTestDatabase(), 120_000);
afterAll(async () => { await closePool(); });

describe("quick start: one deal, one link", () => {
  let txId = ""; let buyerLink = ""; let sellerLink = "";

  it("creates asset, closing room and invitations atomically and idempotently", async () => {
    const k = key();
    const input = { organizationId: BROKER_ORG, partyRole: "seller_broker" as const, assetClass: "yacht" as const, assetName: "2026 Blackfin 40 (fictional)",
      currency: "USD", price: "575000", buyerEmail: "Oscar.Lindgren@corvid-ridge.example", sellerEmail: "amelia.tan@meridian-straits.example", idempotencyKey: k };
    const r = await quickStartClosing(U.buyerBroker, input);
    expect(r.created).toBe(true);
    expect(r.invitations.map((i) => [i.partyRole, i.email])).toEqual([["buyer", "oscar.lindgren@corvid-ridge.example"], ["seller", "amelia.tan@meridian-straits.example"]]);
    txId = r.transactionId; buyerLink = r.invitations[0]!.path; sellerLink = r.invitations[1]!.path;
    expect(await quickStartClosing(U.buyerBroker, input)).toEqual({ transactionId: txId, created: false, invitations: [] });
    const room = await getClosingRoom(U.buyerBroker, txId);
    expect(room.transaction.priceMinor).toBe(57_500_000);
    expect(room.conditions.length).toBeGreaterThan(5);
  });

  it("stores only a hash of the link token, which users cannot read", async () => {
    const rows = await adminQuery(async (db) => (await db.query("select token_hash from public.transaction_invitations where transaction_id = $1", [txId])).rows);
    for (const r of rows) expect(r.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows.map((r) => r.token_hash)).not.toContain(token(buyerLink));
    await expect(asUser(U.buyerBroker, "select token_hash from public.transaction_invitations")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("invitee cannot see the deal before accepting; a wrong token reveals nothing", async () => {
    expect((await listTransactions(U.outsider)).map((t) => t.id)).not.toContain(txId);
    expect(await previewInvitation(U.outsider, idOf(buyerLink), "x".repeat(43))).toBeNull();
    expect(await previewInvitation(U.outsider, idOf(buyerLink), token(sellerLink))).toBeNull();
  });

  it("requires the invited email address", async () => {
    const pv = await previewInvitation(U.seller, idOf(buyerLink), token(buyerLink));
    expect(pv).toMatchObject({ emailMatches: false, partyRole: "buyer", reference: expect.stringMatching(/^CL-/) });
    await expect(acceptInvitation(U.seller, { invitationId: idOf(buyerLink), token: token(buyerLink), organizationId: ORG.seller }))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("requires an acting role in the chosen organization", async () => {
    await expect(acceptInvitation(U.outsider, { invitationId: idOf(buyerLink), token: token(buyerLink), organizationId: ORG.buyer }))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("accepting adds the invitee's organization; the link cannot be reused", async () => {
    const pv = await previewInvitation(U.outsider, idOf(buyerLink), token(buyerLink));
    expect(pv).toMatchObject({ emailMatches: true, status: "pending", expired: false, alreadyParticipant: false });
    expect(await acceptInvitation(U.outsider, { invitationId: idOf(buyerLink), token: token(buyerLink), organizationId: ORG.outsider })).toBe(txId);
    expect((await listTransactions(U.outsider)).map((t) => t.id)).toContain(txId);
    await expect(acceptInvitation(U.outsider, { invitationId: idOf(buyerLink), token: token(buyerLink), organizationId: ORG.outsider }))
      .rejects.toMatchObject({ code: "IMMUTABLE" });
    // and the outsider still cannot see the unrelated yacht deal
    await expect(getClosingRoom(U.outsider, TX.aur)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("a filled principal role cannot be invited again", async () => {
    await expect(createInvitation(U.buyerBroker, { transactionId: txId, partyRole: "buyer", email: "someone@example.example" }))
      .rejects.toMatchObject({ code: "INCONSISTENT" });
  });

  it("revoked links stop working; replacing an invitation revokes the old link", async () => {
    const again = await createInvitation(U.buyerBroker, { transactionId: txId, partyRole: "seller", email: "amelia.tan@meridian-straits.example" });
    await expect(acceptInvitation(U.buyer, { invitationId: idOf(sellerLink), token: token(sellerLink), organizationId: ORG.buyer }))
      .rejects.toMatchObject({ code: "IMMUTABLE" });
    await revokeInvitation(U.buyerBroker, txId, again.id);
    await expect(acceptInvitation(U.buyer, { invitationId: again.id, token: token(again.path), organizationId: ORG.buyer }))
      .rejects.toMatchObject({ code: "IMMUTABLE" });
  });

  it("expired links are refused", async () => {
    const inv = await createInvitation(U.buyerBroker, { transactionId: txId, partyRole: "seller", email: "amelia.tan@meridian-straits.example" });
    await adminQuery((db) => db.query("update public.transaction_invitations set expires_at = now() - interval '1 minute' where id = $1", [inv.id]));
    await expect(acceptInvitation(U.buyer, { invitationId: inv.id, token: token(inv.path), organizationId: ORG.buyer }))
      .rejects.toThrow(/expired/);
  });

  it("only participant managers can invite; viewers and outsiders cannot", async () => {
    await expect(createInvitation(U.buyerViewer, { transactionId: TX.aur, partyRole: "observer" as never, email: "x@y.example" })).rejects.toBeTruthy();
    await expect(createInvitation(U.buyerViewer, { transactionId: TX.aur, partyRole: "buyer_counsel", email: "x@y.example" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(createInvitation(U.sellerBroker, { transactionId: txId, partyRole: "buyer_counsel", email: "x@y.example" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(asUser(U.outsider, `insert into public.transaction_invitations (transaction_id, party_role, email, token_hash, invited_by)
      values ($1,'buyer_counsel','x@y.example',$2,$3)`, [TX.aur, "a".repeat(64), U.outsider])).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("is audited without exposing full email addresses", async () => {
    const ev = await adminQuery(async (db) => (await db.query(
      "select action, payload from public.audit_events where transaction_id = $1 and action like 'participant.invit%' order by seq", [txId])).rows);
    expect(ev.map((e) => e.action)).toEqual(expect.arrayContaining(["participant.invited", "participant.invitation_accepted", "participant.invitation_revoked"]));
    expect(JSON.stringify(ev)).not.toMatch(/oscar\.lindgren@/);
  });
});
