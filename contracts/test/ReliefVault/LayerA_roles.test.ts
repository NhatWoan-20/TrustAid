import { expect } from "chai";
import hre from "hardhat";

describe("ReliefVault - Layer A: Roles & Signer Management", function () {
  let vault: any;
  let mockVND: any;
  let registry: any;
  let owner: any;
  let signer1: any;
  let signer2: any;
  let signer3: any;
  let guardian: any;
  let auditor: any;
  let ethers: any;

  beforeEach(async function () {
    const network = await hre.network.create();
    ethers = network.ethers;
    const signers = await ethers.getSigners();
    owner = signers[0];
    signer1 = signers[1];
    signer2 = signers[2];
    signer3 = signers[3];
    guardian = signers[4];
    auditor = signers[5];

    // Deploy MockVND
    const MockVND = await ethers.getContractFactory("MockVND");
    mockVND = await MockVND.deploy();

    // Deploy BeneficiaryRegistry
    const BeneficiaryRegistry = await ethers.getContractFactory("BeneficiaryRegistry");
    registry = await BeneficiaryRegistry.deploy(owner.address);

    // Deploy Groth16Verifier
    const Groth16Verifier = await ethers.getContractFactory("Groth16Verifier");
    const verifier = await Groth16Verifier.deploy();

    // Deploy ReliefVault with initial signers, orgIds, guardians, auditors, token, registry, verifier
    const ReliefVault = await ethers.getContractFactory("ReliefVault");
    vault = await ReliefVault.deploy(
      [signer1.address, signer2.address],
      [1, 2], // orgIds: signer1 in org 1, signer2 in org 2
      [guardian.address],
      [auditor.address],
      await mockVND.getAddress(),
      await registry.getAddress(),
      await verifier.getAddress(),
      0, // profile = demo
    );
  });

  describe("Deployment & Initial Roles", function () {
    it("should set correct initial signers and org IDs", async function () {
      expect(await vault.isSigner(signer1.address)).to.be.true;
      expect(await vault.isSigner(signer2.address)).to.be.true;
      expect(await vault.signerOrgId(signer1.address)).to.equal(1n);
      expect(await vault.signerOrgId(signer2.address)).to.equal(2n);
      expect(await vault.getActiveSignersCount()).to.equal(2n);

      const activeSigners = await vault.getActiveSigners();
      expect(activeSigners).to.include(signer1.address);
      expect(activeSigners).to.include(signer2.address);

      expect(await vault.getOrgSignerCount(1)).to.equal(1n);
      expect(await vault.isProposer(signer1.address)).to.be.false;
    });

    it("should set correct initial guardians and auditors", async function () {
      expect(await vault.isGuardian(guardian.address)).to.be.true;
      expect(await vault.isAuditor(auditor.address)).to.be.true;
    });

    it("should set vault as default admin and allow renouncing", async function () {
      const DEFAULT_ADMIN_ROLE =
        "0x0000000000000000000000000000000000000000000000000000000000000000";
      expect(await vault.hasRole(DEFAULT_ADMIN_ROLE, await vault.getAddress())).to.be.true;
      expect(await vault.hasRole(DEFAULT_ADMIN_ROLE, owner.address)).to.be.true;

      await vault.renounceDeployerRoles();
      expect(await vault.hasRole(DEFAULT_ADMIN_ROLE, owner.address)).to.be.false;

      // Now owner cannot call admin functions
      await expect(vault.setMaxSignersPerOrg(2)).to.be.revertedWith("NotAdmin");
    });
  });

  describe("Signer Management & Org Limits", function () {
    it("should allow admin to set max signers per org and validate limit", async function () {
      await expect(vault.setMaxSignersPerOrg(0)).to.be.revertedWith("LimitMustBePositive");

      await vault.setMaxSignersPerOrg(2);
      expect(await vault.maxSignersPerOrg()).to.equal(2n);

      // Add signer3 to org 1
      await vault.addSigner(signer3.address, 1);
      expect(await vault.isSigner(signer3.address)).to.be.true;
      expect(await vault.signerOrgId(signer3.address)).to.equal(1n);
      expect(await vault.getActiveSignersCount()).to.equal(3n);
      expect(await vault.signerSetVersion()).to.equal(2n);
    });

    it("should revert when exceeding max signers per org", async function () {
      await expect(vault.addSigner(signer3.address, 1)).to.be.revertedWith("OrgLimitExceeded");
    });

    it("should revert when adding zero address or duplicate signer", async function () {
      const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
      await expect(vault.addSigner(ZERO_ADDRESS, 1)).to.be.revertedWith("ZeroAddress");
      await expect(vault.addSigner(signer1.address, 3)).to.be.revertedWith("AlreadySigner");
    });

    it("relayer address has no role on vault (SR-12 / KC-4)", async function () {
      // Một địa chỉ relayer không được cấp bất kỳ role nào
      const allSigners = await ethers.getSigners();
      const relayer = allSigners[6];

      const SIGNER_ROLE = await vault.SIGNER_ROLE();
      const PROPOSER_ROLE = await vault.PROPOSER_ROLE();
      const GUARDIAN_ROLE = await vault.GUARDIAN_ROLE();
      const AUDITOR_ROLE = await vault.AUDITOR_ROLE();
      const DEFAULT_ADMIN_ROLE =
        "0x0000000000000000000000000000000000000000000000000000000000000000";

      expect(await vault.hasRole(SIGNER_ROLE, relayer.address)).to.be.false;
      expect(await vault.hasRole(PROPOSER_ROLE, relayer.address)).to.be.false;
      expect(await vault.hasRole(GUARDIAN_ROLE, relayer.address)).to.be.false;
      expect(await vault.hasRole(AUDITOR_ROLE, relayer.address)).to.be.false;
      expect(await vault.hasRole(DEFAULT_ADMIN_ROLE, relayer.address)).to.be.false;
    });

    it("should allow removing a signer, validating non-signer and min signers", async function () {
      await vault.setMaxSignersPerOrg(2);
      await vault.addSigner(signer3.address, 3);
      expect(await vault.getActiveSignersCount()).to.equal(3n);

      // Try removing non-signer
      const signers = await ethers.getSigners();
      const nonSigner = signers[6];
      await expect(vault.removeSigner(nonSigner.address)).to.be.revertedWith("NotSigner");

      await vault.removeSigner(signer3.address);
      expect(await vault.isSigner(signer3.address)).to.be.false;
      expect(await vault.signerOrgId(signer3.address)).to.equal(0n);
      expect(await vault.getActiveSignersCount()).to.equal(2n);
      expect(await vault.signerSetVersion()).to.equal(3n);

      // Now removing one more should fail (min signers is 2)
      await expect(vault.removeSigner(signer1.address)).to.be.revertedWith("MinSignersRequired");
    });
  });

  describe("MockVND Token", function () {
    it("should have correct decimals and faucet mechanism", async function () {
      expect(await mockVND.decimals()).to.equal(0n);

      const signers = await ethers.getSigners();
      const user = signers[6];

      const mockVNDUser = mockVND.connect(user);
      await mockVNDUser.faucet();
      expect(await mockVNDUser.balanceOf(user.address)).to.equal(1_000_000_000n);

      // Immediate second faucet should fail due to cooldown
      await expect(mockVNDUser.faucet()).to.be.revertedWith("CooldownActive");

      // Test testMint by owner
      await mockVND.testMint(user.address, 5000n);
      expect(await mockVND.balanceOf(user.address)).to.equal(1_000_005_000n);
    });
  });
});
