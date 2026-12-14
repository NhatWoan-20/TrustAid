import { expect } from "chai";
import hre from "hardhat";

/**
 * Layer C: emergencyRemoveSigner (SR-09)
 *
 * Controls:
 *  - chỉ GUARDIAN_ROLE được gọi
 *  - chỉ được _gỡ_ signer (không thêm)
 *  - rate-limit 1 lần/24h mỗi guardian
 *  - không được làm activeSigners giảm dưới threshold_max (5)
 *  - signer bị gỡ ⇒ phiếu cũ của họ mất giá trị (validApprovals giảm)
 */
describe("ReliefVault - Layer C: emergencyRemoveSigner (SR-09)", function () {
  let vault: any;
  let mockVND: any;
  let registry: any;
  let ethers: any;
  let owner: any;
  let proposer: any;
  let guardian: any;
  let signer1: any;
  let signers: any[];
  let signer2: any;
  let signer3: any;
  let signer4: any;
  let signer5: any;
  let signer6: any;

  beforeEach(async function () {
    const network = await hre.network.create();
    ethers = network.ethers;
    signers = await ethers.getSigners();
    owner = signers[0];
    proposer = signers[6];
    guardian = signers[7];
    [signer1, signer2, signer3, signer4, signer5] = signers.slice(1, 6);
    signer6 = signers[9];

    const MockVND = await ethers.getContractFactory("MockVND");
    mockVND = await MockVND.deploy();

    const BeneficiaryRegistry = await ethers.getContractFactory("BeneficiaryRegistry");
    registry = await BeneficiaryRegistry.deploy(owner.address);

    const Groth16Verifier = await ethers.getContractFactory("Groth16Verifier");
    const verifier = await Groth16Verifier.deploy();

    const ReliefVault = await ethers.getContractFactory("ReliefVault");
    vault = await ReliefVault.deploy(
      [
        signer1.address,
        signer2.address,
        signer3.address,
        signer4.address,
        signer5.address,
        signer6.address,
      ],
      [1, 2, 3, 4, 5, 6],
      [guardian.address],
      [signers[8].address],
      await mockVND.getAddress(),
      await registry.getAddress(),
      await verifier.getAddress(),
      0, // profile = demo
    );

    const PROPOSER_ROLE = await vault.PROPOSER_ROLE();
    await vault.grantRole(PROPOSER_ROLE, proposer.address);
  });

  it("reverts when caller is not a guardian", async function () {
    await expect(
      vault.connect(proposer).emergencyRemoveSigner(signer6.address),
    ).to.be.revertedWithCustomError(vault, "EmergencyRemoveNotGuardian");
  });

  it("allows guardian to remove a signer, bumping signerSetVersion", async function () {
    expect(await vault.getActiveSignersCount()).to.equal(6n);

    await expect(vault.connect(guardian).emergencyRemoveSigner(signer6.address))
      .to.emit(vault, "EmergencySignerRemoved")
      .withArgs(signer6.address, guardian.address);

    expect(await vault.isSigner(signer6.address)).to.be.false;
    expect(await vault.getActiveSignersCount()).to.equal(5n);
    expect(await vault.signerSetVersion()).to.equal(2n);
  });

  it("rate-limits emergencyRemove to once per 24h per guardian", async function () {
    await vault.connect(guardian).emergencyRemoveSigner(signer6.address);

    await expect(
      vault.connect(guardian).emergencyRemoveSigner(signer5.address),
    ).to.be.revertedWithCustomError(vault, "EmergencyRemoveRateLimited");

    // After 24h the same guardian can remove again (subject to threshold)
    await ethers.provider.send("evm_increaseTime", [86400]);
    await ethers.provider.send("evm_mine");

    // Removing signer5 would leave 4 active signers < threshold_max 5
    await expect(
      vault.connect(guardian).emergencyRemoveSigner(signer5.address),
    ).to.be.revertedWithCustomError(vault, "EmergencyRemoveBelowThreshold");
  });

  it("removed signer's approval no longer counts toward quorum", async function () {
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

    // signer6 approves, then is emergency-removed
    await vault.connect(signer6).approve(1);
    expect(await vault.validApprovals(1)).to.equal(1n);

    await vault.connect(guardian).emergencyRemoveSigner(signer6.address);

    expect(await vault.validApprovals(1)).to.equal(0n);
    expect(await vault.isSigner(signer6.address)).to.be.false;
  });
});
