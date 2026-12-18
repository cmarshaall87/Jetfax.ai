import { describe, expect, it } from "vitest";
import { currencyExposure } from "@/core/fx-exposure";
import { bpsOfAmount, feeFor } from "@/core/pricing";
import { safeNext } from "@/lib/safe-next";
import { getIntegrations, listProviders } from "@/integrations/registry";
import { getAssetModule } from "@/modules/assets/registry";

describe("currency exposure (illustrative)", () => {
  it("reproduces the €25m / USD buyer example exactly", () => {
    const r = currencyExposure({ priceMinor: 2_500_000_000, priceCurrency: "EUR", fundingCurrency: "USD", depositBps: 1000, initialRate: "1.10", closingRate: "1.15" });
    expect(r.balanceMinor).toBe(2_250_000_000);       // €22,500,000
    expect(r.originalCostMinor).toBe(2_475_000_000);  // $24,750,000
    expect(r.closingCostMinor).toBe(2_587_500_000);   // $25,875,000
    expect(r.differenceMinor).toBe(112_500_000);      // $1,125,000
    expect(r.differenceBps).toBe(454);
  });
  it("reports a saving when the rate moves in the buyer's favour", () => {
    const r = currencyExposure({ priceMinor: 100_000_00, priceCurrency: "EUR", fundingCurrency: "USD", depositBps: 0, initialRate: "1.10", closingRate: "1.05" });
    expect(r.differenceMinor).toBe(-500_000);
  });
  it("rejects invalid input", () => {
    const base = { priceMinor: 1_000_00, priceCurrency: "EUR", fundingCurrency: "USD", depositBps: 0, initialRate: "1.1", closingRate: "1.2" };
    expect(() => currencyExposure({ ...base, initialRate: "-1" })).toThrow();
    expect(() => currencyExposure({ ...base, closingRate: "0" })).toThrow();
    expect(() => currencyExposure({ ...base, depositBps: 10_001 })).toThrow();
    expect(() => currencyExposure({ ...base, fundingCurrency: "BTC" })).toThrow();
  });
});

describe("fiat-only partner architecture", () => {
  it("has no cryptocurrency, stablecoin, wallet or blockchain providers", () => {
    for (const p of listProviders()) {
      expect(`${p.category} ${p.vendor} ${p.key} ${p.capabilities.join(" ")}`).not.toMatch(/crypto|stablecoin|wallet|blockchain|token|circle|bridge|chainalysis/i);
    }
    expect(Object.keys(getIntegrations()).sort()).toEqual(["billing", "brokerageSystems", "escrow", "fx", "identity", "protection", "signatures"]);
  });
  it("labels named institutions as candidates, never as confirmed partners", () => {
    for (const p of listProviders()) expect(["candidate", "generic"]).toContain(p.partnerStatus);
    expect(getIntegrations().escrow.alternatives?.map((a) => a.vendor)).toEqual(["Ocorian", "Jaffa & Co", "ZEDRA"]);
    expect(getIntegrations().fx.alternatives?.map((a) => a.vendor)).toEqual(["Moneycorp"]);
  });
  it("protection options are always indicative and never bound", async () => {
    const q = await getIntegrations().protection.getIndicativeOptions({ transactionRef: "T", assetClass: "yacht", amountMinor: 1, currency: "EUR" });
    expect(q.options.length).toBeGreaterThan(0);
    for (const o of q.options) {
      expect(o.status).toBe("indicative_not_bound");
      expect(o.requiresWrittenConfirmation.length).toBeGreaterThan(0);
    }
    expect(q.disclaimer).toMatch(/never be described as insured without written/);
    // The escrow provider's own cover is distinguished from cover for the principals.
    expect(new Set(q.options.map((o) => o.insured)).has("escrow_provider")).toBe(true);
  });
  it("payment-details verification never carries bank details", async () => {
    const ev = await getIntegrations().escrow.verifyPaymentDetailsChannel({ transactionRef: "T", subjectName: "Buyer" });
    expect(JSON.stringify(ev)).not.toMatch(/iban|swift|bic|account number|routing/i);
    expect(ev.simulated).toBe(true);
  });
  it("billing covers software only, with monthly and annual plans", () => {
    const b = getIntegrations().billing;
    expect(b.plans().find((p) => p.key === "starter")).toMatchObject({ name: "Independent", priceMinor: 0, currency: "USD" });
    expect(b.plans().find((p) => p.key === "professional")).toMatchObject({ priceMinor: 9_900, interval: "month" });
    expect(b.transactionFees().every((f) => f.professionalMinor <= f.independentMinor)).toBe(true);
  });
});

describe("asset classes", () => {
  it("include precious metals and jewelry with their own procedures", () => {
    expect(getAssetModule("precious_metals").identifierSchema.safeParse({ bar_list_ref: "BL-2026-0042" }).success).toBe(true);
    expect(getAssetModule("precious_metals").attributeSchema.safeParse({ metal: "bitcoin", fine_weight_oz: 10 }).success).toBe(false);
    expect(getAssetModule("jewelry").templates[0]!.conditions.map((c) => c.code)).toContain("inspection.lab_report");
    // bullion trades are typically fully funded at closing: no deposit condition
    expect(getAssetModule("precious_metals").templates[0]!.conditions.map((c) => c.code)).not.toContain("funding.deposit");
  });
  it("every template requires independent payment-details verification", () => {
    for (const cls of ["yacht", "aircraft", "real_estate", "fine_art", "vehicle", "commercial_equipment", "precious_metals", "jewelry"]) {
      for (const t of getAssetModule(cls).templates) {
        const c = t.conditions.find((x) => x.code === "funding.payment_details");
        expect(c, `${t.key}`).toMatchObject({ required: true, verification: { kind: "payment_details" } });
        expect(t.conditions.find((x) => x.code === "protection.written_confirmation")).toMatchObject({ required: false, requiresEvidence: true });
      }
    }
  });
});

describe("pricing for small and large deals (proposed)", () => {
  it("keeps a $100,000 boat affordable", () => {
    const { feeMinor } = feeFor(10_000_000);
    expect(feeMinor).toBe(14_900);                          // $149
    expect(bpsOfAmount(feeMinor, 10_000_000)).toBe(14);     // 0.14% of the price
    expect(bpsOfAmount(feeMinor, 1_000_000)).toBe(149);     // 1.49% of an illustrative 10% commission
  });
  it("scales by tier and plan, with cross-border deals on the international tier", () => {
    expect(feeFor(57_500_000).feeMinor).toBe(29_900);
    expect(feeFor(57_500_000, "professional").feeMinor).toBe(19_900);
    expect(feeFor(300_000_000).feeMinor).toBe(49_900);
    expect(feeFor(2_500_000_000).tier.key).toBe("international");
    expect(feeFor(10_000_000, "independent", true).feeMinor).toBe(99_900);
    expect(() => feeFor(0)).toThrow();
  });
});

describe("post-sign-in redirect", () => {
  it("allows only same-origin /app paths", () => {
    expect(safeNext("/app/invitations/0f8c?t=abc_DEF-123")).toBe("/app/invitations/0f8c?t=abc_DEF-123");
    for (const bad of ["https://evil.example", "//evil.example", "/app/../login", "/\\evil", "/apple", "/app//evil.example", "javascript:alert(1)", null, 42]) {
      expect(safeNext(bad)).toBe("/app");
    }
  });
});
