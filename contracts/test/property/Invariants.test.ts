import { expect } from "chai";
import hre from "hardhat";
import fc from "fast-check";

/**
 * Property / stateful tests for invariants I1–I10 (docs/02 §8, docs/07 §2).
 *
 * This file covers the invariants that can be exercised without a real ZK proof
 * (on-chain verifyProof requires a valid Groth16 proof for every DISBURSE
 * execute, which depends on the Phase 2 circuit/trusted setup):
 *  - I5: activeSigners stays within [2, 15] after add/remove
 *  - I8: each (proposalId, signer) counts at most once (validApprovals)
 *  - I15-ish derived: signerSetVersion strictly increases on every signer set change
 *
 * Invariants I1, I2, I3, I9, I10 involve executed disbursements and are asserted
 * in the on-chain execute tests once a valid proof is available (Phase 2 zkey).
 */
describe("ReliefVault - Property invariants (I1–I10 subset)", function () {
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
    mockVND = await MockVND.deploy();

    const BeneficiaryRegistry = await ethers.getContractFactory("BeneficiaryRegistry");
    registry = await BeneficiaryRegistry.deploy(owner.address);

    const Groth16Verifier = await ethers.getContractFactory("Groth16Verifier");
    const verifier = await Groth16Verifier.deploy();

    const ReliefVault = await ethers.getContractFactory("ReliefVault");
    vault = await ReliefVault.deploy(
      [signers[1].address, signers[2].address],
      [1, 2],
      [signers[7].address],
      [signers[8].address],
      await mockVND.getAddress(),
      await registry.getAddress(),
      await verifier.getAddress(),
      0, // profile = demo
    );

    const PROPOSER_ROLE = await vault.PROPOSER_ROLE();
    await vault.grantRole(PROPOSER_ROLE, proposer.address);
  });

  const disbursePayload = async (): Promise<string> =>
    ethers.AbiCoder.defaultAbiCoder().encode(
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

  it("maintains signer-count bounds and monotonic signerSetVersion under random add/remove", async function () {
    // Model mirrors on-chain state for assertions.
    const modelSigners = new Set<string>([signers[1].address, signers[2].address]);
    // Track orgId per signer: maxSignersPerOrg = 1, so each org has at most 1 signer.
    // Use monotonically increasing orgIds so removed signers never free an org that
    // still has members (which would cause OrgLimitExceeded on re-add).
    const modelOrgId = new Map<string, number>([
      [signers[1].address, 1],
      [signers[2].address, 2],
    ]);
    let nextOrgId = 3;
    let modelVersion = 1n;
    const modelApprovals = new Map<number, Set<string>>();
    let nextId = 1;

    // Arbitrary sequence of operations: { op, targetSignerIndex }
    // op 0 = addSigner, op 1 = removeSigner, op 2 = createProposal+approve
    const ops = fc.array(
      fc.record({ op: fc.integer({ min: 0, max: 2 }), idx: fc.integer({ min: 1, max: 10 }) }),
      { minLength: 1, maxLength: 12 },
    );

    await fc.assert(
      fc.asyncProperty(ops, async (generated) => {
        // Re-sync model from on-chain: state persists across fast-check numRuns.
        const onChainSigners = await vault.getActiveSigners();
        modelSigners.clear();
        for (const s of onChainSigners) modelSigners.add(s);
        modelVersion = await vault.signerSetVersion();
        nextId = Number(await vault.proposalCount()) + 1;
        modelApprovals.clear();

        for (const { op, idx } of generated) {
          const target = signers[idx % signers.length];

          switch (op) {
            case 0: // addSigner (admin only), unique org per signer (maxSignersPerOrg=1)
              if (modelSigners.size < 15 && !modelSigners.has(target.address)) {
                const orgId = nextOrgId++; // monotonically increasing, never reuse freed orgs
                await vault.addSigner(target.address, orgId);
                modelSigners.add(target.address);
                modelOrgId.set(target.address, orgId);
                modelVersion++;
              }
              break;
            case 1: // removeSigner (admin only), never below 2
              if (modelSigners.size > 2 && modelSigners.has(target.address)) {
                await vault.removeSigner(target.address);
                modelSigners.delete(target.address);
                modelVersion++;
              }
              break;
            case 2: // create a proposal then approve as a random active signer (not the proposer)
              await vault
                .connect(proposer)
                .createProposal(0, await disbursePayload(), ethers.ZeroHash, "ipfs://pp");
              {
                const eligible = [...modelSigners].filter((a) => a !== proposer.address);
                if (eligible.length === 0) break;
                const approver = eligible[Math.floor(Math.random() * eligible.length)] as string;
                await vault.connect(signers.find((s) => s.address === approver)!).approve(nextId);
                modelApprovals.set(nextId, new Set([approver]));
                nextId++;
              }
              break;
          }

          // ---- Invariant assertions after every operation ----
          const onChainCount = await vault.getActiveSignersCount();
          expect(Number(onChainCount)).to.be.at.least(2); // I5 lower bound (min signers)
          expect(Number(onChainCount)).to.be.at.most(15); // I5 upper bound (MAX_SIGNERS)
          expect(await vault.signerSetVersion()).to.equal(modelVersion); // signerSetVersion monotonic

          // I8: each (id, signer) at most once -> validApprovals counts only current
          // active signers who approved (removed signers' approvals no longer count).
          const lastId = nextId - 1;
          if (modelApprovals.has(lastId)) {
            const valid = await vault.validApprovals(lastId);
            const expected = [...modelApprovals.get(lastId)!].filter((a) =>
              modelSigners.has(a),
            ).length;
            expect(Number(valid)).to.equal(expected);
          }
        }
      }),
      { numRuns: 40 },
    );
  });
});
