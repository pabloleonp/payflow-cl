import { describe, it, expect } from "vitest";
import { formatChileanRut, validateChileanRut } from "@/lib/format";
import { calculateChileanVat, generateBuyOrder } from "@/lib/orders";

describe("Chilean Domain Utilities", () => {
  it("validates Chilean RUT with Módulo 11 (digits, 0, and K)", () => {
    expect(validateChileanRut("18.452.919-K")).toBe(true);
    expect(validateChileanRut("18.452.913-0")).toBe(true);
    expect(validateChileanRut("12.345.678-5")).toBe(true);
    expect(validateChileanRut("18452919k")).toBe(true);
    expect(validateChileanRut("18.452.919-1")).toBe(false);
    expect(validateChileanRut("123")).toBe(false);
  });

  it("formats Chilean RUT cleanly", () => {
    expect(formatChileanRut("18452919k")).toBe("18.452.919-K");
  });

  it("generates Transbank-compliant buy_order <= 26 chars", () => {
    for (let i = 0; i < 20; i++) {
      const bo = generateBuyOrder();
      expect(bo.length).toBeLessThanOrEqual(26);
      expect(bo).toMatch(/^PF\d{6}-[0-9A-F]{8}$/);
    }
  });

  it("splits 19% Chilean VAT preserving exact integer CLP total", () => {
    const { subtotalClp, taxClp, totalClp } = calculateChileanVat(119990);
    expect(subtotalClp + taxClp).toBe(totalClp);
    expect(Number.isInteger(subtotalClp)).toBe(true);
    expect(Number.isInteger(taxClp)).toBe(true);
  });
});
