import { expect } from "chai";
import hre from "hardhat";

describe("BeneficiaryRegistry", function () {
  let registry: any;
  let vault: any;
  let nonVault: any;
  let ethers: any;

  const sampleRoot = "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef";
  const zeroRoot = "0x0000000000000000000000000000000000000000000000000000000000000000";
  const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

  beforeEach(async function () {
    const network = await hre.network.create();
    ethers = network.ethers;
    const signers = await ethers.getSigners();
    vault = signers[0]; // treating signers[0] as vault for direct unit testing of registry
    nonVault = signers[1];

    const BeneficiaryRegistry = await ethers.getContractFactory("BeneficiaryRegistry");
    registry = await BeneficiaryRegistry.deploy(vault.address);
  });

  describe("Deployment", function () {
    it("should set vault address correctly", async function () {
      expect(await registry.vault()).to.equal(vault.address);
    });

    it("should revert when deployed with zero address vault", async function () {
      const BeneficiaryRegistry = await ethers.getContractFactory("BeneficiaryRegistry");
      await expect(BeneficiaryRegistry.deploy(ZERO_ADDRESS)).to.be.revertedWith("ZeroAddress");
    });
  });

  describe("setRegistryRoot", function () {
    it("should allow vault to set registry root and emit event", async function () {
      await expect(registry.setRegistryRoot(1, sampleRoot))
        .to.emit(registry, "RegistryRootSet")
        .withArgs(1n, sampleRoot);

      expect(await registry.registryRoots(1)).to.equal(sampleRoot);
      expect(await registry.revokedRoots(1)).to.be.false;
    });

    it("should revert when non-vault tries to set registry root", async function () {
      const registryAsNonVault = registry.connect(nonVault);
      await expect(registryAsNonVault.setRegistryRoot(1, sampleRoot)).to.be.revertedWith(
        "NotVault",
      );
    });

    it("should revert when setting zero root", async function () {
      await expect(registry.setRegistryRoot(1, zeroRoot)).to.be.revertedWith("ZeroRoot");
    });
  });

  describe("revokeRegistryRoot", function () {
    beforeEach(async function () {
      await registry.setRegistryRoot(1, sampleRoot);
    });

    it("should allow vault to revoke registry root and emit event", async function () {
      await expect(registry.revokeRegistryRoot(1))
        .to.emit(registry, "RegistryRootRevoked")
        .withArgs(1n);

      expect(await registry.revokedRoots(1)).to.be.true;
    });

    it("should revert when non-vault tries to revoke registry root", async function () {
      const registryAsNonVault = registry.connect(nonVault);
      await expect(registryAsNonVault.revokeRegistryRoot(1)).to.be.revertedWith("NotVault");
    });

    it("should revert when revoking non-existent root", async function () {
      await expect(registry.revokeRegistryRoot(99)).to.be.revertedWith("RootNotExists");
    });
  });

  describe("isRootValid", function () {
    it("should return false for non-existent or zero version", async function () {
      expect(await registry.isRootValid(1, sampleRoot)).to.be.false;
      expect(await registry.isRootValid(1, zeroRoot)).to.be.false;
    });

    it("should return true for valid and active root", async function () {
      await registry.setRegistryRoot(1, sampleRoot);
      expect(await registry.isRootValid(1, sampleRoot)).to.be.true;
    });

    it("should return false for incorrect root", async function () {
      await registry.setRegistryRoot(1, sampleRoot);
      const wrongRoot = "0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890";
      expect(await registry.isRootValid(1, wrongRoot)).to.be.false;
    });

    it("should return false for revoked root", async function () {
      await registry.setRegistryRoot(1, sampleRoot);
      await registry.revokeRegistryRoot(1);
      expect(await registry.isRootValid(1, sampleRoot)).to.be.false;
    });
  });
});
