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

    const BeneficiaryRegistry = await ethers.getContractFactory("BeneficiaryRegistry");
    registry = await BeneficiaryRegistry.deploy(owner.address);

    const ReliefVault = await ethers.getContractFactory("ReliefVault");
    vault = await ReliefVault.deploy(
      [signer1.address, signer2.address, signer3.address, signers[7].address, signers[8].address],
      [1, 2, 3, 4, 5],
      [guardian.address],
      [auditor.address],
      await mockVND.getAddress(),
      await registry.getAddress()
    );

    // Re-deploy registry with actual vault address
    const RegistryFactory = await ethers.getContractFactory("BeneficiaryRegistry");
    registry = await RegistryFactory.deploy(await vault.getAddress());

    vault = await ReliefVault.deploy(
      [signer1.address, signer2.address, signer3.address, signers[7].address, signers[8].address],
      [1, 2, 3, 4, 5],
      [guardian.address],
      [auditor.address],
      await mockVND.getAddress(),
      await registry.getAddress()
    );

    const PROPOSER_ROLE = await vault.PROPOSER_ROLE();
    await vault.grantRole(PROPOSER_ROLE, proposer.address);
  });

  it("should enforce proposer cannot approve own proposal", async function () {
    const payload = ethers.AbiCoder.defaultAbiCoder().encode(
      ["uint32", "address", "uint256", "address", "uint8", "uint32", "uint32", "bytes32", "uint256[2]", "uint256[2][2]", "uint256[2]"],
      [1, await mockVND.getAddress(), 100_000n, signers[9].address, 1, 1, 1, ethers.ZeroHash, [0n, 0n], [[0n, 0n], [0n, 0n]], [0n, 0n]]
    );

    // If proposer has signer role and tries to approve
    const SIGNER_ROLE = await vault.SIGNER_ROLE();
    await vault.grantRole(SIGNER_ROLE, proposer.address);

    await vault.connect(proposer).createProposal(0, payload, ethers.ZeroHash, "ipfs://p1");

    await expect(vault.connect(proposer).approve(1)).to.be.revertedWith("ProposerCannotApprove");
  });

  it("should collect approvals, queue, and execute proposal", async function () {
    const payload = ethers.AbiCoder.defaultAbiCoder().encode(
      ["uint32", "address", "uint256", "address", "uint8", "uint32", "uint32", "bytes32", "uint256[2]", "uint256[2][2]", "uint256[2]"],
      [1, await mockVND.getAddress(), 100_000n, signers[9].address, 1, 1, 1, ethers.ZeroHash, [0n, 0n], [[0n, 0n], [0n, 0n]], [0n, 0n]]
    );

    await vault.connect(proposer).createProposal(0, payload, ethers.ZeroHash, "ipfs://p1");

    await vault.connect(signer1).approve(1);
    await vault.connect(signer2).approve(1);
    await vault.connect(signer3).approve(1);

    expect(await vault.validApprovals(1)).to.equal(3n);

    await vault.queue(1);
    const prop = await vault.proposals(1);
    expect(prop.status).to.equal(1n); // Queued

    // Fast forward time past delay (60s)
    await ethers.provider.send("evm_increaseTime", [70]);
    await ethers.provider.send("evm_mine");

    await vault.execute(1);
    const executedProp = await vault.proposals(1);
    expect(executedProp.status).to.equal(2n); // Executed
  });

  it("should support EIP-712 approveBySig", async function () {
    const payload = ethers.AbiCoder.defaultAbiCoder().encode(
      ["uint32", "address", "uint256", "address", "uint8", "uint32", "uint32", "bytes32", "uint256[2]", "uint256[2][2]", "uint256[2]"],
      [1, await mockVND.getAddress(), 100_000n, signers[9].address, 1, 1, 1, ethers.ZeroHash, [0n, 0n], [[0n, 0n], [0n, 0n]], [0n, 0n]]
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
