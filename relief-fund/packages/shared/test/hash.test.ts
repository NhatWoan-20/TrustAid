import { describe, expect, it } from "vitest";
import { keccak256 } from "viem";
import { contentHash } from "../src/hash.js";

describe("contentHash", () => {
  it("băm keccak256 của chuỗi canonical", () => {
    const value = { b: 2n, a: "relief" };
    expect(contentHash(value)).toBe(keccak256(new TextEncoder().encode('{"a":"relief","b":"2"}')));
  });

  it("không phụ thuộc thứ tự khoá", () => {
    expect(contentHash({ a: 1n, b: 2n })).toBe(contentHash({ b: 2n, a: 1n }));
  });

  it("phân biệt nội dung khác nhau", () => {
    expect(contentHash({ amount: 1n })).not.toBe(contentHash({ amount: 2n }));
  });
});
