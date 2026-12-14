import { expect } from "chai";
import hre from "hardhat";

describe("ReliefVault - Layer B: Campaigns & Donations", function () {
  let vault: any;
  let mockVND: any;
  let registry: any;
  let owner: any;
  let donor: any;
  let ethers: any;

  beforeEach(async function () {
    const network = await hre.network.create();
    ethers = network.ethers;
    const signers = await ethers.getSigners();
    owner = signers[0];
    donor = signers[1];

    const MockVND = await ethers.getContractFactory("MockVND");
    mockVND = await MockVND.deploy();

    const BeneficiaryRegistry = await ethers.getContractFactory("BeneficiaryRegistry");
    registry = await BeneficiaryRegistry.deploy(owner.address); // owner as temporary vault for registry setup

    const Groth16Verifier = await ethers.getContractFactory("Groth16Verifier");
    const verifier = await Groth16Verifier.deploy();

    const ReliefVault = await ethers.getContractFactory("ReliefVault");
    vault = await ReliefVault.deploy(
      [signers[1].address, signers[2].address],
      [1, 2],
      [signers[4].address],
      [signers[5].address],
      await mockVND.getAddress(),
      await registry.getAddress(),
      await verifier.getAddress(),
      0, // profile = demo
    );

    // Update registry vault pointer to the deployed ReliefVault
    // (Since registry constructor took owner, we can deploy registry with vault address directly or add a setVault if needed,
    // or deploy registry with vault.address directly)
  });

  it("should deploy with correct registry and token", async function () {
    expect(await vault.token()).to.equal(await mockVND.getAddress());
  });

  it("should create campaign and allow donations", async function () {
    // Re-deploy registry with vault address directly
    const BeneficiaryRegistry = await ethers.getContractFactory("BeneficiaryRegistry");
    const registryReal = await BeneficiaryRegistry.deploy(await vault.getAddress());

    const Groth16Verifier = await ethers.getContractFactory("Groth16Verifier");
    const verifier = await Groth16Verifier.deploy();

    const ReliefVault = await ethers.getContractFactory("ReliefVault");
    const signers = await ethers.getSigners();
    const vaultReal = await ReliefVault.deploy(
      [signers[1].address, signers[2].address],
      [1, 2],
      [signers[4].address],
      [signers[5].address],
      await mockVND.getAddress(),
      await registryReal.getAddress(),
      await verifier.getAddress(),
      0, // profile = demo
    );

    await vaultReal.createCampaign(1, await mockVND.getAddress(), 5_000_000n, "ipfs://campaign1");

    const campaign = await vaultReal.campaigns(1);
    expect(campaign.id).to.equal(1n);
    expect(campaign.budget).to.equal(5_000_000n);
    expect(campaign.active).to.be.true;

    // Give donor tokens and approve vault
    await mockVND.testMint(donor.address, 10_000_000n);
    await mockVND.connect(donor).approve(await vaultReal.getAddress(), 10_000_000n);

    const zeroCommitment = "0x0000000000000000000000000000000000000000000000000000000000000000";
    await expect(vaultReal.connect(donor).donate(1, 1_000_000n, zeroCommitment))
      .to.emit(vaultReal, "Donated")
      .withArgs(1n, donor.address, 1_000_000n, zeroCommitment, 1n);

    expect(await vaultReal.campaignBalance(1)).to.equal(1_000_000n);
    expect(await vaultReal.totalDonated()).to.equal(1_000_000n);
  });
});
