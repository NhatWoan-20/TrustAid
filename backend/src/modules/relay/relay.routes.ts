import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { requireAuth, type AuthenticatedRequest } from "../../lib/rbac.js";
import { recordAuditLog } from "../audit/audit.service.js";
import { prisma } from "../../lib/prisma.js";
import { checkRateLimit } from "../../lib/rate-limit.js";
import { createWalletClient, http } from "viem";
import { localhost } from "viem/chains";
import { privateKeyToAccount } from "viem/accounts";

const relaySchema = z.object({
  proposalId: z.coerce.number().int().positive(),
  signer: z.string().min(1, "Địa chỉ signer là bắt buộc"),
  deadline: z.coerce.bigint(),
  sig: z.string().min(1, "Chữ ký là bắt buộc"),
});

export async function relayRoutes(app: FastifyInstance) {
  // POST /v1/relay/approveBySig — relayer gọi approveBySig trên-chain (yêu cầu đăng nhập, rate-limit chặt)
  app.post(
    "/v1/relay/approveBySig",
    { preHandler: requireAuth() },
    async (request: AuthenticatedRequest, reply: FastifyReply) => {
      const { proposalId, signer, deadline, sig } = relaySchema.parse(request.body);

      const actor = request.user?.address ?? "unknown";
      if (!checkRateLimit(`relay:${actor}`, 5, 60 * 1000)) {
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

        // Lấy contract address từ env hoặc hardcode fallback
        const contractAddress = process.env.CONTRACT_ADDRESS;
        if (!contractAddress) {
          return reply.code(503).send({ error: "Chưa cấu hình CONTRACT_ADDRESS" });
        }

        const account = privateKeyToAccount(relayerKey as `0x${string}`);
        const walletClient = createWalletClient({
          account,
          chain: localhost,
          transport: http(rpcUrl),
        });

        // Gọi approveBySig(id, signer, deadline, sig)
        const hash = await walletClient.writeContract({
          address: contractAddress as `0x${string}`,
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
    },
  );
}
