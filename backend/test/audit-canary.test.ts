import { describe, it, expect } from "vitest";
import { computeAuditHash, verifyAuditChain } from "../src/modules/audit/audit.service";
import fs from "fs";
import path from "path";

describe("Phase 3 Step 10 & 11: Audit Log Chain, Canary Tests & Public Separation", () => {
  it("verifies valid audit log hash-chain correctly", async () => {
    const prev1 = "0x0000000000000000000000000000000000000000000000000000000000000000";
    const hash1 = computeAuditHash(prev1, "0xAdmin1", "CREATE_CAMPAIGN", "c-1", { name: "Relief" });
    const hash2 = computeAuditHash(hash1, "0xAdmin1", "APPROVE_PROPOSAL", "p-1", { tier: 1 });

    const logs = [
      {
        seq: 1n,
        actor: "0xAdmin1",
        action: "CREATE_CAMPAIGN",
        subjectRef: "c-1",
        metaJson: { name: "Relief" },
        prevHash: prev1,
        hash: hash1,
      },
      {
        seq: 2n,
        actor: "0xAdmin1",
        action: "APPROVE_PROPOSAL",
        subjectRef: "p-1",
        metaJson: { tier: 1 },
        prevHash: hash1,
        hash: hash2,
      },
    ];

    const result = await verifyAuditChain(logs);
    expect(result.valid).toBe(true);
    expect(result.checkedCount).toBe(2);
  });

  it("detects tampering in audit log chain", async () => {
    const prev1 = "0x0000000000000000000000000000000000000000000000000000000000000000";
    const hash1 = computeAuditHash(prev1, "0xAdmin1", "CREATE_CAMPAIGN", "c-1", { name: "Relief" });

    const logs = [
      {
        seq: 1n,
        actor: "0xAdmin1",
        action: "CREATE_CAMPAIGN",
        subjectRef: "c-1",
        metaJson: { name: "Tampered" }, // tampered meta
        prevHash: prev1,
        hash: hash1, // hash doesn't match tampered meta
      },
    ];

    const result = await verifyAuditChain(logs);
    expect(result.valid).toBe(false);
  });

  it("CANARY: ensures public routes file does not import P2 sensitive tables or PII models", () => {
    const publicRoutesPath = path.join(__dirname, "../src/modules/public/public.routes.ts");
    const content = fs.readFileSync(publicRoutesPath, "utf-8");

    expect(content).not.toContain("Beneficiary");
    expect(content).not.toContain("AuditLog");
    expect(content).not.toContain("prisma");
    expect(content).not.toContain("cccd");
    expect(content).not.toContain("pii");
  });
});
