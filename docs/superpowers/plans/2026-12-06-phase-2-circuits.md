# Phase 2 — Circuit, JS Reference, Trusted Setup & On-chain Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement Phase 2 ZK components: JS reference (Poseidon, Merkle tree D=16, nullifier, witness input generation), Circom circuit `eligible_disbursement.circom`, automated trusted setup build script, comprehensive negative and positive tests (≥10 negative tests), integration with relief vault on-chain verifier, and benchmark reporting.

**Architecture:** Following `docs/03-privacy-and-zkp.md` and `prompts/phase-2-circuits.md`, we start with JS reference implementation and differential testing, then write the Circom circuit, execute the ptau & groth16 setup script, export verifier to Solidity and test both circuit and on-chain proposal execution with ZK proofs.

**Tech Stack:** Circom 2.1.x, snarkjs (Groth16, BN254), circomlibjs (Poseidon), Hardhat + ethers v6, Vitest, TypeScript.

**Spec:** `docs/03-privacy-and-zkp.md`, `docs/04-threat-model.md`, `prompts/phase-2-circuits.md`.

## Global Constraints

- TypeScript `strict: true`, no `any` without comment.
- Numbers/amounts stored as bigint or string.
- Public input order strictly fixed: `[root, nullifierHash, campaignId, roundId, amount, payout, evidenceRootF]`.
- No Co-Author trailers in git commits.
- Write detailed report in `reports/phase-2-circuits.md`.

## Review Focus

1. **Negative test coverage:** 10 distinct negative test cases covering invalid root, wrong nullifier, amount > cap, invalid Merkle path bits, leaf not in tree, salt tampering, payout tampering after proof generation, campaign/round mismatch, amount >= 2^64, cap >= 2^64.
2. **On-chain rejection on payout modification:** Verifying that modifying payout or evidenceRoot after proof generation results in `InvalidProof` or revert on-chain.
3. **Nullifier reuse protection:** Ensuring duplicate nullifier submission triggers `NullifierUsed` revert.

---

### Task 1: JavaScript Reference Implementation & Differential Tests

**Files:**

- Create: `packages/shared/src/zk.ts`
- Create: `packages/shared/test/zk.test.ts`
- Modify: `packages/shared/src/index.ts`

**Interfaces:**

- Produces: `computeIdSecret`, `computeLeaf`, `computeNullifier`, `generateMerkleProof`, `generateWitnessInputs`

- [ ] **Step 1: Write failing test in `packages/shared/test/zk.test.ts`**

```ts
import { describe, expect, it } from "vitest";
import { computeIdSecret, computeLeaf, computeNullifier, generateMerkleProof } from "../src/zk.js";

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
  });
});
```

- [ ] **Step 2: Run test to verify failure**
      Run: `npm -w packages/shared run test`
      Expected: FAIL because `zk.ts` functions are not defined.

- [ ] **Step 3: Implement `packages/shared/src/zk.ts` and export in `packages/shared/src/index.ts`**
      Implement Poseidon helpers using `circomlibjs`, Merkle tree building with depth 16, nullifier computation, and input generator.

- [ ] **Step 4: Run test to verify success**
      Run: `npm -w packages/shared run test`
      Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/shared/src/zk.ts packages/shared/test/zk.test.ts packages/shared/src/index.ts
git commit -m "feat(shared): add ZK JS reference implementation (Poseidon, Merkle, nullifier)"
```

---

### Task 2: Circom Circuit Implementation (`eligible_disbursement.circom`)

**Files:**

- Create: `circuits/circom/eligible_disbursement.circom`
- Test: `circuits/test/circuit.test.ts`

**Interfaces:**

- Consumes: `packages/shared/src/zk.ts` helpers
- Produces: Compiled r1cs & wasm artefacts

- [ ] **Step 1: Write circuit test in `circuits/test/circuit.test.ts`**

```ts
import { describe, expect, it } from "vitest";
import path from "node:path";
import { wasm as wasmTester } from "circom_tester";
import {
  generateWitnessInputs,
  computeIdSecret,
  computeLeaf,
  computeNullifier,
  generateMerkleProof,
} from "@relief/shared";

describe("EligibleDisbursement Circuit", () => {
  it("compiles and passes valid witness", async () => {
    const circuit = await wasmTester(
      path.join(__dirname, "../circom/eligible_disbursement.circom"),
    );

    const cccd = 123456789012n;
    const salt = 123456n;
    const cap = 10000000n;
    const region = 1n;
    const amount = 5000000n;
    const campaignId = 1n;
    const roundId = 1n;
    const payout = 111n;
    const evidenceRootF = 222n;

    const idSecret = await computeIdSecret(cccd, salt);
    const leaf = await computeLeaf(idSecret, cap, region);
    const nullifierHash = await computeNullifier(idSecret, campaignId, roundId);
    const merkle = await generateMerkleProof([leaf, 0n, 0n, 0n], 0, 16);

    const witness = await circuit.calculateWitness({
      root: merkle.root.toString(),
      nullifierHash: nullifierHash.toString(),
      campaignId: campaignId.toString(),
      roundId: roundId.toString(),
      amount: amount.toString(),
      payout: payout.toString(),
      evidenceRootF: evidenceRootF.toString(),
      cccdField: cccd.toString(),
      salt: salt.toString(),
      entitlementCap: cap.toString(),
      regionCode: region.toString(),
      pathElements: merkle.pathElements.map((x) => x.toString()),
      pathIndices: merkle.pathIndices.map((x) => x.toString()),
    });

    await circuit.checkConstraints(witness);
  });
});
```

- [ ] **Step 2: Implement `circuits/circom/eligible_disbursement.circom`**
      Write the complete Circom circuit implementing Merkle proof verification, nullifier check, capacity range/less-than check, and public signal binding.

- [ ] **Step 3: Run test to verify success**
      Run: `npm -w circuits run test`
      Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add circuits/circom/eligible_disbursement.circom circuits/test/circuit.test.ts
git commit -m "feat(circuits): implement eligible_disbursement.circom and witness test"
```

---

### Task 3: Automated Trusted Setup & Build Pipeline

**Files:**

- Modify: `circuits/scripts/build-circuit.sh`
- Create: `circuits/CEREMONY.md`

- [ ] **Step 1: Implement `circuits/scripts/build-circuit.sh`**
      Script handling circom compilation, powers of tau download/generation, groth16 setup, multi-contribution simulation, beacon, zkey verification, Solidity verifier export to `contracts/contracts/zk/EligibilityVerifier.sol`, and wasm/zkey export to `web/public/zk/`.

- [ ] **Step 2: Run build script**
      Run: `npm -w circuits run build`
      Expected: SUCCESS, generating verifier contract and browser assets.

- [ ] **Step 3: Commit**

```bash
git add circuits/scripts/build-circuit.sh circuits/CEREMONY.md contracts/contracts/zk/EligibilityVerifier.sol
git commit -m "feat(circuits): implement automated trusted setup build script and Solidity verifier"
```

---

### Task 4: Comprehensive Negative Tests & On-chain Verifier Integration

**Files:**

- Create: `circuits/test/negative.test.ts`
- Modify: `contracts/test/LayerC_zk.test.ts` (or create `contracts/test/zk_integration.test.ts`)

- [ ] **Step 1: Implement 10 negative tests in `circuits/test/negative.test.ts`**
      Testing all 10 failure cases:

1. Wrong root
2. Wrong nullifier hash
3. Amount > cap
4. Path index not 0 or 1
5. Leaf not in tree
6. Salt tampering
7. Payout tampering after proof generation
8. Campaign/Round mismatch
9. Amount >= 2^64
10. Cap >= 2^64

- [ ] **Step 2: Implement on-chain integration tests**
      Verify `ReliefVault` integration with `EligibilityVerifier.sol`, verifying valid proofs pass, tampered proofs revert with `InvalidProof`, and duplicate nullifiers revert with `NullifierUsed`.

- [ ] **Step 3: Run all circuit and contract tests**
      Run: `npm run lint && npm run typecheck && npm -w circuits run test && npm -w contracts run test`
      Expected: ALL PASS.

- [ ] **Step 4: Commit**

```bash
git add circuits/test/negative.test.ts contracts/test/
git commit -m "test(zk): add 10 negative circuit tests and on-chain verifier integration tests"
```

---

### Task 5: Documentation & Report Generation

**Files:**

- Create: `reports/phase-2-circuits.md`
- Create: `docs/adr/0002-zk-benchmark.md`

- [ ] **Step 1: Write Phase 2 report and benchmark ADR**
      Document circuit design, JS reference, trusted setup ceremony, negative test suite results, and prover/gas benchmark results.

- [ ] **Step 2: Commit and push/final verification**

```bash
git add reports/phase-2-circuits.md docs/adr/0002-zk-benchmark.md
git commit -m "docs: add Phase 2 circuit report and ZK benchmark ADR"
```
