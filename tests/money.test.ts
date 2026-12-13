/**
 * Unit tests for money handling and fee rules.
 * Run: npm test
 */
import { formatPKR, parseAmountToMinor, toMinor, toRupees } from "../src/lib/utils";
import { LIMITS, transferFeeMinor } from "../src/lib/banking-lite";

describe("PKR money handling (integer minor units)", () => {
  it("converts rupees to paisa without floating point drift", () => {
    expect(toMinor(19.99)).toBe(1999n);
    expect(toMinor(0.1)).toBe(10n);
    expect(toRupees(1999n)).toBe(19.99);
  });

  it("parses user input safely", () => {
    expect(parseAmountToMinor("1,250.50")).toBe(125050n);
    expect(parseAmountToMinor("100")).toBe(10000n);
    expect(parseAmountToMinor("10.5")).toBe(1050n);
    expect(parseAmountToMinor("abc")).toBe(0n);
    expect(parseAmountToMinor("1.999")).toBe(199n);
  });

  it("formats PKR for display", () => {
    expect(formatPKR(125050n)).toBe("PKR 1,250.50");
    expect(formatPKR("250000")).toBe("PKR 2,500.00");
  });

  it("keeps transfer fee rules consistent", () => {
    expect(transferFeeMinor("WALLET")).toBe(0n);
    expect(transferFeeMinor("BANK")).toBe(LIMITS.bankFeeMinor);
    expect(LIMITS.otpThresholdMinor).toBe(5_000_000n);
  });
});
