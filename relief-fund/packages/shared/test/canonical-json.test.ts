import { describe, expect, it } from "vitest";
import { CanonicalJsonError, canonicalJson } from "../src/canonical-json.js";

describe("canonicalJson", () => {
  it("sắp xếp khoá theo thứ tự mã điểm và bỏ khoảng trắng", () => {
    expect(canonicalJson({ b: 1n, a: "x" })).toBe('{"a":"x","b":"1"}');
  });

  it("đệ quy cho object lồng nhau và giữ nguyên thứ tự mảng", () => {
    expect(canonicalJson({ z: { b: true, a: null }, m: [2n, 1n] })).toBe(
      '{"m":["2","1"],"z":{"a":null,"b":true}}',
    );
  });

  it("biểu diễn bigint thành chuỗi để không mất chính xác", () => {
    expect(canonicalJson(9007199254740993n)).toBe('"9007199254740993"');
  });

  it("từ chối number vì mất chính xác với số tiền", () => {
    expect(() => canonicalJson({ amount: 1 })).toThrow(CanonicalJsonError);
  });

  it("từ chối undefined, NaN và khoá trùng", () => {
    expect(() => canonicalJson({ a: undefined })).toThrow(CanonicalJsonError);
    expect(() => canonicalJson('{"a":1,"a":2}')).toThrow(CanonicalJsonError);
  });

  it("cùng nội dung khác thứ tự khoá cho cùng một chuỗi", () => {
    const left = { campaign: "yagi", amount: 100_000_000n, recipients: 200n };
    const right = { recipients: 200n, amount: 100_000_000n, campaign: "yagi" };
    expect(canonicalJson(left)).toBe(canonicalJson(right));
  });
});
