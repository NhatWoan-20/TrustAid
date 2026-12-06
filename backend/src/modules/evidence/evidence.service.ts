import crypto from "crypto";
import { keccak256, toBytes } from "viem";
import { computeKeccakMerkleRoot, hashSortedPair } from "../../lib/merkle";

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "application/pdf"];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

export interface EvidenceUploadInput {
  mimetype: string;
  size: number;
  buffer: Buffer;
  docType: string;
  createdBy: string;
}

export function processEvidenceUpload(input: EvidenceUploadInput) {
  if (!ALLOWED_MIME_TYPES.includes(input.mimetype)) {
    throw new Error("Invalid MIME type. Allowed: JPEG, PNG, PDF");
  }

  if (input.size > MAX_FILE_SIZE) {
    throw new Error("File size exceeds 10MB limit");
  }

  // Compute sha256 and keccak256 hashes
  const sha256Hash = crypto.createHash("sha256").update(input.buffer).digest("hex");
  const keccakHash = keccak256(toBytes(input.buffer));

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
