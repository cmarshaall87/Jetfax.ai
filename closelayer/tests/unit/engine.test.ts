import { describe, expect, it } from "vitest";
import { approvalsComplete, evaluateApprovals } from "@/core/engine/approvals";
import { conditionEligibility } from "@/core/engine/conditions";
import { fromDatabaseError } from "@/core/engine/errors";
import { evaluateReadiness } from "@/core/engine/readiness";
import { computeSettlement } from "@/core/engine/settlement";
import { isTransitionAllowed, TRANSITIONS } from "@/core/engine/states";
import { TX_STATUSES } from "@/core/types";
import { allApprovals, approval, cond, demoFee, demoSchedule, item, tx } from "./fixtures";

describe("state machine", () => {
  it("allows only the defined lifecycle edges", () => {
    expect(isTransitionAllowed("active", "ready_to_close")).toBe(true);
    expect(isTransitionAllowed("active", "authorized")).toBe(false);
    expect(isTransitionAllowed("draft", "closed")).toBe(false);
    expect(isTransitionAllowed("settlement_confirmed", "active")).toBe(false);
    expect(TRANSITIONS.closed).toHaveLength(0);
    expect(TRANSITIONS.cancelled).toHaveLength(0);
  });
  it("every status has an entry and no self-loops", () => {
    for (const s of TX_STATUSES) {
      expect(TRANSITIONS[s]).toBeDefined();
      expect(TRANSITIONS[s]).not.toContain(s);
    }
  });
});

describe("approvals and staleness", () => {
  it("is complete only when all four slots are approved at the current epoch", () => {
    expect(approvalsComplete(allApprovals(3), 3)).toBe(true);
    expect(approvalsComplete(allApprovals(3).slice(0, 3), 3)).toBe(false);
  });
  it("treats approvals from an earlier epoch as stale", () => {
    const slots = evaluateApprovals(allApprovals(2), 3);
    expect(slots.every((s) => s.state === "stale")).toBe(true);
    expect(approvalsComplete(allApprovals(2), 3)).toBe(false);
  });
  it("a later revoke at the same epoch defeats an approval", () => {
    const recs = [...allApprovals(3), approval("release_consent", "seller", 3, "revoke", "2026-02-01T00:00:00Z")];
    const s = evaluateApprovals(recs, 3).find((x) => x.key === "release_consent:seller")!;
    expect(s.state).toBe("revoked");
    expect(approvalsComplete(recs, 3)).toBe(false);
  });
  it("re-approval after revoke counts again", () => {
    const recs = [...allApprovals(3), approval("release_consent", "seller", 3, "revoke", "2026-02-01T00:00:00Z"), approval("release_consent", "seller", 3, "approve", "2026-02-02T00:00:00Z")];
    expect(approvalsComplete(recs, 3)).toBe(true);
  });
});

describe("closing conditions", () => {
  const ctx = { verifications: [], funding: [], documents: [] };
  it("blocks evidence-backed conditions without a document", () => {
    expect(conditionEligibility(cond({ requiresEvidence: true }), ctx).eligible).toBe(false);
  });
  it("blocks verification-backed conditions until verified and unexpired", () => {
    const c = cond({ linkedVerificationId: "v1" });
    const v = { id: "v1", transactionId: "t1", subjectOrgId: "o", subjectOrgName: "", kind: "kyb" as const, provider: "m", status: "verified" as const,
      providerReference: "r", summary: "", amountMinor: null, currency: null, verifiedAt: null, expiresAt: "2020-01-01T00:00:00Z", createdAt: "" };
    expect(conditionEligibility(c, { ...ctx, verifications: [v] }).blockers.join()).toMatch(/expired/);
    expect(conditionEligibility(c, { ...ctx, verifications: [{ ...v, expiresAt: null }] }).eligible).toBe(true);
    expect(conditionEligibility(c, { ...ctx, verifications: [{ ...v, status: "in_review", expiresAt: null }] }).eligible).toBe(false);
  });
  it("blocks funding-backed conditions until the partner confirms", () => {
    const c = cond({ linkedFundingKind: "deposit" });
    expect(conditionEligibility(c, ctx).eligible).toBe(false);
    const f = { id: "f", transactionId: "t1", provider: "p", kind: "deposit" as const, status: "confirmed" as const, amountMinor: 1, currency: "EUR", providerReference: "r", approvalEpoch: null, confirmedAt: null, createdAt: "" };
    expect(conditionEligibility(c, { ...ctx, funding: [f] }).eligible).toBe(true);
    expect(conditionEligibility(c, { ...ctx, funding: [{ ...f, status: "pending" }] }).eligible).toBe(false);
  });
});

describe("settlement schedule", () => {
  it("balances the demo closing statement exactly", () => {
    const s = computeSettlement(tx(), demoSchedule(), demoFee());
    expect(s.issues).toEqual([]);
    expect(s.buyer.dueAtClosing).toBe(2_256_670_000);
    expect(s.seller.netProceeds).toBe(1_906_500_000);
    expect(s.sources).toBe(s.uses);
    expect(s.disbursements[0]!.category).toBe("lien_discharge");
    expect(s.disbursements.at(-1)!.category).toBe("net_proceeds");
  });
  it("flags price, deposit and currency mismatches", () => {
    const items = demoSchedule().map((i) => (i.category === "deposit_credit" ? { ...i, amountMinor: 1 } : i));
    expect(computeSettlement(tx(), items).issues.join()).toMatch(/Deposit credit/);
    expect(computeSettlement(tx({ priceMinor: 1 }), demoSchedule()).issues.join()).toMatch(/agreed price/);
    expect(computeSettlement(tx(), [...demoSchedule(), { ...item("buyer", "debit", "tax", 1), currency: "USD" }]).issues.join()).toMatch(/USD/);
  });
  it("pays the closing fee from the consenting broker's commission without changing buyer cost or seller net", () => {
    const without = computeSettlement(tx(), demoSchedule());
    expect(without.issues.join()).toMatch(/not yet consented/);
    const s = computeSettlement(tx(), demoSchedule(), demoFee());
    expect(s.buyer.dueAtClosing).toBe(without.buyer.dueAtClosing);
    expect(s.seller.netProceeds).toBe(without.seller.netProceeds);
    const fee = s.disbursements.find((d) => d.category === "closing_fee")!;
    expect(fee.amountMinor).toBe(199_900);
    expect(s.disbursements.find((d) => d.itemId === "seller-commission-125000000")!.amountMinor).toBe(125_000_000 - 199_900);
    expect(s.closingFee).toMatchObject({ feeMinor: 199_900, brokerNetMinor: 125_000_000 - 199_900 });
    // total disbursed is unchanged: the fee is carved out of the commission, not added
    const total = (x: typeof s) => x.disbursements.reduce((a, d) => a + d.amountMinor, 0);
    expect(total(s)).toBe(total(without));
  });
  it("flags a removed source line, a wrong fee amount and a fee larger than the commission", () => {
    expect(computeSettlement(tx(), demoSchedule(), demoFee({ itemId: null })).issues.join()).toMatch(/removed/);
    expect(computeSettlement(tx(), demoSchedule(), demoFee({ feeMinor: 100 })).issues.join()).toMatch(/published fee/);
    const small = demoSchedule().map((i) => (i.id === "seller-commission-125000000" ? { ...i, amountMinor: 1_000 } : i));
    expect(computeSettlement(tx(), small, demoFee()).issues.join()).toMatch(/exceeds the commission/);
  });
  it("does not require a deducted fee in currencies that are invoiced instead", () => {
    const sgd = demoSchedule().map((i) => ({ ...i, currency: "SGD" }));
    expect(computeSettlement(tx({ currency: "SGD" }), sgd).issues).toEqual([]);
  });
  it("flags seller deductions exceeding proceeds", () => {
    const items = [...demoSchedule(), item("seller", "debit", "lien_discharge", 3_000_000_000)];
    expect(computeSettlement(tx(), items).issues.join()).toMatch(/exceed/);
  });
});

describe("readiness gates", () => {
  const base = { transaction: tx(), approvals: [], verifications: [], funding: [], documents: [], schedule: { id: "s", transactionId: "t1", currency: "EUR", scheduledClosingAt: null, closingLocation: "", notes: "", items: demoSchedule(), fee: demoFee() } };
  it("cannot mark ready while required conditions are missing", () => {
    const r = evaluateReadiness({ ...base, conditions: [cond(), cond({ id: "c2", required: false })] });
    expect(r.gates.markReady.ok).toBe(false);
    expect(r.outstanding).toHaveLength(1);
  });
  it("optional or waived conditions do not block", () => {
    const r = evaluateReadiness({ ...base, conditions: [cond({ status: "waived" }), cond({ id: "c2", required: false })] });
    expect(r.gates.markReady.ok).toBe(true);
  });
  it("cannot authorize with stale approvals", () => {
    const r = evaluateReadiness({ ...base, transaction: tx({ status: "ready_to_close" }), conditions: [cond({ status: "satisfied" })], approvals: allApprovals(2) });
    expect(r.gates.authorize.ok).toBe(false);
    expect(r.staleApprovals).toBe(4);
    const ok = evaluateReadiness({ ...base, transaction: tx({ status: "ready_to_close" }), conditions: [cond({ status: "satisfied" })], approvals: allApprovals(3) });
    expect(ok.gates.authorize.ok).toBe(true);
  });
});

describe("database error mapping", () => {
  it("maps custom SQLSTATEs to domain codes", () => {
    expect(fromDatabaseError({ code: "CL001", message: "x" })?.code).toBe("CONDITIONS_OUTSTANDING");
    expect(fromDatabaseError({ code: "CL002", message: "x" })?.code).toBe("APPROVALS_INCOMPLETE");
    expect(fromDatabaseError({ code: "42501", message: "new row violates row-level security policy" })?.message).not.toMatch(/row-level/);
    expect(fromDatabaseError({ code: "XX000" })).toBeUndefined();
  });
});

import { closingTracker, nextStepsFor } from "@/core/engine/tracker";

describe("closing tracker (simple status for buyers and sellers)", () => {
  const conds = [
    cond({ id: "k1", code: "buyer.kyb", status: "satisfied" }), cond({ id: "k2", code: "seller.kyb", status: "satisfied" }),
    cond({ id: "p", code: "funding.payment_details", status: "open", responsiblePartyRole: "buyer_counsel" }),
    cond({ id: "s", code: "inspection.survey", category: "inspection", status: "open", responsiblePartyRole: "buyer", requiresEvidence: true }),
  ];
  it("marks completed steps and exactly one current step", () => {
    const steps = closingTracker({ transaction: tx(), conditions: conds, documents: [], funding: [], approvals: [] });
    expect(steps.filter((s) => s.state === "current")).toHaveLength(1);
    expect(steps.find((s) => s.key === "verified")!.state).toBe("complete");
    expect(steps.find((s) => s.key === "agreement")!.state).toBe("current");
    expect(steps.at(-1)!.key).toBe("settled");
  });
  it("never shows settlement complete before the partner confirms", () => {
    const steps = closingTracker({ transaction: tx({ status: "authorized" }), conditions: conds, documents: [], funding: [], approvals: allApprovals(3) });
    expect(steps.find((s) => s.key === "approved")!.state).toBe("complete");
    expect(steps.find((s) => s.key === "settled")!.state).not.toBe("complete");
  });
  it("lists only the buyer's own actions as next steps", () => {
    expect(nextStepsFor(["buyer"], { transaction: tx(), conditions: conds, approvals: [] }).map((s) => s.key)).toEqual(["c:s"]);
    expect(nextStepsFor(["seller"], { transaction: tx(), conditions: conds, approvals: [] })).toEqual([]);
    const ready = nextStepsFor(["seller"], { transaction: tx({ status: "ready_to_close" }), conditions: [], approvals: [] });
    expect(ready.map((s) => s.href)).toEqual(["settlement"]);
    expect(nextStepsFor(["seller"], { transaction: tx({ status: "ready_to_close" }), conditions: [], approvals: allApprovals(3) })).toEqual([]);
  });
});
