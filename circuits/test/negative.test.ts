import { describe, expect, it } from "vitest";
import path from "node:path";
import { wasm as wasmTester } from "circom_tester";
import { generateWitnessInputs, computeIdSecret, computeLeaf } from "@relief/shared";

describe("EligibleDisbursement Circuit Negative Tests", () => {
  let circuit: any;

  async function getCircuit() {
    if (!circuit) {
      circuit = await wasmTester(path.join(__dirname, "../circom/eligible_disbursement.circom"), {
        include: [path.join(__dirname, "../../node_modules")],
      });
    }
    return circuit;
  }

  async function getBaseInputs() {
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

    return generateWitnessInputs({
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
  }

  it("1. Wrong root", async () => {
    const c = await getCircuit();
    const inputs = await getBaseInputs();
    inputs.root = "99999999999999999";
    await expect(c.calculateWitness(inputs)).rejects.toThrow();
  });

  it("2. Wrong nullifier hash", async () => {
    const c = await getCircuit();
    const inputs = await getBaseInputs();
    inputs.nullifierHash = "88888888888888888";
    await expect(c.calculateWitness(inputs)).rejects.toThrow();
  });

  it("3. Amount > cap", async () => {
    const c = await getCircuit();
    const inputs = await getBaseInputs();
    inputs.amount = "15000000"; // cap is 10000000
    await expect(c.calculateWitness(inputs)).rejects.toThrow();
  });

  it("4. Path index not 0 or 1 (e.g. 2)", async () => {
    const c = await getCircuit();
    const inputs = await getBaseInputs();
    inputs.pathIndices[0] = "2";
    await expect(c.calculateWitness(inputs)).rejects.toThrow();
  });

  it("5. Leaf not in tree", async () => {
    const c = await getCircuit();
    const inputs = await getBaseInputs();
    inputs.pathElements[0] = "99999999999999"; // invalid sibling / leaf mismatch
    await expect(c.calculateWitness(inputs)).rejects.toThrow();
  });

  it("6. Salt tampering", async () => {
    const c = await getCircuit();
    const inputs = await getBaseInputs();
    inputs.salt = "777777"; // salt changed without recomputing idSecret/leaf/nullifier
    await expect(c.calculateWitness(inputs)).rejects.toThrow();
  });

  it("7. CCCD tampering (secret change without updating leaf/nullifier)", async () => {
    const c = await getCircuit();
    const inputs = await getBaseInputs();
    inputs.cccdField = "999999999999";
    await expect(c.calculateWitness(inputs)).rejects.toThrow();
  });

  it("8. Campaign/Round mismatch", async () => {
    const c = await getCircuit();
    const inputs = await getBaseInputs();
    inputs.campaignId = "2"; // campaignId doesn't match nullifierHash
    await expect(c.calculateWitness(inputs)).rejects.toThrow();
  });

  it("9. Amount >= 2^64", async () => {
    const c = await getCircuit();
    const inputs = await getBaseInputs();
    inputs.amount = "18446744073709551616"; // 2^64
    await expect(c.calculateWitness(inputs)).rejects.toThrow();
  });

  it("10. Cap >= 2^64", async () => {
    const c = await getCircuit();
    const inputs = await getBaseInputs();
    inputs.entitlementCap = "18446744073709551616"; // 2^64
    await expect(c.calculateWitness(inputs)).rejects.toThrow();
  });
});
