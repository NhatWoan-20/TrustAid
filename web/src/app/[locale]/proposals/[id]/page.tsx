import { publicClient } from "@/lib/viem";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { ProposalClient } from "./ProposalClient";

const CONTRACT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

interface ProposalViewData {
  id: string;
  pType: number;
  proposer: string;
  createdAt: string;
  eta: string;
  expiresAt: string;
  tier: number;
  status: number;
  flagged: boolean;
  payloadHash: string;
  evidenceRoot: string;
  metadataURI: string;
  signerSetVersion: string;
  validApprovals: string;
  signers: string[];
}

export default async function ProposalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const proposalId = BigInt(id);

  try {
    const [proposal, validApprovals, signers] = await Promise.all([
      publicClient.readContract({
        address: CONTRACT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "proposals",
        args: [proposalId],
      }),
      publicClient.readContract({
        address: CONTRACT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "validApprovals",
        args: [proposalId],
      }),
      publicClient.readContract({
        address: CONTRACT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "getActiveSigners",
      }),
    ]);

    // proposals() returns a tuple (see ABI), accessed by index:
    // [id, pType, proposer, createdAt, eta, expiresAt, tier, status, flagged,
    //  payloadHash, evidenceRoot, metadataURI, signerSetVersion]
    const [
      id,
      pType,
      proposer,
      createdAt,
      eta,
      expiresAt,
      tier,
      status,
      flagged,
      payloadHash,
      evidenceRoot,
      metadataURI,
      signerSetVersion,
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

    // Zero-initialized struct when proposal does not exist.
    if (id === BigInt(0)) {
      return <ProposalClient data={null} error="notFound" />;
    }

    const data: ProposalViewData = {
      id: id.toString(),
      pType,
      proposer,
      createdAt: createdAt.toString(),
      eta: eta.toString(),
      expiresAt: expiresAt.toString(),
      tier,
      status,
      flagged,
      payloadHash,
      evidenceRoot,
      metadataURI,
      signerSetVersion: signerSetVersion.toString(),
      validApprovals: validApprovals.toString(),
      signers: signers as string[],
    };

    return <ProposalClient data={data} />;
  } catch {
    return <ProposalClient data={null} error="chainUnavailable" />;
  }
}
