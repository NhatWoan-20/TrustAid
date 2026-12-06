import crypto from "crypto";
import { keccak256, toBytes } from "viem";
import { computeKeccakMerkleRoot } from "../../lib/merkle";

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "application/pdf"];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

export interface EvidenceUploadInput {
  mimetype: string;
  size: number;
  buffer: Buffer;
  docType: string;
  createdBy: string;
}

function validateMagicBytes(buffer: Buffer, mimetype: string): boolean {
  if (buffer.length < 4) return false;
  if (mimetype === "application/pdf") {
    // %PDF -> 0x25 0x50 0x44 0x46
    return buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46;
  }
  if (mimetype === "image/png") {
    // 89 50 4E 47
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mimetype === "image/jpeg") {
    // FF D8 FF
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  return false;
}

export function processEvidenceUpload(input: EvidenceUploadInput) {
  if (!ALLOWED_MIME_TYPES.includes(input.mimetype)) {
    throw new Error("Invalid MIME type. Allowed: JPEG, PNG, PDF");
  }

  if (input.buffer.length > MAX_FILE_SIZE || input.size > MAX_FILE_SIZE) {
    throw new Error("File size exceeds 10MB limit");
  }

  if (!validateMagicBytes(input.buffer, input.mimetype)) {
    throw new Error("File signature (magic bytes) does not match declared MIME type");
  }

  if (!/^[a-zA-Z0-9_-]+$/.test(input.docType)) {
    throw new Error("Invalid document type characters");
  }

  // Compute sha256 and keccak256 hashes
  const sha256Hash = crypto.createHash("sha256").update(input.buffer).digest("hex");
  const keccakHash = keccak256(input.buffer);

  const randomFilename = `${crypto.randomBytes(16).toString("hex")}-${input.docType}`;
  const leafHash = keccak256(toBytes(`${sha256Hash}:${keccakHash}`));

  return {
    storageKey: `evidence/${randomFilename}`,
    fileHash: `0x${sha256Hash}`,
    keccakHash,
    leafHash,
    docType: input.docType,
    createdBy: input.createdBy,
  };
}

export function computeEvidenceRoot(evidenceLeafHashes: `0x${string}`[]): `0x${string}` {
  return computeKeccakMerkleRoot(evidenceLeafHashes);
}
