import { describe, it, expect } from "vitest";
import {
  processEvidenceUpload,
  computeEvidenceRoot,
} from "../src/modules/evidence/evidence.service";

describe("Phase 3 Step 7: Evidence Upload & Merkle Root", () => {
  it("processes valid evidence upload safely", () => {
    const dummyBuffer = Buffer.from("%PDF-1.4 fake pdf content");
    const result = processEvidenceUpload({
      mimetype: "application/pdf",
      size: dummyBuffer.length,
      buffer: dummyBuffer,
      docType: "invoice",
      createdBy: "0x1234...",
    });

    expect(result.fileHash).toBeDefined();
    expect(result.leafHash).toBeDefined();
    expect(result.storageKey).toContain("invoice");
  });

  it("rejects invalid MIME type or oversized files or invalid magic bytes", () => {
    const dummyBuffer = Buffer.from("bad content");
    expect(() =>
      processEvidenceUpload({
        mimetype: "application/x-msdownload",
        size: dummyBuffer.length,
        buffer: dummyBuffer,
        docType: "malware",
        createdBy: "0x1234...",
      }),
    ).toThrow(/Invalid MIME type/);

    // Invalid magic bytes for PDF
    expect(() =>
      processEvidenceUpload({
        mimetype: "application/pdf",
        size: dummyBuffer.length,
        buffer: dummyBuffer,
        docType: "invoice",
        createdBy: "0x1234...",
      }),
    ).toThrow(/File signature/);

    // Invalid docType characters
    const validPdfBuffer = Buffer.from("%PDF-1.4 valid");
    expect(() =>
      processEvidenceUpload({
        mimetype: "application/pdf",
        size: validPdfBuffer.length,
        buffer: validPdfBuffer,
        docType: "invoice/bad",
        createdBy: "0x1234...",
      }),
    ).toThrow(/Invalid document type/);
  });

  it("computes evidence root from leaf hashes", () => {
    const l1 = "0x0000000000000000000000000000000000000000000000000000000000000001" as const;
    const l2 = "0x0000000000000000000000000000000000000000000000000000000000000002" as const;
    const root = computeEvidenceRoot([l1, l2]);
    expect(root).toBeDefined();
    expect(root.startsWith("0x")).toBe(true);
  });
});
