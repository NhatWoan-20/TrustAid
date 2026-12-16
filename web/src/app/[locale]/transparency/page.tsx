import { publicClient } from "@/lib/viem";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { TransparencyClient } from "./TransparencyClient";

const VAULT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

// Danh sách sự kiện dùng làm audit-log anchors.
const AUDIT_EVENTS = [
  "ProposalCreated",
  "Approved",
  "ApprovalRevoked",
  "Queued",
  "Executed",
  "Vetoed",
  "Flagged",
  "Cancelled",
  "Expired",
  "Donated",
  "CampaignCreated",
  "LimitsSet",
  "SignerAdded",
  "SignerRemoved",
  "RoleGranted",
  "RoleRevoked",
  "Paused",
  "Unpaused",
  "EmergencySignerRemoved",
] as const;

interface AuditLogEntry {
  seq: number;
  event: string;
  txHash: string;
  blockNumber: bigint;
  fromSeq: number;
  toSeq: number;
  anchorHash: string;
}

interface TransparencyData {
  auditLogs: AuditLogEntry[];
  signers: string[];
  guardians: string[];
  auditors: string[];
}

export default async function TransparencyPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  await params;

  try {
    // Đọc danh sách người ký đang hoạt động.
    const activeSigners = (await publicClient.readContract({
      address: VAULT_ADDRESS,
      abi: reliefVaultAbi,
      functionName: "getActiveSigners",
    })) as unknown as string[];

    // Lấy audit log từ các sự kiện on-chain.
    const events = await publicClient.getContractEvents({
      address: VAULT_ADDRESS,
      abi: reliefVaultAbi,
      eventName: AUDIT_EVENTS,
      fromBlock: BigInt(0),
    } as unknown as Parameters<typeof publicClient.getContractEvents>[0]);

    // Sắp xếp theo block desc và gán số thứ tự.
    events.sort((a, b) =>
      Number(BigInt(b.blockNumber ?? BigInt(0)) - BigInt(a.blockNumber ?? BigInt(0))),
    );

    const auditLogs: AuditLogEntry[] = events.map((e, i) => ({
      seq: i + 1,
      event: (e as { eventName?: string }).eventName ?? "Unknown",
      txHash: (e.transactionHash ?? "") as `0x${string}`,
      blockNumber: e.blockNumber ?? BigInt(0),
      fromSeq: i + 1,
      toSeq: i + 1,
      anchorHash: (e.transactionHash ?? "") as `0x${string}`, // anchor = tx hash làm anchor
    }));

    const data: TransparencyData = {
      auditLogs,
      signers: activeSigners,
      guardians: ["0x976EA74026E726554dB657fA54763abd0C3a0aa9"], // từ localhost.json
      auditors: ["0x14dC79964da2C08b23698B3D3cc7Ca32193d9955"], // từ localhost.json
    };

    return <TransparencyClient data={data} />;
  } catch {
    return <TransparencyClient data={null} error="chainUnavailable" />;
  }
}
