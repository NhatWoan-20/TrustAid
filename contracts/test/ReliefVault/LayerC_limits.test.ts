import { expect } from "chai";
import hre from "hardhat";

/**
 * Layer C: Limits (SR-06)
 *
 * Kiểm tra hạn mức được enforce tại execute(DISBURSE):
 *  - category cap: categorySpent[campaign][category] + amount ≤ categoryCap
 *  - campaign budget: campaignSpent[campaign] + amount ≤ campaign.budget
 *  - daily rolling: dailySpent[day] + amount ≤ dailyLimit
 *
 * Các hàm cấu hình `setCategoryCap` / `setDailyLimit` chỉ DEFAULT_ADMIN_ROLE gọi được.
 * Execute(DISBURSE) cần Groth16 proof hợp lệ ⇒ dùng MockGroth16Verifier (luôn trả true).
 */
describe("ReliefVault - Layer C: Limits (SR-06)", function () {
  let vault: any;
  let mockVND: any;
  let registry: any;
  let ethers: any;
  let owner: any;
  let proposer: any;
  let signers: any[];

  beforeEach(async function () {
    const network = await hre.network.create();
    ethers = network.ethers;
    signers = await ethers.getSigners();
    owner = signers[0];
    proposer = signers[6];

    const MockVND = await ethers.getContractFactory("MockVND");
    mockVND = await MockVND.deploy(); // nonce 0

    // Dự đoán địa chỉ vault (MockVND=0, Registry=1, Verifier=2, Vault=3)
    const predictedVaultAddress = ethers.getCreateAddress({
      from: owner.address,
      nonce: 3,
    });

    const BeneficiaryRegistry = await ethers.getContractFactory("BeneficiaryRegistry");
    registry = await BeneficiaryRegistry.deploy(predictedVaultAddress); // nonce 1

    const MockGroth16Verifier = await ethers.getContractFactory("MockGroth16Verifier");
    const verifier = await MockGroth16Verifier.deploy(); // nonce 2

    const ReliefVault = await ethers.getContractFactory("ReliefVault");
    vault = await ReliefVault.deploy(
      [
        signers[1].address,
        signers[2].address,
        signers[3].address,
        signers[4].address,
        signers[5].address,
      ],
      [1, 2, 3, 4, 5],
      [signers[7].address],
      [signers[8].address],
      await mockVND.getAddress(),
      await registry.getAddress(),
      await verifier.getAddress(),
      0, // profile = demo
    ); // nonce 3 ✓

    const PROPOSER_ROLE = await vault.PROPOSER_ROLE();
    await vault.grantRole(PROPOSER_ROLE, proposer.address);

    await vault
      .connect(owner)
      .createCampaign(1, await mockVND.getAddress(), 1_000_000n, "ipfs://campaign1");

    // Default category cap is unbounded until SET_LIMITS sets it
    await vault.connect(owner).setCategoryCap(1, 1, 2n ** 256n - 1n);

    // Fund campaign
    await mockVND.testMint(owner.address, 2_000_000n);
    await mockVND.approve(await vault.getAddress(), 2_000_000n);
    await vault.donate(1, 1_500_000n, ethers.ZeroHash);

    // Set registry root version 1 via SET_REGISTRY_ROOT proposal so DISBURSE passes isRootValid
    const rootPayload = ethers.AbiCoder.defaultAbiCoder().encode(
      ["uint32", "bytes32"],
      [1, ethers.id("root1")],
    );
    await vault.connect(proposer).createProposal(1, rootPayload, ethers.ZeroHash, "ipfs://root1");
    for (let i = 1; i <= 5; i++) {
      await vault.connect(signers[i]).approve(1);
    }
    await vault.queue(1);
    await ethers.provider.send("evm_increaseTime", [130]);
    await ethers.provider.send("evm_mine");
    await vault.execute(1);
  });

  function disbursePayload(
    token: string,
    amount: bigint,
    categoryId = 1,
    nullifierHash = ethers.ZeroHash,
  ): Promise<string> {
    return ethers.AbiCoder.defaultAbiCoder().encode(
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
        token,
        amount,
        signers[9].address,
        categoryId,
        1,
        1,
        nullifierHash,
        [0n, 0n],
        [
          [0n, 0n],
          [0n, 0n],
        ],
        [0n, 0n],
      ],
    );
  }

  async function prepareDisburse(
    amount: bigint,
    categoryId = 1,
    nullifierHash = ethers.ZeroHash,
  ): Promise<bigint> {
    const payload = await disbursePayload(
      await mockVND.getAddress(),
      amount,
      categoryId,
      nullifierHash,
    );
    await vault.connect(proposer).createProposal(0, payload, ethers.ZeroHash, "ipfs://pd");
    const id = await vault.proposalCount();
    for (let i = 1; i <= 5; i++) {
      await vault.connect(signers[i]).approve(id);
    }
    await vault.queue(id);
    await ethers.provider.send("evm_increaseTime", [70]);
    await ethers.provider.send("evm_mine");
    return id;
  }

  describe("Category cap", function () {
    it("accepts first disburse within cap, reverts second that exceeds cap", async function () {
      await vault.connect(owner).setCategoryCap(1, 1, 500_000n);

      await vault.execute(await prepareDisburse(300_000n, 1, ethers.id("nullifier1")));

      // 300k + 300k = 600k > 500k cap
      await expect(
        vault.execute(await prepareDisburse(300_000n, 1, ethers.id("nullifier2"))),
      ).to.be.revertedWithCustomError(vault, "OverCategoryCap");
    });

    it("allows spending in another category up to its own cap", async function () {
      await vault.connect(owner).setCategoryCap(1, 1, 300_000n);
      await vault.connect(owner).setCategoryCap(1, 2, 300_000n);

      await vault.execute(await prepareDisburse(300_000n, 1, ethers.id("nullifier3")));
      await vault.execute(await prepareDisburse(300_000n, 2, ethers.id("nullifier4")));
    });

    it("default category cap is unbounded (type uint256 max)", async function () {
      // 150_000n = tier 1 (60s delay), 70s wait is enough
      await vault.execute(await prepareDisburse(150_000n, 1, ethers.id("nullifier5")));
    });
  });

  describe("Campaign budget", function () {
    it("reverts when reserved + amount exceeds campaign budget", async function () {
      // campaign budget = 1_000_000; already have 1_500_000 balance
      await vault.execute(await prepareDisburse(600_000n, 1, ethers.id("nullifier6")));

      // 600k + 500k = 1_100_000 > 1_000_000 budget
      await expect(
        vault.execute(await prepareDisburse(500_000n, 1, ethers.id("nullifier7"))),
      ).to.be.revertedWithCustomError(vault, "OverBudget");
    });
  });

  describe("Daily rolling limit", function () {
    it("reverts when same-day spending exceeds daily limit", async function () {
      await vault.connect(owner).setDailyLimit(500_000n);

      await vault.execute(await prepareDisburse(300_000n, 1, ethers.id("nullifier8")));

      // 300k + 300k = 600k > 500k daily limit; campaignSpent 600k < 1M budget so budget doesn't fire first
      await expect(
        vault.execute(await prepareDisburse(300_000n, 1, ethers.id("nullifier9"))),
      ).to.be.revertedWithCustomError(vault, "OverDailyLimit");
    });

    it("allows spending again in the next UTC day (rolling window)", async function () {
      await vault.connect(owner).setDailyLimit(500_000n);

      await vault.execute(await prepareDisburse(300_000n, 1, ethers.id("nullifier10")));

      // Advance to next UTC day
      await ethers.provider.send("evm_increaseTime", [86400 + 1]);
      await ethers.provider.send("evm_mine");

      await vault.execute(await prepareDisburse(300_000n, 1, ethers.id("nullifier11")));
    });
  });
});
