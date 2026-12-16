import { publicClient } from "@/lib/viem";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { DonateClient } from "./DonateClient";

const CONTRACT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

interface CampaignOption {
  id: string;
  metadataURI: string;
}

interface DonateViewData {
  campaigns: CampaignOption[];
  token: string;
}

export default async function DonatePage({ params }: { params: Promise<{ locale: string }> }) {
  await params;

  try {
    const token = await publicClient.readContract({
      address: CONTRACT_ADDRESS,
      abi: reliefVaultAbi,
      functionName: "token",
    });

    // Hợp đồng không có hàm liệt kê chiến dịch → lặp ID để tìm chiến dịch đang hoạt động.
    const campaigns: CampaignOption[] = [];
    for (let i = 1; i <= 20; i++) {
      try {
        const result = await publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: reliefVaultAbi,
          functionName: "campaigns",
          args: [i],
        });

        const [cid, _token, _budget, active, _metadataURI] = result as unknown as [
          bigint,
          string,
          bigint,
          boolean,
          string,
        ];

        if (cid === BigInt(0)) continue;
        if (active) {
          campaigns.push({ id: cid.toString(), metadataURI: _metadataURI });
        }
      } catch {
        continue;
      }
    }

    const data: DonateViewData = {
      campaigns,
      token: token as string,
    };

    return <DonateClient data={data} />;
  } catch {
    return <DonateClient data={null} />;
  }
}
