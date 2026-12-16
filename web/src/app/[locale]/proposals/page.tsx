import { publicClient } from "@/lib/viem";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { ProposalsClient } from "./ProposalsClient";

const CONTRACT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

interface ProposalListItem {
  id: string;
  pType: number;
  proposer: string;
  createdAt: string;
  expiresAt: string;
  tier: number;
  status: number;
  flagged: boolean;
  payloadHash: string;
  evidenceRoot: string;
  validApprovals: string;
}

export default async function ProposalsPage({ params }: { params: Promise<{ locale: string }> }) {
  // locale được next-intl quản lý; đọc server-side không cần locale.
  await params;

  try {
    const proposalCount = await publicClient.readContract({
      address: CONTRACT_ADDRESS,
      abi: reliefVaultAbi,
      functionName: "proposalCount",
    });

    const items: ProposalListItem[] = [];

    // Hợp đồng không có hàm liệt kê đề xuất → lặp 1..proposalCount, đọc từng proposals(i).
    for (let i = BigInt(1); i <= proposalCount; i++) {
      const [proposal, validApprovals] = await Promise.all([
        publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: reliefVaultAbi,
          functionName: "proposals",
          args: [i],
        }),
        publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: reliefVaultAbi,
          functionName: "validApprovals",
          args: [i],
        }),
      ]);

      // proposals() trả tuple: [id, pType, proposer, createdAt, eta, expiresAt, tier,
      // status, flagged, payloadHash, evidenceRoot, metadataURI, signerSetVersion]
      const [
        id,
        pType,
        proposer,
        createdAt,
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        _eta,
        expiresAt,
        tier,
        status,
        flagged,
        payloadHash,
        evidenceRoot,
      ] = proposal as unknown as [
        bigint,
        number,
        string,
        bigint,
        bigint,
        bigint,
        number,
        number,
        boolean,
        string,
        string,
      ];

      // Struct zero-initialized khi đề xuất không tồn tại.
      if (id === BigInt(0)) continue;

      items.push({
        id: id.toString(),
        pType,
        proposer,
        createdAt: createdAt.toString(),
        expiresAt: expiresAt.toString(),
        tier,
        status,
        flagged,
        payloadHash,
        evidenceRoot,
        validApprovals: validApprovals.toString(),
      });
    }

    return <ProposalsClient data={items} />;
  } catch {
    return <ProposalsClient data={null} error="chainUnavailable" />;
  }
}
