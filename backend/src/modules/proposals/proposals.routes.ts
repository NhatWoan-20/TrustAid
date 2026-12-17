import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { requireAuth, requireRole, type AuthenticatedRequest } from "../../lib/rbac.js";
import { checkRateLimit } from "../../lib/rate-limit.js";
import { contentHash } from "@relief/shared";
import { recordAuditLog } from "../audit/audit.service.js";
import { prisma } from "../../lib/prisma.js";

const EIP712_DOMAIN_NAME = "ReliefVault";
const EIP712_DOMAIN_VERSION = "1";

const draftSchema = z.object({
  pType: z.coerce.number().int().min(0).max(8),
  payload: z.string(), // hex-encoded payload bytes
  evidenceRoot: z.string().regex(/^0x[0-9a-fA-F]{64}$/, "evidenceRoot phải là bytes32"),
  metadataURI: z.string().min(1),
  chainId: z.coerce.number().int().positive(),
  verifyingContract: z.string().min(1),
  deadline: z.coerce.bigint(),
});

export async function proposalsRoutes(app: FastifyInstance) {
  // POST /v1/proposals/draft — tính payloadHash + chuẩn bị typed data EIP-712 để ký
  app.post(
    "/v1/proposals/draft",
    { preHandler: [requireAuth(), requireRole("OPERATOR")] },
    async (request: AuthenticatedRequest, reply: FastifyReply) => {
      const actor = request.user?.address ?? "unknown";
      // Rate-limit riêng cho route soạn proposal (gây tải DB + on-chain)
      if (!checkRateLimit(`proposals:draft:${actor}`, 10, 60 * 1000)) {
        return reply
          .code(429)
          .send({ error: "Quá nhiều yêu cầu soạn đề xuất, vui lòng chờ và thử lại" });
      }

      try {
        const { pType, payload, evidenceRoot, metadataURI, chainId, verifyingContract } =
          draftSchema.parse(request.body);
        // payloadHash = keccak256(abi.encode(pType, payload)) trên Solidity
        // Ở backend ta dùng contentHash (keccak256 của canonical JSON) làm sự nearest equivalent;
        // contract tính payloadHash từ pType + payload, frontend đọc payloadHash từ contract sau createProposal.
        const payloadHash = contentHash({
          pType: pType as unknown as string,
          payload,
          evidenceRoot,
        });

        const typedData = {
          domain: {
            name: EIP712_DOMAIN_NAME,
            version: EIP712_DOMAIN_VERSION,
            chainId,
            verifyingContract,
          },
          types: {
            Approve: [
              { name: "id", type: "uint64" },
              { name: "payloadHash", type: "bytes32" },
              { name: "evidenceRoot", type: "bytes32" },
              { name: "signerSetVersion", type: "uint32" },
              { name: "deadline", type: "uint64" },
            ],
          },
          primaryType: "Approve",
        };

        await recordAuditLog(
          {
            actor,
            action: "PROPOSAL_DRAFT",
            subjectRef: `proposal:draft`,
            metaJson: { pType, payloadHash, evidenceRoot, metadataURI },
          },
          prisma,
        );

        return reply.send({
          payloadHash,
          evidenceRoot,
          typedData,
          message: "Draft đã sẵn sàng để ký",
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Lỗi tạo bản thảo đề xuất";
        return reply.code(400).send({ error: message });
      }
    },
  );
}
