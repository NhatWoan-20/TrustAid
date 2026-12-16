import { publicClient } from "@/lib/viem";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { SecurityClient } from "./SecurityClient";

const VAULT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

// Tier → ngưỡng & thời gian chờ (giống threshold table trong contract).
const THRESHOLD_TABLE: Record<number, { signers: number; delaySeconds: number }> = {
  1: { signers: 3, delaySeconds: 60 },
  2: { signers: 4, delaySeconds: 120 },
  3: { signers: 5, delaySeconds: 180 },
};

interface SecurityData {
  paused: boolean;
  totalDonated: bigint;
  proposalCount: bigint;
  dailyLimit: bigint;
  tierDelays: Record<number, { signers: number; delaySeconds: number }>;
}

export default async function SecurityPage({ params }: { params: Promise<{ locale: string }> }) {
  await params;

  try {
    const [paused, totalDonated, proposalCount, dailyLimit] = await Promise.all([
      publicClient.readContract({
        address: VAULT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "paused",
      }),
      publicClient.readContract({
        address: VAULT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "totalDonated",
      }),
      publicClient.readContract({
        address: VAULT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "proposalCount",
      }),
      publicClient.readContract({
        address: VAULT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "dailyLimit",
      }),
    ]);

    const data: SecurityData = {
      paused: paused as boolean,
      totalDonated: totalDonated as bigint,
      proposalCount: proposalCount as bigint,
      dailyLimit: dailyLimit as bigint,
      tierDelays: THRESHOLD_TABLE,
    };

    return <SecurityClient data={data} />;
  } catch {
    return <SecurityClient data={null} error="chainUnavailable" />;
  }
}
