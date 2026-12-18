import { describe, expect, it } from "vitest";
import * as P from "@/core/authz/policy";
import type { PartyRole } from "@/core/types";

const actor = (roles: PartyRole[], viewOnly = false): P.TxActor => ({
  userId: "u", actingRoles: viewOnly ? [] : roles, viewRoles: roles, isCreatorOrgMember: false, isCreatorOrgActor: false, isCreatorOrgAdmin: false,
});
const outsider = actor([]);

describe("authorization policy", () => {
  it("denies everything to non-participants", () => {
    expect(P.canView(outsider).allowed).toBe(false);
    expect(P.canAct(outsider).allowed).toBe(false);
    expect(P.canUploadDocument(outsider).allowed).toBe(false);
    expect(P.canTransition(outsider, "active", "ready_to_close").allowed).toBe(false);
  });
  it("viewer members can view but not act", () => {
    const v = actor(["buyer"], true);
    expect(P.canView(v).allowed).toBe(true);
    expect(P.canAct(v).allowed).toBe(false);
    expect(P.canRecordApproval(v, "release_consent", "buyer").allowed).toBe(false);
  });
  it("only counsel authorize and close; nobody can set settlement_confirmed", () => {
    expect(P.canTransition(actor(["buyer"]), "ready_to_close", "authorized").allowed).toBe(false);
    expect(P.canTransition(actor(["buyer_counsel"]), "ready_to_close", "authorized").allowed).toBe(true);
    for (const r of ["buyer", "seller", "buyer_counsel", "seller_counsel", "escrow_agent"] as PartyRole[]) {
      expect(P.canTransition(actor([r]), "authorized", "settlement_confirmed").allowed).toBe(false);
    }
    expect(P.canTransition(actor(["seller_counsel"]), "settlement_confirmed", "closed").allowed).toBe(true);
  });
  it("approvals require the matching party role", () => {
    expect(P.canRecordApproval(actor(["buyer"]), "release_consent", "seller").allowed).toBe(false);
    expect(P.canRecordApproval(actor(["buyer"]), "legal_authorization", "buyer").allowed).toBe(false);
    expect(P.canRecordApproval(actor(["seller_counsel"]), "legal_authorization", "seller_counsel").allowed).toBe(true);
    expect(P.canRecordApproval(actor(["buyer_broker"]), "release_consent", "buyer").allowed).toBe(false);
  });
  it("conditions: responsible party or counsel resolve; only counsel waive", () => {
    const c = { responsiblePartyRole: "buyer" as const };
    expect(P.canResolveCondition(actor(["buyer"]), c, "satisfied").allowed).toBe(true);
    expect(P.canResolveCondition(actor(["seller"]), c, "satisfied").allowed).toBe(false);
    expect(P.canResolveCondition(actor(["buyer"]), c, "waived").allowed).toBe(false);
    expect(P.canResolveCondition(actor(["seller_counsel"]), c, "waived").allowed).toBe(true);
  });
  it("buyer side handles FX; counsel edit settlement", () => {
    expect(P.canRequestFx(actor(["seller"])).allowed).toBe(false);
    expect(P.canAcceptFx(actor(["buyer_broker"])).allowed).toBe(false);
    expect(P.canEditSettlement(actor(["buyer_broker"])).allowed).toBe(false);
    expect(P.canEditSettlement(actor(["buyer_counsel"])).allowed).toBe(true);
  });
});
