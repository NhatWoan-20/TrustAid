import { publicClient } from "@/lib/viem";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { HomeClient } from "@/components/home/HomeClient";

const CONTRACT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

interface RecentProposal {
  id: string;
  pType: number;
  status: number;
  createdAt: string;
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  // locale được next-intl quản lý; đọc server-side không cần locale.
  await params;

  try {
    const [proposalCount, totalDonated] = await Promise.all([
      publicClient.readContract({
        address: CONTRACT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "proposalCount",
      }),
      publicClient.readContract({
        address: CONTRACT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "totalDonated",
      }),
    ]);

    const recentProposals: RecentProposal[] = [];
    const count = Number(proposalCount);
    // Hợp đồng không có hàm liệt kê đề xuất → đọc từ gần đây ngược về (count, count-1, ...).
    for (let i = count; i >= Math.max(1, count - 4); i--) {
      try {
        const [proposal] = await publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: reliefVaultAbi,
          functionName: "proposals",
          args: [BigInt(i)],
        });

        // proposals() trả tuple: [id, pType, proposer, createdAt, eta, expiresAt, tier,
        // status, flagged, payloadHash, evidenceRoot, metadataURI, signerSetVersion]
        const [
          id,
          pType,
          _proposer,
          createdAt,
          _eta,
          _expiresAt,
          _tier,
          status,
          _flagged,
          _payloadHash,
          _evidenceRoot,
          _metadataURI,
          _signerSetVersion,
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
          string,
          bigint,
        ];

        if (id === BigInt(0)) continue;

        recentProposals.push({
          id: id.toString(),
          pType,
          status,
          createdAt: createdAt.toString(),
        });
      } catch {
        // Bỏ qua đề xuất không tồn tại (reentrant gap).
        continue;
      }
    }

    // Đếm số lượng đề xuất đang chờ (status 0).
    const pendingCount = recentProposals.filter((p) => p.status === 0).length;

    const data = {
      totalDonated: totalDonated.toString(),
      proposalCount: proposalCount.toString(),
      recentProposals,
      pendingCount,
    };

    return <HomeClient data={data} />;
  } catch {
    return <HomeClient data={null} />;
  }
}
