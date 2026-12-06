import { describe, expect, it } from "vitest";
import {
  computeIdSecret,
  computeLeaf,
  computeNullifier,
  generateMerkleProof,
  generateWitnessInputs,
} from "../src/zk.js";

describe("ZK JS Reference", () => {
  it("computes poseidon hash correctly and builds merkle tree", async () => {
    const cccd = 123456789012n;
    const salt = 999n;
    const idSecret = await computeIdSecret(cccd, salt);
    expect(idSecret).toBeTypeOf("bigint");

    const leaf = await computeLeaf(idSecret, 5000000n, 1n);
    expect(leaf).toBeTypeOf("bigint");

    const nullifier = await computeNullifier(idSecret, 1n, 1n);
    expect(nullifier).toBeTypeOf("bigint");

    const leaves = [leaf, 2n, 3n, 4n];
    const proof = await generateMerkleProof(leaves, 0, 16);
    expect(proof.root).toBeTypeOf("bigint");
    expect(proof.pathElements.length).toBe(16);
    expect(proof.pathIndices.length).toBe(16);

    const inputs = await generateWitnessInputs({
      cccd,
      salt,
      entitlementCap: 5000000n,
      regionCode: 1n,
      campaignId: 1n,
      roundId: 1n,
      amount: 1000000n,
      payout: 123456789n,
      evidenceRoot: 789n,
      leaves,
      leafIndex: 0,
      depth: 16,
    });

    expect(inputs.root).toBe(proof.root.toString());
    expect(inputs.nullifierHash).toBe(nullifier.toString());
    expect(inputs.amount).toBe("1000000");
  });
});
