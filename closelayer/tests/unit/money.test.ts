import { describe, expect, it } from "vitest";
import { bpsOf, convertMinor, divRoundHalfEven, formatMoney, parseMajorToMinor, sumMinor } from "@/core/money";

describe("money (exact minor-unit arithmetic)", () => {
  it("parses major-unit strings without floating point", () => {
    expect(parseMajorToMinor("25,000,000.00", "EUR")).toBe(2_500_000_000);
    expect(parseMajorToMinor("0.1", "EUR")).toBe(10);
    expect(parseMajorToMinor("1999", "JPY")).toBe(1999);
    expect(() => parseMajorToMinor("1.001", "EUR")).toThrow(/decimal places/);
    expect(() => parseMajorToMinor("-5", "EUR")).toThrow();
    expect(() => parseMajorToMinor("1e9", "EUR")).toThrow();
    expect(() => parseMajorToMinor("99999999999999999", "EUR")).toThrow(/too large/);
  });
  it("formats amounts", () => {
    expect(formatMoney(2_500_000_000, "EUR")).toBe("€25,000,000.00");
    expect(formatMoney(-250, "EUR")).toBe("−€2.50");
    expect(formatMoney(2_500_000_000, "EUR", { compact: true })).toBe("€25m");
  });
  it("rounds half to even", () => {
    expect(divRoundHalfEven(5n, 2n)).toBe(2n);
    expect(divRoundHalfEven(7n, 2n)).toBe(4n);
    expect(divRoundHalfEven(-5n, 2n)).toBe(-2n);
  });
  it("converts across currencies exactly", () => {
    // 22,500,000.00 EUR at 1 EUR = 1.4482 SGD -> 32,584,500.00 SGD
    expect(convertMinor(2_250_000_000, "1.4482", "EUR", "SGD")).toBe(3_258_450_000);
    // different exponents: 100.00 USD at 1 USD = 149.5 JPY -> 14950 JPY
    expect(convertMinor(10_000, "149.5", "USD", "JPY")).toBe(14_950);
    // 0.1 + 0.2 style traps do not occur
    expect(sumMinor([10, 20])).toBe(30);
    expect(bpsOf(2_500_000_000, 1000)).toBe(250_000_000);
  });
  it("rejects unsafe integers", () => {
    expect(() => sumMinor([Number.MAX_SAFE_INTEGER, 1])).toThrow();
    expect(() => sumMinor([0.5])).toThrow();
  });
});
