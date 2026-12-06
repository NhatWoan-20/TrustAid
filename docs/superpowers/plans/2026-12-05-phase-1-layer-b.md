# Phase 1 Layer B Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement BeneficiaryRegistry, campaign management, donation tracking with MockVND, proposal lifecycle (creation, multi-sig approval with `proposerCannotApprove`, tier-based quorum and timelock queue/execute, cancellation, expiration, auditor flagging, guardian veto), and EIP-712 off-chain approvals (`approveBySig`).

**Architecture:** We add `BeneficiaryRegistry.sol` and extend `ReliefVault.sol` with structs and logic for campaigns, donations, proposals, tiers, and timelocks, following OpenZeppelin 5.x standards and Solidity ^0.8.24.

**Tech Stack:** Solidity ^0.8.24, Hardhat 3, ethers v6, TypeScript, OpenZeppelin Contracts 5.x.

**Spec:** `docs/02-smart-contracts.md`

## Global Constraints

- Solidity ^0.8.24, Hardhat + TypeScript, OpenZeppelin Contracts 5.x, ethers v6.
- No upgradeable proxy patterns.
- TypeScript `strict: true`, strict input validation, `bigint`/string for amounts (MockVND decimals = 0).
- Coverage ≥ 90% line / 85% branch, Slither clean High.

## Review Focus

1. **Nullifier Double-Spend:** Ensure each nullifierHash can only be executed once (Invariant I2).
2. **Quorum & Signer Set Version:** Ensure validApprovals count ignores removed signers and respects `signerSetVersion` updates.
3. **Internal Accounting Invariants:** Ensure `Σ executed + Σ reserved ≤ Σ donated` (I1) and Vault token balance ≥ internal accounting (I10).
4. **Proposer Cannot Approve:** Ensure a proposer cannot approve their own proposal (`proposerCannotApprove = true`).
5. **EIP-712 Replay Protection:** Ensure `approveBySig` validates full typed data payload, deadline, and cannot be replayed across contracts/chains or proposals.

---

### Task 1: BeneficiaryRegistry Contract

**Files:**

- Create: `contracts/contracts/core/BeneficiaryRegistry.sol`
- Test: `contracts/test/BeneficiaryRegistry.test.ts`

**Interfaces:**

- Produces: `BeneficiaryRegistry(address vault)` contract with `setRegistryRoot(uint32 version, bytes32 root)`, `revokeRegistryRoot(uint32 version)`, `isRootValid(uint32 version, bytes32 root)`, `registryRoots(uint32 version)`, `registryRevoked(uint32 version)`.

- [ ] **Step 1: Write the failing test in `contracts/test/BeneficiaryRegistry.test.ts`**

```typescript
import { expect } from "chai";
import hre from "hardhat";

describe("BeneficiaryRegistry", function () {
  let registry: any;
  let vault: any;
  let owner: any;
  let nonVault: any;

  beforeEach(async function () {
    const { ethers } = await hre.network.create();
    const signers = await ethers.getSigners();
    owner = signers[0];
    vault = signers[1];
    nonVault = signers[2];

    const BeneficiaryRegistry = await ethers.getContractFactory("BeneficiaryRegistry");
    registry = await BeneficiaryRegistry.deploy(vault.address);
  });

  it("should allow vault to set and revoke registry root", async function () {
    const root = "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef";
    const registryVault = registry.connect(vault);

    await registryVault.setRegistryRoot(1, root);
    expect(await registry.registryRoots(1)).to.equal(root);
    expect(await registry.isRootValid(1, root)).to.be.true;

    await registryVault.revokeRegistryRoot(1);
    expect(await registry.registryRevoked(1)).to.be.true;
    expect(await registry.isRootValid(1, root)).to.be.false;
  });

  it("should revert when non-vault tries to set root", async function () {
    const root = "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef";
    await expect(registry.connect(nonVault).setRegistryRoot(1, root)).to.be.revertedWith(
      "NotVault",
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx hardhat test contracts/test/BeneficiaryRegistry.test.ts`
Expected: FAIL with contract not found or compilation error

- [ ] **Step 3: Implement `BeneficiaryRegistry.sol`**

Create `contracts/contracts/core/BeneficiaryRegistry.sol` with state mappings, `vault` address set in constructor, `setRegistryRoot`, `revokeRegistryRoot`, and `isRootValid`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx hardhat test contracts/test/BeneficiaryRegistry.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add contracts/contracts/core/BeneficiaryRegistry.sol contracts/test/BeneficiaryRegistry.test.ts
git commit -m "feat(contracts): add BeneficiaryRegistry and tests"
```

---

### Task 2: ReliefVault Campaigns & Donations

**Files:**

- Modify: `contracts/contracts/core/ReliefVault.sol`
- Test: `contracts/test/ReliefVault/LayerB_donations.test.ts`

**Interfaces:**

- Consumes: `BeneficiaryRegistry` address, `MockVND` address.
- Produces: `createCampaign(...)`, `donate(uint32 campaignId, uint256 amount, bytes32 donorCommitment)`, campaign tracking, internal balances (Invariants I1, I10).

- [ ] **Step 1: Write the failing test in `contracts/test/ReliefVault/LayerB_donations.test.ts`**

```typescript
import { expect } from "chai";
import hre from "hardhat";

describe("ReliefVault - Layer B: Campaigns & Donations", function () {
  let vault: any;
  let mockVND: any;
  let registry: any;
  let owner: any;
  let donor: any;

  beforeEach(async function () {
    const { ethers } = await hre.network.create();
    const signers = await ethers.getSigners();
    owner = signers[0];
    donor = signers[1];

    const MockVND = await ethers.getContractFactory("MockVND");
    mockVND = await MockVND.deploy();

    const BeneficiaryRegistry = await ethers.getContractFactory("BeneficiaryRegistry");
    registry = await BeneficiaryRegistry.deploy(owner.address);

    const ReliefVault = await ethers.getContractFactory("ReliefVault");
    vault = await ReliefVault.deploy(
      [signers[1].address, signers[2].address],
      [1, 2],
      [signers[4].address],
      [signers[5].address],
      await mockVND.getAddress(),
      await registry.getAddress(),
    );

    // Give donor tokens and approve vault
    await mockVND.testMint(donor.address, 10_000_000n);
    await mockVND.connect(donor).approve(await vault.getAddress(), 10_000_000n);
  });

  it("should create campaign and allow donations updating internal balances", async function () {
    await vault.createCampaign(1, await mockVND.getAddress(), 5_000_000n, "ipfs://campaign1");

    await vault
      .connect(donor)
      .donate(1, 1_000_000n, "0x0000000000000000000000000000000000000000000000000000000000000000");

    expect(await vault.campaignBalance(1)).to.equal(1_000_000n);
    expect(await vault.totalDonated()).to.equal(1_000_000n);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx hardhat test contracts/test/ReliefVault/LayerB_donations.test.ts`
Expected: FAIL

- [ ] **Step 3: Update `ReliefVault.sol` with campaigns, registry reference, and donation logic**

Add `registry` reference, `Campaign` struct, `campaigns`, `campaignBalance`, `totalDonated`, `createCampaign`, and `donate` with `SafeERC20`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx hardhat test contracts/test/ReliefVault/LayerB_donations.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add contracts/contracts/core/ReliefVault.sol contracts/test/ReliefVault/LayerB_donations.test.ts
git commit -m "feat(contracts): add campaigns and donations to ReliefVault"
```

---

### Task 3: ReliefVault Proposals, Tiers, Quorum & Timelock

**Files:**

- Modify: `contracts/contracts/core/ReliefVault.sol`
- Test: `contracts/test/ReliefVault/LayerB_proposals.test.ts`

**Interfaces:**

- Produces: Proposal lifecycle (`createProposal`, `approve`, `revokeApproval`, `queue`, `execute`, `cancel`, `veto`, `flag`), tier calculation, quorum check, timelock queue/execute, `approveBySig` (EIP-712).

- [ ] **Step 1: Write the failing test in `contracts/test/ReliefVault/LayerB_proposals.test.ts`**

```typescript
import { expect } from "chai";
import hre from "hardhat";

describe("ReliefVault - Layer B: Proposals, Quorum & Timelock", function () {
  let vault: any;
  let mockVND: any;
  let registry: any;
  let signers: any;
  let proposer: any;
  let signer1: any;
  let signer2: any;
  let signer3: any;

  beforeEach(async function () {
    const { ethers } = await hre.network.create();
    signers = await ethers.getSigners();
    proposer = signers[6];
    signer1 = signers[1];
    signer2 = signers[2];
    signer3 = signers[3];

    const MockVND = await ethers.getContractFactory("MockVND");
    mockVND = await MockVND.deploy();

    const BeneficiaryRegistry = await ethers.getContractFactory("BeneficiaryRegistry");
    registry = await BeneficiaryRegistry.deploy(signers[0].address);

    const ReliefVault = await ethers.getContractFactory("ReliefVault");
    vault = await ReliefVault.deploy(
      [signer1.address, signer2.address, signer3.address, signers[4].address, signers[5].address],
      [1, 2, 3, 4, 5],
      [signers[7].address],
      [signers[8].address],
      await mockVND.getAddress(),
      await registry.getAddress(),
    );

    // Grant proposer role
    const PROPOSER_ROLE = await vault.PROPOSER_ROLE();
    await vault.grantRole(PROPOSER_ROLE, proposer.address);
  });

  it("should create proposal, collect approvals, queue and execute disburse", async function () {
    // Setup campaign and donation
    await vault.createCampaign(1, await mockVND.getAddress(), 100_000_000n, "ipfs://c1");
    await mockVND.testMint(await vault.getAddress(), 100_000_000n);

    // Create proposal (DISBURSE)
    const payload = ethers.AbiCoder.defaultAbiCoder().encode(
      [
        "uint32",
        "address",
        "uint256",
        "address",
        "uint8",
        "uint32",
        "uint32",
        "bytes32",
        "uint256[2]",
        "uint256[2][2]",
        "uint256[2]",
      ],
      [
        1,
        await mockVND.getAddress(),
        100_000n,
        signers[9].address,
        1,
        1,
        1,
        ethers.ZeroHash,
        [0, 0],
        [
          [0, 0],
          [0, 0],
        ],
        [0, 0],
      ],
    );

    await vault.connect(proposer).createProposal(
      0, // DISBURSE
      payload,
      ethers.ZeroHash,
      "ipfs://p1",
    );

    // Approve by signer1, signer2, signer3 (Tier 1 requires 3/5)
    await vault.connect(signer1).approve(1);
    await vault.connect(signer2).approve(1);
    await vault.connect(signer3).approve(1);

    expect(await vault.validApprovals(1)).to.equal(3n);

    // Queue proposal
    await vault.queue(1);

    // Fast forward time for demo profile (MIN_DELAY = 60s)
    await hre.network.provider.send("evm_increaseTime", [70]);
    await hre.network.provider.send("evm_mine");

    // Execute proposal
    await vault.execute(1);
    expect(await vault.campaignBalance(1)).to.equal(99_900_000n);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx hardhat test contracts/test/ReliefVault/LayerB_proposals.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement proposal structs, lifecycle state machine, tiers, quorum, timelock, and `approveBySig` in `ReliefVault.sol`**

Add `Proposal`, `ProposalType`, proposal storage, approval tracking, tier rules, queue, execute, cancel, veto, flag, and `approveBySig` using EIP-712 and `SignatureChecker`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx hardhat test contracts/test/ReliefVault/LayerB_proposals.test.ts`
Expected: PASS

- [ ] **Step 5: Run full test suite and coverage**

Run: `npx hardhat test`
Expected: ALL TESTS PASS

- [ ] **Step 6: Commit**

```bash
git add contracts/contracts/core/ReliefVault.sol contracts/test/ReliefVault/LayerB_proposals.test.ts
git commit -m "feat(contracts): implement full proposal lifecycle, quorum, tiers, timelock and EIP-712 approveBySig"
```
