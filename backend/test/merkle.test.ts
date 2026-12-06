import { describe, it, expect } from "vitest";
import { PoseidonMerkleTree, computeKeccakMerkleRoot, hashSortedPair } from "../src/lib/merkle";
import { poseidonHash } from "@relief/shared";

describe("Phase 3 Step 3: Merkle Trees (Poseidon & Keccak Sorted-Pair)", () => {
  it("computes Poseidon Merkle proof correctly", async () => {
    const tree = new PoseidonMerkleTree(4);
    const leaf0 = await poseidonHash([100n, 200n]);
    const leaf1 = await poseidonHash([300n, 400n]);

    await tree.insert(0, leaf0);
    await tree.insert(1, leaf1);

    const proof = await tree.getProof(0);
    expect(proof.root).toBeDefined();
    expect(proof.pathElements.length).toBe(4);
  });

  it("computes Keccak sorted-pair Merkle root matching OZ standard", () => {
    const l1 = "0x0000000000000000000000000000000000000000000000000000000000000001" as const;
    const l2 = "0x0000000000000000000000000000000000000000000000000000000000000002" as const;

    const root = computeKeccakMerkleRoot([l1, l2]);
    expect(root).toBeDefined();
    expect(root.startsWith("0x")).toBe(true);

    const manualHash = hashSortedPair(l1, l2);
    expect(root).toBe(manualHash);
  });
});
