import { afterEach, describe, expect, it } from "vitest";
import { EnvError, loadEnv } from "../src/lib/env.js";

const SECRET = "super-secret-value-do-not-leak-0123456789";

/** Bộ biến hợp lệ tối thiểu. */
function validEnv(): NodeJS.ProcessEnv {
  return {
    NODE_ENV: "test",
    DATABASE_URL: "postgresql://relief:relief@localhost:5432/relief",
    BACKEND_PORT: "4000",
    JWT_SECRET: SECRET,
    SIWE_DOMAIN: "localhost:3000",
    // 32 byte 0xab, base64.
    KEK_BASE64: Buffer.alloc(32, 0xab).toString("base64"),
    S3_ENDPOINT: "http://localhost:9000",
    S3_ACCESS_KEY: "minio",
    S3_SECRET_KEY: "minio12345",
    S3_BUCKET: "evidence",
    CHAIN_ID: "31337",
    RPC_URL: "http://127.0.0.1:8545",
  };
}

describe("loadEnv", () => {
  const previous = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = previous;
  });

  it("parse bộ biến hợp lệ và chuyển đúng kiểu", () => {
    const env = loadEnv(validEnv());
    expect(env.BACKEND_PORT).toBe(4000);
    expect(env.CHAIN_ID).toBe(31337);
    expect(env.KEK_BASE64).toHaveLength(44);
  });

  it("fail-fast khi thiếu biến bắt buộc", () => {
    const input = validEnv();
    delete input.DATABASE_URL;
    expect(() => loadEnv(input)).toThrow(EnvError);
  });

  it("từ chối KEK không đúng 32 byte", () => {
    const input = validEnv();
    input.KEK_BASE64 = Buffer.alloc(16).toString("base64");
    expect(() => loadEnv(input)).toThrow(/KEK_BASE64/);
  });

  it("từ chối cổng ngoài khoảng 1–65535", () => {
    const input = validEnv();
    input.BACKEND_PORT = "70000";
    expect(() => loadEnv(input)).toThrow(EnvError);
  });

  it("thông báo lỗi chỉ nêu tên biến, không lặp lại giá trị", () => {
    const input = validEnv();
    input.JWT_SECRET = "short";
    try {
      loadEnv(input);
      expect.fail("phải ném lỗi");
    } catch (error) {
      expect(error).toBeInstanceOf(EnvError);
      expect((error as Error).message).not.toContain(SECRET);
      expect((error as Error).message).not.toContain("short");
    }
  });
});
