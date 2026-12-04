import { describe, expect, it } from "vitest";
import { amountSchema, evmAddressSchema } from "../src/schemas.js";

describe("amountSchema", () => {
  it("nhận chuỗi số nguyên không âm", () => {
    expect(amountSchema.parse("0")).toBe(0n);
    expect(amountSchema.parse("100000000")).toBe(100_000_000n);
  });

  it("từ chối số âm, số thập phân, số 0 đứng đầu và chuỗi rỗng", () => {
    for (const bad of ["-1", "1.5", "01", "", "1e2", " 1"]) {
      expect(amountSchema.safeParse(bad).success, bad).toBe(false);
    }
  });
});

describe("evmAddressSchema", () => {
  it("nhận địa chỉ 20 byte có checksum", () => {
    const address = "0x0000000000000000000000000000000000000001";
    expect(evmAddressSchema.parse(address)).toBe(address);
  });

  it("từ chối chuỗi không phải địa chỉ", () => {
    expect(evmAddressSchema.safeParse("0x1234").success).toBe(false);
    expect(evmAddressSchema.safeParse("not-an-address").success).toBe(false);
  });
});
