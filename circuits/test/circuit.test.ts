import { describe, it } from "vitest";
import path from "node:path";
import { wasm as wasmTester } from "circom_tester";
import { generateWitnessInputs, computeIdSecret, computeLeaf } from "@relief/shared";

describe("EligibleDisbursement Circuit Positive Test", () => {
  it("compiles and passes valid witness", async () => {
    const circuit = await wasmTester(
      path.join(__dirname, "../circom/eligible_disbursement.circom"),
      {
        include: [path.join(__dirname, "../../node_modules")],
      },
    );

    const cccd = 123456789012n;
    const salt = 123456n;
    const cap = 10000000n;
    const region = 1n;
    const amount = 5000000n;
    const campaignId = 1n;
    const roundId = 1n;
    const payout = 111n;
    const evidenceRootF = 222n;

    const idSecret = await computeIdSecret(cccd, salt);
    const leaf = await computeLeaf(idSecret, cap, region);

    const inputs = await generateWitnessInputs({
      cccd,
      salt,
      entitlementCap: cap,
      regionCode: region,
      campaignId,
      roundId,
      amount,
      payout,
      evidenceRoot: evidenceRootF,
      leaves: [leaf, 0n, 0n, 0n],
      leafIndex: 0,
      depth: 16,
    });

    const witness = await circuit.calculateWitness(inputs);
    await circuit.checkConstraints(witness);
  });
});
