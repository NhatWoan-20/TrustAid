import { describe, it, expect } from "vitest";
import {
  ProposalPublicDto,
  CampaignPublicDto,
  DonationPublicDto,
  EvidencePublicDto,
} from "../src/lib/public-dtos";

describe("Phase 3 Step 1: Schema & Public DTOs", () => {
  it("validates campaign public DTO", () => {
    const valid = CampaignPublicDto.safeParse({
      id: 1,
      name: "Flood Relief",
      region: "Central",
      token: "MockVND",
      budget: "1000000",
      metadataHash: "0x1234",
      active: true,
    });
    expect(valid.success).toBe(true);
  });

  it("ensures public DTOs do not contain beneficiary PII fields", () => {
    // Beneficiary table has piiEnc, piiNonce, etc. Public DTOs must not have these.
    const dtoKeys = Object.keys(ProposalPublicDto.shape);
    expect(dtoKeys).not.toContain("piiEnc");
    expect(dtoKeys).not.toContain("secretEnc");
    expect(dtoKeys).not.toContain("claimCodeHash");
  });
});
