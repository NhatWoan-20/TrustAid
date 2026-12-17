import { publicClient } from "@/lib/viem";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { LabClient } from "./LabClient";

const VAULT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

interface LabData {
  paused: boolean;
  proposalCount: bigint;
  activeSigners: bigint;
}

export default async function LabPage({ params }: { params: Promise<{ locale: string }> }) {
  await params;

  try {
    const [paused, proposalCount, activeSigners] = await Promise.all([
      publicClient.readContract({
        address: VAULT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "paused",
      }),
      publicClient.readContract({
        address: VAULT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "proposalCount",
      }),
      publicClient.readContract({
        address: VAULT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "getActiveSigners",
      }),
    ]);

    const data: LabData = {
      paused: paused as boolean,
      proposalCount: proposalCount as bigint,
      activeSigners: BigInt((activeSigners as string[]).length),
    };

    return <LabClient data={data} />;
  } catch {
    return <LabClient data={null} error="chainUnavailable" />;
  }
}
