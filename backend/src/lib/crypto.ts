import crypto from "crypto";

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalJson).join(",") + "]";
  }
  const obj = value as Record<string, unknown>;
  const sortedKeys = Object.keys(obj)
    .filter((key) => obj[key] !== undefined)
    .sort();
  const pairs = sortedKeys.map((key) => JSON.stringify(key) + ":" + canonicalJson(obj[key]));
  return "{" + pairs.join(",") + "}";
}

export interface EncryptedPiiResult {
  piiEnc: Buffer;
  piiNonce: Buffer;
  piiTag: Buffer;
  dekWrapped: Buffer;
  kekId: string;
}

export function encryptPii(piiData: object, kek: Buffer, kekId = "kek-1"): EncryptedPiiResult {
  const jsonStr = canonicalJson(piiData);
  const dek = crypto.randomBytes(32);

  // Encrypt DEK with KEK (AES-256-GCM)
  const dekNonce = crypto.randomBytes(12);
  const dekCipher = crypto.createCipheriv("aes-256-gcm", kek, dekNonce);
  const dekEncrypted = Buffer.concat([dekCipher.update(dek), dekCipher.final()]);
  const dekTag = dekCipher.getAuthTag();
  const dekWrapped = Buffer.concat([dekNonce, dekTag, dekEncrypted]);

  // Encrypt PII with DEK (AES-256-GCM)
  const piiNonce = crypto.randomBytes(12);
  const piiCipher = crypto.createCipheriv("aes-256-gcm", dek, piiNonce);
  const piiEnc = Buffer.concat([piiCipher.update(jsonStr, "utf8"), piiCipher.final()]);
  const piiTag = piiCipher.getAuthTag();

  return {
    piiEnc,
    piiNonce,
    piiTag,
    dekWrapped,
    kekId,
  };
}

export function decryptPii(encrypted: EncryptedPiiResult, kek: Buffer): object {
  // Unwrap DEK
  const dekNonce = encrypted.dekWrapped.subarray(0, 12);
  const dekTag = encrypted.dekWrapped.subarray(12, 28);
  const dekEncrypted = encrypted.dekWrapped.subarray(28);

  const dekDecipher = crypto.createDecipheriv("aes-256-gcm", kek, dekNonce);
  dekDecipher.setAuthTag(dekTag);
  const dek = Buffer.concat([dekDecipher.update(dekEncrypted), dekDecipher.final()]);

  // Decrypt PII
  const piiDecipher = crypto.createDecipheriv("aes-256-gcm", dek, encrypted.piiNonce);
  piiDecipher.setAuthTag(encrypted.piiTag);
  const piiJson = Buffer.concat([
    piiDecipher.update(encrypted.piiEnc),
    piiDecipher.final(),
  ]).toString("utf8");

  return JSON.parse(piiJson);
}

// Sealed box using RSA-OAEP for auditor
export function createAuditorSealedBox(
  data: object,
  publicKey: crypto.PublicKeyInput | crypto.KeyObject,
): Buffer {
  const jsonStr = canonicalJson(data);
  return crypto.publicEncrypt(
    {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      key: publicKey as any,
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: "sha256",
    },
    Buffer.from(jsonStr, "utf8"),
  );
}

export function openAuditorSealedBox(
  sealed: Buffer,
  privateKey: crypto.PrivateKeyInput | crypto.KeyObject,
): object {
  const decrypted = crypto.privateDecrypt(
    {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      key: privateKey as any,
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: "sha256",
    },
    sealed,
  );
  return JSON.parse(decrypted.toString("utf8"));
}
