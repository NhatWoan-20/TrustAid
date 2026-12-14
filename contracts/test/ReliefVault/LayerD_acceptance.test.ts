import { expect } from "chai";
import hre from "hardhat";

/**
 * Layer D: Kịch bản acceptance docs/02 (P1)
 *
 * 3/5 duyệt 100tr → queue thành công + execute thành công
 * 3/5 duyệt 900tr → QuorumNotMet (tier 2 yêu cầu 4/5)
 *
 * Dùng MockGroth16Verifier (luôn trả true) để tập trung vào logic quorum/tiers,
 * không phụ thuộc vào Groth16 proof hợp lệ.
 */
describe("ReliefVault - Layer D: Acceptance (P1)", function () {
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

    expect(await vault.getAddress()).to.equal(predictedVaultAddress);

    const PROPOSER_ROLE = await vault.PROPOSER_ROLE();
    await vault.grantRole(PROPOSER_ROLE, proposer.address);

    await vault
      .connect(owner)
      .createCampaign(1, await mockVND.getAddress(), 200_000_000n, "ipfs://campaign1");

    // Default category cap is unbounded until SET_LIMITS sets it
    await vault.connect(owner).setCategoryCap(1, 1, 2n ** 256n - 1n);

    // Fund campaign with enough balance to cover 100tr disburse
    await mockVND.testMint(owner.address, 200_000_000n);
    await mockVND.approve(await vault.getAddress(), 200_000_000n);
    await vault.donate(1, 200_000_000n, ethers.ZeroHash);

    // Set registry root version 1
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

  async function disbursePayload(amount: bigint, nullifierHash = ethers.ZeroHash): Promise<string> {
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
        await mockVND.getAddress(),
        amount,
        signers[9].address,
        1,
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

  async function prepareDisburse(amount: bigint, nullifierHash = ethers.ZeroHash): Promise<bigint> {
    const payload = await disbursePayload(amount, nullifierHash);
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

  it("3/5 duyệt 100tr (tier 1) → queue + execute thành công", async function () {
    const id = await prepareDisburse(100_000_000n, ethers.id("acc-100tr"));

    // Tier 1: amount ≤ 200tr, threshold 3/5, delay 60s. Đã approve đủ 3.
    await expect(vault.execute(id)).to.emit(vault, "Executed");

    expect(await vault.campaignSpent(1)).to.equal(100_000_000n);
    const prop = await vault.proposals(id);
    expect(prop.status).to.equal(2n); // Executed
  });

  it("3/5 duyệt 900tr (tier 2) → QuorumNotMet khi queue (cần 4/5)", async function () {
    const payload = await disbursePayload(900_000_000n, ethers.id("acc-900tr"));
    await vault.connect(proposer).createProposal(0, payload, ethers.ZeroHash, "ipfs://pd2");
    const id = await vault.proposalCount();

    // Chỉ 3/5 duyệt (tier 2 yêu cầu 4/5)
    for (let i = 1; i <= 3; i++) {
      await vault.connect(signers[i]).approve(id);
    }

    await expect(vault.queue(id)).to.be.revertedWith("QuorumNotMet");
  });
});
