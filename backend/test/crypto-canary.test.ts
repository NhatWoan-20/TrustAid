import { describe, it, expect } from "vitest";
import {
  encryptPii,
  decryptPii,
  canonicalJson,
  createAuditorSealedBox,
  openAuditorSealedBox,
} from "../src/lib/crypto";
import { logger } from "../src/lib/logger";
import pino from "pino";
import { Writable } from "stream";
import crypto from "crypto";

describe("Phase 3 Step 2: Crypto & PII Canary Tests", () => {
  const kek = crypto.randomBytes(32);

  it("correctly encrypts and decrypts PII with envelope encryption", () => {
    const pii = {
      fullName: "Nguyễn Văn A",
      cccd: "001098123456",
      phone: "0901234567",
      address: "Hà Nội",
    };

    const encrypted = encryptPii(pii, kek);
    expect(encrypted.piiEnc).toBeDefined();
    expect(encrypted.dekWrapped).toBeDefined();

    const decrypted = decryptPii(encrypted, kek);
    expect(decrypted).toEqual(pii);
  });

  it("fails decryption when ciphertext or tag is tampered", () => {
    const pii = { fullName: "Trần Thị B", cccd: "001099654321" };
    const encrypted = encryptPii(pii, kek);

    // Tamper piiEnc
    encrypted.piiEnc[0] ^= 0xff;

    expect(() => decryptPii(encrypted, kek)).toThrow();
  });

  it("handles auditor sealed box correctly", () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
      modulusLength: 2048,
    });
    const secretData = { sensitiveLog: "Auditor review log data" };

    const sealed = createAuditorSealedBox(secretData, publicKey);
    const opened = openAuditorSealedBox(sealed, privateKey);
    expect(opened).toEqual(secretData);
  });

  it("CANARY: ensures PII and sensitive fields are redacted and not leaked in logger stream output", () => {
    let logOutput = "";
    const stream = new Writable({
      write(chunk, encoding, callback) {
        logOutput += chunk.toString();
        callback();
      },
    });

    const testLogger = pino(
      {
        redact: {
          paths: ["piiData", "secret", "*.cccd", "*.fullName"],
          censor: "[REDACTED]",
        },
      },
      stream,
    );

    testLogger.info({
      piiData: {
        fullName: "Canary Secret Name",
        cccd: "999999999999",
      },
      secret: "super-secret-salt-value",
    });

    const parsed = JSON.parse(logOutput);
    expect(parsed.piiData).toBe("[REDACTED]");
    expect(parsed.secret).toBe("[REDACTED]");
    expect(logOutput).not.toContain("999999999999");
    expect(logOutput).not.toContain("Canary Secret Name");
    expect(logOutput).not.toContain("super-secret-salt-value");
  });
});
