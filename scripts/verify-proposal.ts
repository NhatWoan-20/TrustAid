#!/usr/bin/env tsx
/* eslint-disable no-console */
/**
 * scripts/verify-proposal.ts
 *
 * CLI độc lập: xác minh đề xuất trên chuỗi cho Relief Vault.
 *
 * Tính năng:
 *  1. Đọc đề xuất từ chain (proposals(id)) độc lập với UI.
 *  2. Tính lại payloadHash = keccak256(abi.encode(pType, payload)) và so sánh với giá trị chain lưu.
 *  3. Xác minh chữ ký EIP-712 (Approve typed data) — khôi phục địa chỉ signer từ chữ ký.
 *  4. Kiểm tra quorum (validApprovals >= ngưỡng theo tier/pType/profile).
 *  5. Kiểm tra ETA / hạn chót thực thi.
 *
 * Usage:
 *   npx tsx scripts/verify-proposal.ts <proposalId> --signer <addr> --sig <hex>
 *     [--deadline <uint64>] [--rpc-url <url>] [--contract <addr>] [--chain-id <id>] [--json]
 *
 * Ví dụ:
 *   npx tsx scripts/verify-proposal.ts 42 --signer 0x7099... --sig 0xabcd... --json
 *
 * Lưu ý: toàn bộ CLI dùng `console` làm giao diện đầu ra, do tắt rule `no-console` cho file này.
 */

import {
  createPublicClient,
  http,
  keccak256,
  encodeAbiParameters,
  recoverAddress,
  hashTypedData,
} from "viem";
import { readFileSync } from "fs";
import { Buffer } from "buffer";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

// ── Constants ──────────────────────────────────────────────────────────
const DEFAULT_RPC_URL = "http://127.0.0.1:8545";
const DEFAULT_CHAIN_ID = 31337;
const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const DEPLOYMENTS_PATH = join(SCRIPT_DIR, "../contracts/deployments/localhost.json");

// Proposal status (phải khớp Solidity enum):
// 0: Pending, 1: Queued, 2: Executed, 3: Cancelled, 4: Expired, 5: Vetoed
const PROPOSAL_STATUS: Record<number, string> = {
  0: "Pending",
  1: "Queued",
  2: "Executed",
  3: "Cancelled",
  4: "Expired",
  5: "Vetoed",
};

const PROPOSAL_TYPE: Record<number, string> = {
  0: "DISBURSE",
  1: "SET_REGISTRY_ROOT",
  2: "ADD_SIGNER",
  3: "REMOVE_SIGNER",
  4: "SET_THRESHOLD_TABLE",
  5: "SET_LIMITS",
  6: "SET_GUARDIAN",
  7: "UNPAUSE",
  8: "SWEEP",
};

// ── Minimal ABI (chỉ các hàm cần thiết để verify) ──────────────────────
const CONTRACT_ABI = [
  {
    inputs: [{ internalType: "uint64", name: "id", type: "uint64" }],
    name: "proposals",
    outputs: [
      { internalType: "uint64", name: "id", type: "uint64" },
      { internalType: "uint8", name: "pType", type: "uint8" },
      { internalType: "address", name: "proposer", type: "address" },
      { internalType: "uint64", name: "createdAt", type: "uint64" },
      { internalType: "uint64", name: "eta", type: "uint64" },
      { internalType: "uint64", name: "expiresAt", type: "uint64" },
      { internalType: "uint8", name: "tier", type: "uint8" },
      { internalType: "uint8", name: "status", type: "uint8" },
      { internalType: "bool", name: "flagged", type: "bool" },
      { internalType: "bytes32", name: "payloadHash", type: "bytes32" },
      { internalType: "bytes32", name: "evidenceRoot", type: "bytes32" },
      { internalType: "string", name: "metadataURI", type: "string" },
      { internalType: "uint64", name: "signerSetVersion", type: "uint64" },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "uint64", name: "id", type: "uint64" }],
    name: "proposalPayloads",
    outputs: [{ internalType: "bytes", name: "", type: "bytes" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "eip712Domain",
    outputs: [
      { internalType: "bytes1", name: "fields", type: "bytes1" },
      { internalType: "string", name: "name", type: "string" },
      { internalType: "string", name: "version", type: "string" },
      { internalType: "uint256", name: "chainId", type: "uint256" },
      { internalType: "address", name: "verifyingContract", type: "address" },
      { internalType: "bytes32", name: "salt", type: "bytes32" },
      { internalType: "uint256[]", name: "extensions", type: "uint256[]" },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "uint64", name: "id", type: "uint64" }],
    name: "validApprovals",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "getActiveSigners",
    outputs: [{ internalType: "address[]", name: "", type: "address[]" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "profile",
    outputs: [{ internalType: "uint8", name: "", type: "uint8" }],
    stateMutability: "view",
    type: "function",
  },
] as const;

// ── Helpers ────────────────────────────────────────────────────────────
type Address = `0x${string}`;

function loadContractAddress(): Address {
  try {
    const data = JSON.parse(readFileSync(DEPLOYMENTS_PATH, "utf-8"));
    const addr = data.demo?.contracts?.ReliefVault;
    if (!addr) throw new Error("Không tìm thấy ReliefVault trong localhost.json");
    return addr as Address;
  } catch (err) {
    throw new Error(`Không đọc được địa chỉ hợp đồng`, { cause: err });
  }
}

function formatAddress(addr: Address): string {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function getThresholdAndDelay(
  tier: number,
  pType: number,
  profile: number,
): { threshold: bigint; delay: bigint } {
  // Phải khớp với Solidity _getThresholdAndDelay (ReliefVault.sol)
  const isDisburse = pType === 0; // DISBURSE
  if (isDisburse) {
    if (profile === 1) {
      // Prod (docs/02 §5): T1 1h, T2 12h, T3 48h
      if (tier === 1) return { threshold: 3n, delay: 3600n };
      if (tier === 2) return { threshold: 4n, delay: 43200n };
      return { threshold: 5n, delay: 172800n };
    }
    // Demo: T1 60s, T2 120s, T3 180s
    if (tier === 1) return { threshold: 3n, delay: 60n };
    if (tier === 2) return { threshold: 4n, delay: 120n };
    return { threshold: 5n, delay: 180n };
  }
  // Đề xuất quản trị (phi désbursement): ngưỡng tier-2, delay tuỳ profile
  const govDelay = profile === 1 ? 43200n : 120n;
  return { threshold: 4n, delay: govDelay };
}

// ── CLI argument parsing ───────────────────────────────────────────────
function getOpt(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 1 >= args.length) return undefined;
  return args[idx + 1];
}

// ── Main ───────────────────────────────────────────────────────────────
async function main() {
  const args = process.argv.slice(2);

  const proposalIdArg = args[0];
  if (!proposalIdArg || proposalIdArg.startsWith("--")) {
    console.error(
      "Usage: npx tsx scripts/verify-proposal.ts <proposalId> --signer <addr> --sig <hex> [--deadline <n>] [--rpc-url <url>] [--contract <addr>] [--chain-id <id>] [--json]",
    );
    process.exit(1);
  }

  const proposalId = BigInt(proposalIdArg);
  const json = args.includes("--json");

  const signer = getOpt(args, "--signer");
  const sig = getOpt(args, "--sig");
  const deadlineStr = getOpt(args, "--deadline");
  const rpcUrl = getOpt(args, "--rpc-url") ?? DEFAULT_RPC_URL;
  const contractAddress = getOpt(args, "--contract") ?? loadContractAddress();
  const chainId = Number(getOpt(args, "--chain-id") ?? DEFAULT_CHAIN_ID);

  const deadline = deadlineStr ? BigInt(deadlineStr) : 0n;

  const publicClient = createPublicClient({
    chain: undefined as unknown as never,
    transport: http(rpcUrl),
  });

  if (json) {
    console.log(JSON.stringify({ step: "connect", rpcUrl, contractAddress, chainId }, null, 2));
  } else {
    console.log(`🔗 RPC: ${rpcUrl}`);
    console.log(`📄 Hợp đồng: ${contractAddress}`);
    console.log(`🆔 Đề xuất: #${proposalId}`);
    console.log("");
  }

  try {
    const proposal = await publicClient.readContract({
      address: contractAddress,
      abi: CONTRACT_ABI,
      functionName: "proposals",
      args: [proposalId],
    });

    // proposals(id) trả về tuple theo thứ tự ABI (không có key tên):
    // [id, pType, proposer, createdAt, eta, expiresAt, tier, status, flagged, payloadHash, evidenceRoot, metadataURI, signerSetVersion]
    const [
      propId,
      pType,
      proposer,
      propCreatedAt,
      propEta,
      propExpiresAt,
      propTier,
      propStatus,
      propFlagged,
      propPayloadHash,
      propEvidenceRoot,
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      _metadataURI,
      propSignerSetVersion,
    ] = proposal as unknown as [
      bigint,
      number,
      Address,
      bigint,
      bigint,
      bigint,
      number,
      number,
      boolean,
      `0x${string}`,
      `0x${string}`,
      string,
      bigint,
    ];
    const exists = propId > 0n;
    if (!exists) {
      console.error(`❌ Đề xuất #${proposalId} không tồn tại trên chuỗi.`);
      process.exit(1);
    }

    // 2. Đọc payload để tính lại payloadHash độc lập (không dựa vào UI)
    const payloadBytes = await publicClient.readContract({
      address: contractAddress,
      abi: CONTRACT_ABI,
      functionName: "proposalPayloads",
      args: [proposalId],
    });

    // payloadHash = keccak256(abi.encode(pType, payload)) — khớp ReliefVault.createProposal
    let recomputedPayloadHash: `0x${string}`;
    let payloadHashMatch = false;
    try {
      const hexPayload =
        typeof payloadBytes === "string"
          ? payloadBytes
          : `0x${Buffer.from(payloadBytes).toString("hex")}`;
      recomputedPayloadHash = keccak256(
        encodeAbiParameters([{ type: "uint8" }, { type: "bytes" }], [pType, hexPayload]),
      );
      payloadHashMatch = recomputedPayloadHash === propPayloadHash;
    } catch (err: unknown) {
      throw new Error(`Không tính lại được payloadHash`, { cause: err });
    }

    // 3. Đọc domain EIP-712 từ chain
    // eip712Domain trả về tuple theo thứ tự ABI (không có key tên):
    // [fields, name, version, chainId, verifyingContract, salt, extensions]
    const domainRaw = await publicClient.readContract({
      address: contractAddress,
      abi: CONTRACT_ABI,
      functionName: "eip712Domain",
      args: [],
    });
    const [, domainName, domainVersion, domainChainId, domainVerifyingContract, domainSalt] =
      domainRaw as unknown as [unknown, string, string, bigint, Address, `0x${string}`, unknown];

    // ── EIP-712 verify (chỉ khi có --signer và --sig) ──────────────────
    let recovered: Address | null = null;
    let sigValid = false;
    let typedDataHash: `0x${string}` | null = null;
    if (signer && sig) {
      const typedData = {
        domain: {
          name: domainName,
          version: domainVersion,
          chainId: domainChainId,
          verifyingContract: domainVerifyingContract,
          salt: domainSalt,
        },
        types: {
          Approve: [
            { name: "id", type: "uint64" },
            { name: "payloadHash", type: "bytes32" },
            { name: "evidenceRoot", type: "bytes32" },
            { name: "signerSetVersion", type: "uint32" },
            { name: "deadline", type: "uint64" },
          ],
          EIP712Domain: [
            { name: "name", type: "string" },
            { name: "version", type: "string" },
            { name: "chainId", type: "uint256" },
            { name: "verifyingContract", type: "address" },
            { name: "salt", type: "bytes32" },
          ],
        },
        primaryType: "Approve",
        message: {
          id: propId,
          payloadHash: propPayloadHash,
          evidenceRoot: propEvidenceRoot,
          signerSetVersion: propSignerSetVersion,
          deadline,
        },
      };

      typedDataHash = hashTypedData(typedData);

      try {
        recovered = await recoverAddress({
          hash: typedDataHash,
          signature: sig as `0x${string}`,
        });
        sigValid = recovered === signer;
      } catch {
        // chữ ký không thể khôi phục → không hợp lệ
        sigValid = false;
      }
    }

    // 4. Đọc quorum & active signers
    const validApprovals = await publicClient.readContract({
      address: contractAddress,
      abi: CONTRACT_ABI,
      functionName: "validApprovals",
      args: [proposalId],
    });

    const activeSigners = await publicClient.readContract({
      address: contractAddress,
      abi: CONTRACT_ABI,
      functionName: "getActiveSigners",
      args: [],
    });

    const profile = await publicClient.readContract({
      address: contractAddress,
      abi: CONTRACT_ABI,
      functionName: "profile",
      args: [],
    });

    // ── Quorum ───────────────────────────────────────────────────────
    const { threshold } = getThresholdAndDelay(propTier, pType, Number(profile));
    const quorumMet = validApprovals >= threshold;

    // ── ETA / thời gian ─────────────────────────────────────────────
    const now = Math.floor(Date.now() / 1000);
    const notExpired = now <= Number(propExpiresAt);
    const readyToExecute = now >= Number(propEta);

    // ── Kết quả ──────────────────────────────────────────────────────
    const result = {
      proposalId: propId.toString(),
      pType: PROPOSAL_TYPE[pType] ?? `UNKNOWN(${pType})`,
      tier: propTier,
      status: PROPOSAL_STATUS[propStatus] ?? `UNKNOWN(${propStatus})`,
      flagged: propFlagged,
      proposer: formatAddress(proposer),
      createdAt: new Date(Number(propCreatedAt) * 1000).toISOString(),
      eta: Number(propEta) > 0 ? new Date(Number(propEta) * 1000).toISOString() : null,
      expiresAt: new Date(Number(propExpiresAt) * 1000).toISOString(),
      payloadHash: propPayloadHash,
      recomputedPayloadHash,
      payloadHashMatch,
      evidenceRoot: propEvidenceRoot,
      signerSetVersion: propSignerSetVersion.toString(),
      domain: {
        name: domainName,
        version: domainVersion,
        chainId: domainChainId.toString(),
        verifyingContract: domainVerifyingContract,
      },
      typedDataHash,
      signer,
      recoveredSigner: recovered ?? null,
      signatureValid: sigValid,
      deadline: deadline.toString(),
      validApprovals: validApprovals.toString(),
      threshold: threshold.toString(),
      quorumMet,
      activeSignersCount: activeSigners.length,
      activeSigners: activeSigners.map(formatAddress),
      profile: Number(profile),
      notExpired,
      readyToExecute,
      now: new Date(now * 1000).toISOString(),
    };

    if (json) {
      console.log(JSON.stringify(result, null, 2));
      const sigOk = !signer || result.signatureValid;
      const ok = result.payloadHashMatch && sigOk && result.quorumMet && result.notExpired;
      process.exit(ok ? 0 : 1);
    }

    console.log("═══════════════════════════════════════════════════════════");
    console.log("  KẾT QUẢ XÁC MINH ĐỀ XUẤT");
    console.log("═══════════════════════════════════════════════════════════");
    console.log(`  Đề xuất      : #${result.proposalId}`);
    console.log(`  Loại         : ${result.pType}`);
    console.log(`  Tier         : ${result.tier}`);
    console.log(`  Trạng thái   : ${result.status} ${result.flagged ? " (đã gắn cờ)" : ""}`);
    console.log(`  Người lập    : ${result.proposer}`);
    console.log(`  Tạo lúc      : ${result.createdAt}`);
    console.log(`  ETA          : ${result.eta ?? "—"}`);
    console.log(`  Hết hạn      : ${result.expiresAt}`);
    console.log(`  SignerSetVer : ${result.signerSetVersion}`);
    console.log("");
    console.log("── PayloadHash (độc lập UI) ─────────────────────────────");
    console.log(`  Chain        : ${result.payloadHash}`);
    console.log(`  Tính lại     : ${result.recomputedPayloadHash}`);
    console.log(`  Khớp         : ${result.payloadHashMatch ? "✅ Có" : "❌ KHÔNG"}`);
    console.log("");
    if (signer || sig) {
      console.log("── EIP-712 chữ ký ───────────────────────────────────────");
      console.log(`  Signer yêu cầu : ${signer ?? "(chưa cung cấp)"}`);
      console.log(`  Khôi phục từ sig : ${recovered ?? "—"}`);
      console.log(`  Hợp lệ         : ${sigValid ? "✅ Có" : "❌ KHÔNG"}`);
      console.log(`  Deadline       : ${result.deadline}`);
      console.log(`  TypedDataHash  : ${result.typedDataHash}`);
      console.log("");
    }
    console.log("── Quorum ───────────────────────────────────────────────");
    console.log(`  Phiếu hợp lệ   : ${result.validApprovals} / cần ${result.threshold}`);
    console.log(`  Đủ quorum      : ${result.quorumMet ? "✅ Có" : "❌ Chưa"}`);
    console.log(`  Signer đang hoạt động : ${result.activeSignersCount}`);
    console.log("");
    console.log("── Thời gian ────────────────────────────────────────────");
    console.log(`  Hiện tại     : ${result.now}`);
    console.log(`  Còn hạn      : ${result.notExpired ? "✅ Có" : "❌ Hết hạn"}`);
    console.log(`  Đã đến ETA   : ${result.readyToExecute ? "✅ Có" : "⏳ Chưa chờ"}`);
    console.log("");
    const sigOk = !signer || result.signatureValid;
    const allOk = result.payloadHashMatch && sigOk && result.quorumMet && result.notExpired;
    console.log(
      `  TỔNG KẾT     : ${
        allOk ? "✅ ĐỀ XUẤT HỢP LỆ, SẴN SẮNG THỰC HIỆN" : "❌ CÓ VẤN ĐỀ — xem chi tiết trên"
      }`,
    );
    console.log("═══════════════════════════════════════════════════════════");
    process.exit(allOk ? 0 : 1);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    if (json) {
      console.log(JSON.stringify({ error: message }, null, 2));
    } else {
      console.error(`❌ Lỗi: ${message}`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Lỗi không mong đợi:", err);
  process.exit(1);
});
