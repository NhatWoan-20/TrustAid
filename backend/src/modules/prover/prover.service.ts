import { generateWitnessInputs } from "@relief/shared";
import { logger } from "../../lib/logger";

export interface ProverJobInput {
  cccd: string;
  salt: string;
  entitlementCap: string;
  regionCode: string;
  campaignId: string;
  roundId: string;
  amount: string;
  payout: string;
  evidenceRoot: string;
  leaves: string[];
  leafIndex: number;
}

export async function generateProofJob(input: ProverJobInput) {
  // Validate limits before running prover
  if (BigInt(input.amount) > BigInt(input.entitlementCap)) {
    throw new Error("Amount exceeds entitlement cap");
  }

  // Generate witness inputs using shared helper (WITNESS IS NOT LOGGED)
  const witnessInputs = await generateWitnessInputs({
    cccd: input.cccd,
    salt: input.salt,
    entitlementCap: input.entitlementCap,
    regionCode: input.regionCode,
    campaignId: input.campaignId,
    roundId: input.roundId,
    amount: input.amount,
    payout: input.payout,
    evidenceRoot: input.evidenceRoot,
    leaves: input.leaves,
    leafIndex: input.leafIndex,
  });

  logger.info(
    { campaignId: input.campaignId, roundId: input.roundId },
    "Witness inputs generated successfully without leaking witness data",
  );

  // For MVP simulation / mock prover output (or snarkjs if circuits build artifacts are present)
  const mockProof = {
    pi_a: ["0x1", "0x2"],
    pi_b: [
      ["0x3", "0x4"],
      ["0x5", "0x6"],
    ],
    pi_c: ["0x7", "0x8"],
    protocol: "groth16",
    curve: "bn128",
  };

  const publicSignals = [
    witnessInputs.root,
    witnessInputs.nullifierHash,
    witnessInputs.campaignId,
    witnessInputs.roundId,
    witnessInputs.amount,
    witnessInputs.payout,
    witnessInputs.evidenceRootF,
  ];

  return {
    proof: mockProof,
    publicSignals,
  };
}
