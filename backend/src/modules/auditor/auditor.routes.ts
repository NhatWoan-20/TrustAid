import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { requireAuth, requireRole, type AuthenticatedRequest } from "../../lib/rbac.js";
import { recordAuditLog } from "../audit/audit.service.js";
import { prisma } from "../../lib/prisma.js";

const revealSchema = z.object({
  proposalId: z.coerce.number().int().positive(),
  reasonHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/, "reasonHash phải là bytes32"),
  newEta: z.coerce.number().int().nonnegative().optional(),
});

export async function auditorRoutes(app: FastifyInstance) {
  // POST /v1/auditor/reveal — yêu cầu selective disclosure (chỉ AUDITOR), ghi audit-log
  app.post(
    "/v1/auditor/reveal",
    { preHandler: [requireAuth(), requireRole("AUDITOR")] },
    async (request: AuthenticatedRequest, reply: FastifyReply) => {
      const actor = request.user?.address ?? "unknown";

      try {
        const { proposalId, reasonHash, newEta } = revealSchema.parse(request.body);
        // Gắn cờ đề xuất
        const updateData: { flagged: boolean; eta?: Date } = { flagged: true };
        if (newEta) {
          updateData.eta = new Date(newEta * 1000);
        }
        const proposal = await prisma.proposal.update({
          where: { id: proposalId },
          data: updateData,
        });

        await recordAuditLog(
          {
            actor,
            action: "AUDITOR_REVEAL_REQUEST",
            subjectRef: `proposal:${proposalId}`,
            metaJson: { proposalId, reasonHash, newEta: newEta?.toString() ?? null },
          },
          prisma,
        );

        return reply.send({
          ok: true,
          proposalId,
          flagged: true,
          message: "Đã yêu cầu kiểm toán selective disclosure",
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Lỗi yêu cầu reveal";
        return reply.code(400).send({ error: message });
      }
    },
  );
}
