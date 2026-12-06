import { z } from "zod";
import { encryptPii } from "../../lib/crypto";
import { computeLeaf, computeIdSecret } from "@relief/shared";
import { PoseidonMerkleTree } from "../../lib/merkle";

export const BeneficiaryCsvRowSchema = z.object({
  fullName: z.string().min(1),
  cccd: z.string().regex(/^\d{9,12}$/, "Invalid CCCD format"),
  phone: z.string().min(8),
  address: z.string().min(1),
  salt: z.string().min(1),
  entitlementCap: z.string().regex(/^\d+$/, "Invalid entitlement cap"),
  regionCode: z.string().regex(/^\d+$/, "Invalid region code"),
});

export async function processBeneficiaryImport(
  rows: unknown[],
  kek: Buffer,
  registryVersion: number,
) {
  const encryptedBeneficiaries = [];
  const leaves: bigint[] = [];

  for (let i = 0; i < rows.length; i++) {
    const parsed = BeneficiaryCsvRowSchema.safeParse(rows[i]);
    if (!parsed.success) {
      // Error reporting MUST NOT echo input containing PII
      throw new Error(`Validation failed at row ${i + 1}: invalid beneficiary data (PII omitted)`);
    }

    const row = parsed.data;
    const pii = {
      fullName: row.fullName,
      cccd: row.cccd,
      phone: row.phone,
      address: row.address,
    };

    const secretData = {
      salt: row.salt,
    };

    const piiEncResult = encryptPii(pii, kek);
    const secretEncResult = encryptPii(secretData, kek);

    const idSecret = await computeIdSecret(row.cccd, row.salt);
    const leaf = await computeLeaf(idSecret, row.entitlementCap, row.regionCode);

    leaves.push(leaf);

    encryptedBeneficiaries.push({
      registryVersion,
      leafIndex: i,
      leaf: leaf.toString(),
      ...piiEncResult,
      secretEnc: secretEncResult.piiEnc,
      secretNonce: secretEncResult.piiNonce,
      secretTag: secretEncResult.piiTag,
      entitlementCap: BigInt(row.entitlementCap),
      regionCode: parseInt(row.regionCode, 10),
    });
  }

  const tree = new PoseidonMerkleTree(16);
  for (let i = 0; i < leaves.length; i++) {
    const leaf = leaves[i];
    if (leaf !== undefined) {
      await tree.insert(i, leaf);
    }
  }

  const rootProof = await tree.getProof(0);
  const root = rootProof.root.toString();

  const publicRegistryFile = {
    version: registryVersion,
    root,
    leafCount: leaves.length,
    leaves: leaves.map((l) => l.toString()), // Public only contains leaf hashes, NO PII
  };

  const payloadForSetRegistryRoot = {
    version: registryVersion,
    root,
    leafCount: leaves.length,
  };

  return {
    encryptedBeneficiaries,
    publicRegistryFile,
    payloadForSetRegistryRoot,
  };
}
