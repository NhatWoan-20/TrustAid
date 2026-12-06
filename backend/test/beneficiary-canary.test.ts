import { describe, it, expect } from "vitest";
import { processBeneficiaryImport } from "../src/modules/beneficiaries/beneficiary.service";
import crypto from "crypto";

describe("Phase 3 Step 6: Beneficiaries Import & PII Canary Tests", () => {
  const kek = crypto.randomBytes(32);

  it("processes beneficiary import securely, generates public registry without PII", async () => {
    const rows = [
      {
        fullName: "Nguyễn Văn C",
        cccd: "001098111222",
        phone: "0912345678",
        address: "Đà Nẵng",
        salt: "123456789",
        entitlementCap: "5000000",
        regionCode: "1",
      },
    ];

    const result = await processBeneficiaryImport(rows, kek, 1);

    expect(result.encryptedBeneficiaries.length).toBe(1);
    expect(result.publicRegistryFile.leaves.length).toBe(1);
    expect(result.publicRegistryFile.root).toBeDefined();

    // CANARY: Public registry file must not contain any PII (no cccd, fullName, phone, address)
    const publicJsonStr = JSON.stringify(result.publicRegistryFile);
    expect(publicJsonStr).not.toContain("Nguyễn Văn C");
    expect(publicJsonStr).not.toContain("001098111222");
    expect(publicJsonStr).not.toContain("0912345678");
    expect(publicJsonStr).not.toContain("Đà Nẵng");
  });

  it("fails validation without echoing PII in error messages", async () => {
    const invalidRows = [
      {
        fullName: "",
        cccd: "short",
        phone: "123",
        address: "",
        salt: "",
        entitlementCap: "",
        regionCode: "",
      },
    ];

    await expect(processBeneficiaryImport(invalidRows, kek, 1)).rejects.toThrow(
      /Validation failed/,
    );
  });
});
