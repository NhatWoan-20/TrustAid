import { describe, it, expect } from "vitest";
import { generateProofJob } from "../src/modules/prover/prover.service";

describe("Phase 3 Step 8: Prover Worker & Limit Checks", () => {
  it("generates proof job successfully when within cap", async () => {
    const input = {
      cccd: "123456789",
      salt: "987654321",
      entitlementCap: "10000000",
      regionCode: "1",
      campaignId: "1",
      roundId: "1",
      amount: "5000000",
      payout: "12345",
      evidenceRoot: "67890",
      leaves: ["123", "456"],
      leafIndex: 0,
    };

    const result = await generateProofJob(input);
    expect(result.proof).toBeDefined();
    expect(result.publicSignals.length).toBe(7);
  });

  it("rejects proof job when amount exceeds cap", async () => {
    const input = {
      cccd: "123456789",
      salt: "987654321",
      entitlementCap: "1000000",
      regionCode: "1",
      campaignId: "1",
      roundId: "1",
      amount: "5000000", // exceeds cap
      payout: "12345",
      evidenceRoot: "67890",
      leaves: ["123", "456"],
      leafIndex: 0,
    };

    await expect(generateProofJob(input)).rejects.toThrow(/Amount exceeds entitlement cap/);
  });
});
