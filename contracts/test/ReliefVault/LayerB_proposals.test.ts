import { expect } from "chai";
import hre from "hardhat";

describe("ReliefVault - Layer B: Proposals, Quorum & Timelock", function () {
  let vault: any;
  let mockVND: any;
  let registry: any;
  let signers: any;
  let owner: any;
  let proposer: any;
  let signer1: any;
  let signer2: any;
  let signer3: any;
  let guardian: any;
  let auditor: any;
  let ethers: any;

  beforeEach(async function () {
    const network = await hre.network.create();
    ethers = network.ethers;
    signers = await ethers.getSigners();
    owner = signers[0];
    signer1 = signers[1];
    signer2 = signers[2];
    signer3 = signers[3];
    guardian = signers[4];
    auditor = signers[5];
    proposer = signers[6];

    const MockVND = await ethers.getContractFactory("MockVND");
    mockVND = await MockVND.deploy();

    const Groth16Verifier = await ethers.getContractFactory("Groth16Verifier");
    const verifier = await Groth16Verifier.deploy();

    const nonce = await ethers.provider.getTransactionCount(owner.address);
    const predictedVaultAddress = ethers.getCreateAddress({
      from: owner.address,
      nonce: nonce + 1,
    });

    const BeneficiaryRegistry = await ethers.getContractFactory("BeneficiaryRegistry");
    registry = await BeneficiaryRegistry.deploy(predictedVaultAddress);

    const ReliefVault = await ethers.getContractFactory("ReliefVault");
    vault = await ReliefVault.deploy(
      [signer1.address, signer2.address, signer3.address, signers[7].address, signers[8].address],
      [1, 2, 3, 4, 5],
      [guardian.address],
      [auditor.address],
      await mockVND.getAddress(),
      await registry.getAddress(),
      await verifier.getAddress(),
      0, // profile = demo
    );

    expect(await vault.getAddress()).to.equal(predictedVaultAddress);

    const PROPOSER_ROLE = await vault.PROPOSER_ROLE();
    await vault.grantRole(PROPOSER_ROLE, proposer.address);
  });

  it("should enforce proposer cannot approve own proposal", async function () {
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
        [0n, 0n],
        [
          [0n, 0n],
          [0n, 0n],
        ],
        [0n, 0n],
      ],
    );

    // If proposer has signer role and tries to approve
    const SIGNER_ROLE = await vault.SIGNER_ROLE();
    await vault.grantRole(SIGNER_ROLE, proposer.address);

    await vault.connect(proposer).createProposal(0, payload, ethers.ZeroHash, "ipfs://p1");

    await expect(vault.connect(proposer).approve(1)).to.be.revertedWith("ProposerCannotApprove");
  });

  it("should collect approvals, queue, and execute registry root and disburse proposals", async function () {
    // 1. Set registry root via proposal (pType = 1: SET_REGISTRY_ROOT)
    const rootPayload = ethers.AbiCoder.defaultAbiCoder().encode(
      ["uint32", "bytes32"],
      [1, ethers.id("root1")],
    );
    await vault.connect(proposer).createProposal(1, rootPayload, ethers.ZeroHash, "ipfs://root1");

    await vault.connect(signer1).approve(1);
    await vault.connect(signer2).approve(1);
    await vault.connect(signer3).approve(1);
    await vault.connect(signers[7]).approve(1);
    await vault.queue(1);
    await ethers.provider.send("evm_increaseTime", [130]);
    await ethers.provider.send("evm_mine");
    await vault.execute(1);

    expect(await registry.registryRoots(1)).to.equal(ethers.id("root1"));

    // 2. Create campaign and fund it
    await vault.createCampaign(1, await mockVND.getAddress(), 1_000_000n, "ipfs://c1");
    await mockVND.testMint(owner.address, 1_000_000n);
    await mockVND.approve(await vault.getAddress(), 1_000_000n);
    await vault.donate(1, 100_000n, ethers.ZeroHash);

    // 3. Create disburse proposal (pType = 0: DISBURSE)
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
        [0n, 0n],
        [
          [0n, 0n],
          [0n, 0n],
        ],
        [0n, 0n],
      ],
    );

    await vault.connect(proposer).createProposal(0, payload, ethers.ZeroHash, "ipfs://p2");

    await vault.connect(signer1).approve(2);
    await vault.connect(signer2).approve(2);
    await vault.connect(signer3).approve(2);

    expect(await vault.validApprovals(2)).to.equal(3n);

    await vault.queue(2);
    const prop = await vault.proposals(2);
    expect(prop.status).to.equal(1n); // Queued

    // Fast forward time past delay (60s)
    await ethers.provider.send("evm_increaseTime", [70]);
    await ethers.provider.send("evm_mine");

    await expect(vault.execute(2)).to.be.revertedWith("InvalidProof");
  });

  it("should revoke an approval", async function () {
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
        [0n, 0n],
        [
          [0n, 0n],
          [0n, 0n],
        ],
        [0n, 0n],
      ],
    );

    await vault.connect(proposer).createProposal(0, payload, ethers.ZeroHash, "ipfs://revoke");
    await vault.connect(signer1).approve(1);

    expect(await vault.validApprovals(1)).to.equal(1n);

    await vault.connect(signer1).revokeApproval(1);
    expect(await vault.validApprovals(1)).to.equal(0n);
  });

  it("should flag a queued proposal (auditor)", async function () {
    const rootPayload = ethers.AbiCoder.defaultAbiCoder().encode(
      ["uint32", "bytes32"],
      [1, ethers.id("root-flag")],
    );
    await vault.connect(proposer).createProposal(1, rootPayload, ethers.ZeroHash, "ipfs://flag");
    await vault.connect(signer1).approve(1);
    await vault.connect(signer2).approve(1);
    await vault.connect(signer3).approve(1);
    await vault.connect(signers[7]).approve(1);
    await vault.queue(1);

    await expect(vault.connect(auditor).flag(1, ethers.id("reason"))).to.emit(vault, "Flagged");
  });

  it("should cancel a pending proposal", async function () {
    const rootPayload = ethers.AbiCoder.defaultAbiCoder().encode(
      ["uint32", "bytes32"],
      [1, ethers.id("root-cancel")],
    );
    await vault.connect(proposer).createProposal(1, rootPayload, ethers.ZeroHash, "ipfs://cancel");
    await vault.connect(signer1).approve(1);

    await expect(vault.connect(proposer).cancel(1)).to.emit(vault, "Cancelled");
  });

  it("should veto a queued proposal (guardian)", async function () {
    const rootPayload = ethers.AbiCoder.defaultAbiCoder().encode(
      ["uint32", "bytes32"],
      [1, ethers.id("root-veto")],
    );
    await vault.connect(proposer).createProposal(1, rootPayload, ethers.ZeroHash, "ipfs://veto");
    await vault.connect(signer1).approve(1);
    await vault.connect(signer2).approve(1);
    await vault.connect(signer3).approve(1);
    await vault.connect(signers[7]).approve(1);
    await vault.queue(1);

    await expect(vault.connect(signers[4]).veto(1)).to.emit(vault, "Vetoed");
  });

  it("should execute SET_REGISTRY_ROOT proposal", async function () {
    const rootPayload = ethers.AbiCoder.defaultAbiCoder().encode(
      ["uint32", "bytes32"],
      [1, ethers.id("root-set")],
    );
    await vault.connect(proposer).createProposal(1, rootPayload, ethers.ZeroHash, "ipfs://setroot");
    await vault.connect(signer1).approve(1);
    await vault.connect(signer2).approve(1);
    await vault.connect(signer3).approve(1);
    await vault.connect(signers[7]).approve(1);
    await vault.queue(1);
    await ethers.provider.send("evm_increaseTime", [130]);
    await ethers.provider.send("evm_mine");
    await vault.execute(1);

    expect(await registry.registryRoots(1)).to.equal(ethers.id("root-set"));
  });

  it("should execute ADD_SIGNER and REMOVE_SIGNER proposals", async function () {
    // ADD_SIGNER (pType = 2) -> proposal id 1
    const addPayload = ethers.AbiCoder.defaultAbiCoder().encode(
      ["address", "uint32"],
      [signers[9].address, 6],
    );
    await vault.connect(proposer).createProposal(2, addPayload, ethers.ZeroHash, "ipfs://add");
    await vault.connect(signer1).approve(1);
    await vault.connect(signer2).approve(1);
    await vault.connect(signer3).approve(1);
    await vault.connect(signers[7]).approve(1);
    await vault.queue(1);
    await ethers.provider.send("evm_increaseTime", [130]);
    await ethers.provider.send("evm_mine");
    await vault.execute(1);

    expect(await vault.isSigner(signers[9].address)).to.be.true;

    // REMOVE_SIGNER (pType = 3) -> proposal id 2
    const remPayload = ethers.AbiCoder.defaultAbiCoder().encode(["address"], [signers[9].address]);
    await vault.connect(proposer).createProposal(3, remPayload, ethers.ZeroHash, "ipfs://remove");
    await vault.connect(signer1).approve(2);
    await vault.connect(signer2).approve(2);
    await vault.connect(signer3).approve(2);
    await vault.connect(signers[7]).approve(2);
    await vault.queue(2);
    await ethers.provider.send("evm_increaseTime", [130]);
    await ethers.provider.send("evm_mine");
    await vault.execute(2);

    expect(await vault.isSigner(signers[9].address)).to.be.false;
  });

  it("should support EIP-712 approveBySig", async function () {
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
        [0n, 0n],
        [
          [0n, 0n],
          [0n, 0n],
        ],
        [0n, 0n],
      ],
    );

    await vault.connect(proposer).createProposal(0, payload, ethers.ZeroHash, "ipfs://p1");

    const prop = await vault.proposals(1);
    const deadline = Math.floor(Date.now() / 1000) + 3600;

    const domain = {
      name: "ReliefVault",
      version: "1",
      chainId: (await ethers.provider.getNetwork()).chainId,
      verifyingContract: await vault.getAddress(),
    };

    const types = {
      Approve: [
        { name: "id", type: "uint64" },
        { name: "payloadHash", type: "bytes32" },
        { name: "evidenceRoot", type: "bytes32" },
        { name: "signerSetVersion", type: "uint32" },
        { name: "deadline", type: "uint64" },
      ],
    };

    const value = {
      id: 1n,
      payloadHash: prop.payloadHash,
      evidenceRoot: prop.evidenceRoot,
      signerSetVersion: prop.signerSetVersion,
      deadline: BigInt(deadline),
    };

    const sig = await signer1.signTypedData(domain, types, value);

    await vault.approveBySig(1, signer1.address, deadline, sig);
    expect(await vault.validApprovals(1)).to.equal(1n);
  });
});
