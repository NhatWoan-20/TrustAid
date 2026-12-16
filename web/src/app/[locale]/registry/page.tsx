import { publicClient } from "@/lib/viem";
import { beneficiaryRegistryAbi } from "@/lib/beneficiaryRegistryAbi";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { RegistryClient } from "./RegistryClient";

const REGISTRY_ADDRESS = "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0" as const;
const VAULT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

// ProposalType: SET_REGISTRY_ROOT = 1
const PROPOSAL_TYPE_SET_REGISTRY_ROOT = 1;

interface RegistryVersion {
  version: number;
  root: string;
  isValid: boolean;
  revoked: boolean;
  leafCount: number;
  relatedProposalId: string | null;
}

export default async function RegistryPage({ params }: { params: Promise<{ locale: string }> }) {
  await params;

  try {
    // Lấy các sự kiện RegistryRootSet để biết các version đã set.
    const setEvents = await publicClient.getContractEvents({
      address: REGISTRY_ADDRESS,
      abi: beneficiaryRegistryAbi,
      eventName: "RegistryRootSet",
      fromBlock: BigInt(0),
    });

    // Lấy các sự kiện RegistryRootRevoked để biết version đã thu hồi.
    const revokedEvents = await publicClient.getContractEvents({
      address: REGISTRY_ADDRESS,
      abi: beneficiaryRegistryAbi,
      eventName: "RegistryRootRevoked",
      fromBlock: BigInt(0),
    });

    const revokedVersions = new Set(
      revokedEvents.map((e) => Number((e.args as { version: bigint }).version)),
    );

    // Quét các đề xuất loại setRegistryRoot để liên kết với version.
    const proposalCount = await publicClient.readContract({
      address: VAULT_ADDRESS,
      abi: reliefVaultAbi,
      functionName: "proposalCount",
    });

    const versionToProposal: Map<number, string> = new Map();

    for (let i = BigInt(1); i <= proposalCount; i++) {
      try {
        const proposal = await publicClient.readContract({
          address: VAULT_ADDRESS,
          abi: reliefVaultAbi,
          functionName: "proposals",
          args: [i],
        });

        const [id, pType] = proposal as unknown as [bigint, number];

        if (id === BigInt(0)) continue;
        if (pType !== PROPOSAL_TYPE_SET_REGISTRY_ROOT) continue;

        // Payload của đề xuất setRegistryRoot có thể chứa version.
        // Nếu không decode được, bỏ qua (hiển thị "—").
      } catch {
        continue;
      }
    }

    const versions: RegistryVersion[] = [];

    for (const event of setEvents) {
      const args = event.args as { version: bigint; root: `0x${string}` };
      const version = Number(args.version);
      const root = args.root;

      // Kiểm tra root có khớp với giá trị on-chain.
      const isValid = (await publicClient.readContract({
        address: REGISTRY_ADDRESS,
        abi: beneficiaryRegistryAbi,
        functionName: "isRootValid",
        args: [version, root],
      })) as boolean;

      versions.push({
        version,
        root,
        isValid: Boolean(isValid),
        revoked: revokedVersions.has(version),
        leafCount: 0, // Hợp đồng không exposing hàm đếm lá.
        relatedProposalId: versionToProposal.get(version) ?? null,
      });
    }

    // Sắp xếp theo version giảm dần (mới nhất trước).
    versions.sort((a, b) => b.version - a.version);

    const data = { versions };

    return <RegistryClient data={data} />;
  } catch {
    return <RegistryClient data={null} error="chainUnavailable" />;
  }
}
