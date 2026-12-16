import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { requireAuth, requireRole, type AuthenticatedRequest } from "../../lib/rbac.js";
import { recordAuditLog } from "../audit/audit.service.js";
import { prisma } from "../../lib/prisma.js";

const signatureSchema = z.object({
  proposalId: z.coerce.number().int().positive(),
  sig: z.string().min(1, "Chữ ký là bắt buộc"),
  deadline: z.coerce.bigint(),
});

export async function signaturesRoutes(app: FastifyInstance) {
  // POST /v1/signatures — lưu chữ ký EIP-712 off-chain (chỉ SIGNER)
  app.post(
    "/v1/signatures",
    { preHandler: [requireAuth(), requireRole("SIGNER")] },
    async (request: AuthenticatedRequest, reply: FastifyReply) => {
      const { proposalId, sig, deadline } = signatureSchema.parse(request.body);
      const actor = request.user?.address ?? "unknown";

      try {
        await prisma.offchainSignature.upsert({
          where: { proposalId_signer: { proposalId, signer: actor } },
          update: { sig, deadline, relayed: false },
          create: { proposalId, signer: actor, sig, deadline, relayed: false },
        });

        await recordAuditLog(
          {
            actor,
            action: "SIGNATURE_SAVE",
            subjectRef: `proposal:${proposalId}`,
            metaJson: { proposalId, deadline: deadline.toString() },
          },
          prisma,
        );

        return reply.send({ ok: true, proposalId, signer: actor, relayed: false });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Lỗi lưu chữ ký";
        return reply.code(400).send({ error: message });
      }
    },
  );
}
