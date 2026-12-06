import { z } from "zod";

export const CampaignPublicDto = z.object({
  id: z.number(),
  name: z.string(),
  region: z.string(),
  token: z.string(),
  budget: z.string(),
  metadataHash: z.string(),
  active: z.boolean(),
});

export const DonationPublicDto = z.object({
  id: z.string(),
  campaignId: z.number(),
  amount: z.string(),
  donor: z.string().nullable(),
  block: z.string(),
  txHash: z.string(),
  ts: z.string(),
});

export const ProposalPublicDto = z.object({
  id: z.number(),
  type: z.string(),
  status: z.string(),
  proposer: z.string(),
  tier: z.number(),
  payloadHash: z.string(),
  evidenceRoot: z.string(),
  metadataURI: z.string(),
  eta: z.string().nullable(),
  flagged: z.boolean(),
  receiptHash: z.string().nullable(),
  nullifierHash: z.string().nullable(),
  amount: z.string().nullable(),
  payout: z.string().nullable(),
  campaignId: z.number().nullable(),
  categoryId: z.number().nullable(),
});

export const EvidencePublicDto = z.object({
  id: z.string(),
  docType: z.string(),
  fileHash: z.string(),
  leafHash: z.string(),
  redacted: z.boolean(),
});
