import { publicClient } from "@/lib/viem";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { CampaignClient } from "./CampaignClient";

const CONTRACT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

interface CampaignViewData {
  id: string;
  token: string;
  budget: string;
  spent: string;
  balance: string;
  active: boolean;
  metadataURI: string;
  categories: { id: number; cap: string; spent: string }[];
}

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const campaignId = BigInt(id);

  try {
    const [campaign, balance, spent] = await Promise.all([
      publicClient.readContract({
        address: CONTRACT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "campaigns",
        args: [Number(campaignId)],
      }),
      publicClient.readContract({
        address: CONTRACT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "campaignBalance",
        args: [Number(campaignId)],
      }),
      publicClient.readContract({
        address: CONTRACT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "campaignSpent",
        args: [Number(campaignId)],
      }),
    ]);

    // campaigns() returns tuple: [id, token, budget, active, metadataURI]
    const [cid, token, budget, active, metadataURI] = campaign as unknown as [
      bigint,
      string,
      bigint,
      boolean,
      string,
    ];

    const campaignIdNum = Number(cid);

    // Zero-initialized struct when campaign does not exist.
    if (cid === BigInt(0)) {
      return <CampaignClient data={null} error="notFound" />;
    }

    // Read category caps/spent for categories 1..8 (categoryId > 0 per contract).
    const categoryIds = [1, 2, 3, 4, 5, 6, 7, 8];
    const categoryResults = await Promise.all(
      categoryIds.flatMap((catId) => [
        publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: reliefVaultAbi,
          functionName: "categoryCap",
          args: [campaignIdNum, catId],
        }),
        publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: reliefVaultAbi,
          functionName: "categorySpent",
          args: [campaignIdNum, catId],
        }),
      ]),
    );

    const categories = categoryIds
      .map((catId, i) => {
        const cap = categoryResults[i * 2] as bigint;
        const catSpent = categoryResults[i * 2 + 1] as bigint;
        return { id: catId, cap: cap.toString(), spent: catSpent.toString() };
      })
      .filter((c) => c.cap !== "0");

    const data: CampaignViewData = {
      id: cid.toString(),
      token,
      budget: budget.toString(),
      spent: spent.toString(),
      balance: balance.toString(),
      active,
      metadataURI,
      categories,
    };

    return <CampaignClient data={data} />;
  } catch {
    return <CampaignClient data={null} error="chainUnavailable" />;
  }
}
