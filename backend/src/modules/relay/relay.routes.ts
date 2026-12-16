import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { requireAuth, type AuthenticatedRequest } from "../../lib/rbac.js";
import { recordAuditLog } from "../audit/audit.service.js";
import { prisma } from "../../lib/prisma.js";
import { createPublicClient, http, createWalletClient, parseEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const relaySchema = z.object({
  proposalId: z.coerce.number().int().positive(),
  signer: z.string().min(1, "Địa chỉ signer là bắt buộc"),
  deadline: z.coerce.bigint(),
  sig: z.string().min(1, "Chữ ký là bắt buộc"),
});

// Rate-limit riêng cho relay (nhẹ hơn global 60/phút để không chặn người dùng thường)
const relayTimestamps = new Map<string, number[]>();
const RELAY_MAX_PER_MIN = 10;

function checkRelayRateLimit(key: string): boolean {
  const now = Date.now();
  const windowStart = now - 60 * 1000;
  const stamps = (relayTimestamps.get(key) ?? []).filter((t) => t > windowStart);
  if (stamps.length >= RELAY_MAX_PER_MIN) return false;
  stamps.push(now);
  relayTimestamps.set(key, stamps);
  return true;
}

export async function relayRoutes(app: FastifyInstance) {
  // POST /v1/relay/approveBySig — relayer gọi approveBySig trên-chain (bất kỳ role, rate-limit)
  app.post("/v1/relay/approveBySig", async (request: AuthenticatedRequest, reply: FastifyReply) => {
    const { proposalId, signer, deadline, sig } = relaySchema.parse(request.body);

    const actor = request.user?.address ?? "anonymous";
    if (!checkRelayRateLimit(`relay:${actor}`)) {
      return reply.code(429).send({ error: "Quá nhiều yêu cầu relay, vui lòng chờ và thử lại" });
    }

    const relayerKey = process.env.RELAYER_PRIVATE_KEY;
    if (!relayerKey) {
      // Không có relayer key: trả về lỗi rõ ràng, frontend có thể tự gửi tx trực tiếp
      return reply.code(503).send({
        error: "Relayer chưa được cấu hình",
        hint: "Vui lòng gửi giao dịch approveBySig trực tiếp từ ví của bạn",
      });
    }

    try {
      const rpcUrl = process.env.RPC_URL ?? "http://127.0.0.1:8545";
      const chainId = Number(process.env.CHAIN_ID ?? 31337);

      // Lấy contract address từ env hoặc hardcode fallback
      const contractAddress = process.env.CONTRACT_ADDRESS;
      if (!contractAddress) {
        return reply.code(503).send({ error: "Chưa cấu hình CONTRACT_ADDRESS" });
      }

      const account = privateKeyToAccount(relayerKey as `0x${string}`);
      const publicClient = createPublicClient({ chain: undefined as any, transport: http(rpcUrl) });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const walletClient = createWalletClient({
        account,
        chain: undefined as any,
        transport: http(rpcUrl),
      });

      // Gọi approveBySig(id, signer, deadline, sig)
      const hash = await walletClient.writeContract({
        address: contractAddress as `0x${string}`,
        chain: undefined as any,
        functionName: "approveBySig",
        abi: [
          {
            inputs: [
              { internalType: "uint64", name: "id", type: "uint64" },
              { internalType: "address", name: "signer", type: "address" },
              { internalType: "uint64", name: "deadline", type: "uint64" },
              { internalType: "bytes", name: "sig", type: "bytes" },
            ],
            name: "approveBySig",
            outputs: [],
            stateMutability: "nonpayable",
            type: "function",
          },
        ],
        args: [BigInt(proposalId), signer as `0x${string}`, deadline, sig as `0x${string}`],
      });

      await prisma.offchainSignature.updateMany({
        where: { proposalId, signer },
        data: { relayed: true },
      });

      await recordAuditLog(
        {
          actor: "relayer",
          action: "RELAY_APPROVE_BY_SIG",
          subjectRef: `proposal:${proposalId}`,
          metaJson: { proposalId, signer, txHash: hash },
        },
        prisma,
      );

      return reply.send({ ok: true, txHash: hash, proposalId, signer });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Lỗi relay approveBySig";
      return reply.code(400).send({ error: message });
    }
  });
}
