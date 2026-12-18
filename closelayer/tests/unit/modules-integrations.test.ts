import { describe, expect, it } from "vitest";
import { convertMinor } from "@/core/money";
import { ASSET_MODULES, getAssetModule, getTemplate } from "@/modules/assets/registry";
import { getIntegrations, listProviders } from "@/integrations/registry";
import { signPartnerPayload, verifyPartnerSignature } from "@/integrations/webhook";
import { MemoryRateLimiter } from "@/server/security/rate-limit";
import { assertSafeObjectPath, sniffFile } from "@/server/storage";

describe("asset-class modules", () => {
  it("cover all configured asset classes with templates", () => {
    expect(Object.keys(ASSET_MODULES).sort()).toEqual(["aircraft", "commercial_equipment", "fine_art", "jewelry", "precious_metals", "real_estate", "vehicle", "yacht"]);
    for (const m of Object.values(ASSET_MODULES)) {
      expect(m.templates.length).toBeGreaterThan(0);
      for (const t of m.templates) {
        const codes = t.conditions.map((c) => c.code);
        expect(new Set(codes).size).toBe(codes.length);
        expect(codes).toContain("buyer.kyb");
        expect(codes).toContain("funding.balance");
        expect(codes).toContain("funding.payment_details");
        for (const c of t.conditions) expect(c.code).toMatch(/^[a-z0-9_.]{2,64}$/);
      }
    }
  });
  it("validate asset-specific identifiers", () => {
    const y = getAssetModule("yacht");
    expect(y.identifierSchema.safeParse({ imo_number: "9900019", hull_identification: "BWW-62" }).success).toBe(true);
    expect(y.identifierSchema.safeParse({ imo_number: "12", hull_identification: "BWW-62" }).success).toBe(false);
    expect(getAssetModule("vehicle").identifierSchema.safeParse({ vin: "WP0ZZZ99ZTS392124" }).success).toBe(true);
    expect(getAssetModule("vehicle").identifierSchema.safeParse({ vin: "<script>" }).success).toBe(false);
    expect(() => getTemplate("nope")).toThrow();
  });
});

describe("partner adapters", () => {
  it("are mock-only and fail closed otherwise", () => {
    expect(listProviders().every((p) => p.mode === "mock")).toBe(true);
    const prev = process.env.INTEGRATIONS_MODE;
    process.env.INTEGRATIONS_MODE = "live";
    expect(() => getIntegrations()).toThrow(/not supported/);
    process.env.INTEGRATIONS_MODE = prev;
  });
  it("expose no money-moving, wallet or custody methods", () => {
    const forbidden = /transfer|payout|release(?!Status)|withdraw|send|wallet|privateKey|instruct/i;
    for (const p of listProviders()) {
      for (const key of Object.keys(p)) if (typeof (p as unknown as Record<string, unknown>)[key] === "function") expect(key).not.toMatch(forbidden);
    }
  });
  it("produces exact, internally consistent FX quotes", async () => {
    const q = await getIntegrations().fx.getIndicativeQuote({ sellCurrency: "SGD", buyCurrency: "EUR", buyAmountMinor: 2_256_670_000 });
    expect(q.rate).toMatch(/^\d+\.\d{10}$/);
    expect(q.sellAmountMinor).toBe(convertMinor(2_256_670_000, q.rate, "EUR", "SGD"));
    expect(q.simulated).toBe(true);
  });
  it("verifies webhook signatures with replay window", () => {
    const secret = "s".repeat(40); const ts = String(Math.floor(Date.now() / 1000)); const body = '{"a":1}';
    const sig = signPartnerPayload(secret, ts, body);
    expect(verifyPartnerSignature(secret, ts, body, sig)).toBe(true);
    expect(verifyPartnerSignature(secret, ts, body + " ", sig)).toBe(false);
    expect(verifyPartnerSignature("x".repeat(40), ts, body, sig)).toBe(false);
    expect(verifyPartnerSignature(secret, String(Number(ts) - 3600), body, signPartnerPayload(secret, String(Number(ts) - 3600), body))).toBe(false);
  });
});

describe("security utilities", () => {
  it("rate limiter enforces a sliding window", () => {
    let t = 0;
    const l = new MemoryRateLimiter({ limit: 2, windowMs: 1000 }, () => t);
    expect(l.consume("k").allowed).toBe(true);
    expect(l.consume("k").allowed).toBe(true);
    expect(l.consume("k").allowed).toBe(false);
    expect(l.consume("other").allowed).toBe(true);
    t = 1001;
    expect(l.consume("k").allowed).toBe(true);
  });
  it("sniffs uploads by content, not by name", () => {
    expect(sniffFile(new TextEncoder().encode("%PDF-1.4 ..."), "application/pdf")?.ext).toBe("pdf");
    expect(sniffFile(new TextEncoder().encode("<html>"), "application/pdf")).toBeNull();
    expect(sniffFile(new TextEncoder().encode("%PDF-1.4"), "image/png")).toBeNull();
  });
  it("rejects storage path traversal", () => {
    expect(() => assertSafeObjectPath("../../etc/passwd")).toThrow();
    expect(() => assertSafeObjectPath(`tx/${"a".repeat(36)}/../x.pdf`)).toThrow();
  });
});
