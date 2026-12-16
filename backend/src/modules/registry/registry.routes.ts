import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { requireAuth, requireRole, type AuthenticatedRequest } from "../../lib/rbac.js";
import { computeKeccakMerkleRoot } from "../../lib/merkle.js";
import { recordAuditLog } from "../audit/audit.service.js";
import { prisma } from "../../lib/prisma.js";

const buildSchema = z.object({
  version: z.coerce.number().int().positive(),
  leaves: z.array(z.string().regex(/^0x[0-9a-fA-F]{64}$/, "Leaf phải là bytes32 hex")),
});

export async function registryRoutes(app: FastifyInstance) {
  // POST /v1/registry/build — dựng cây Merkle từ danh sách lá, trả root + payload SET_REGISTRY_ROOT
  app.post(
    "/v1/registry/build",
    { preHandler: [requireAuth(), requireRole("OPERATOR")] },
    async (request: AuthenticatedRequest, reply: FastifyReply) => {
      const actor = request.user?.address ?? "unknown";

      try {
        const { version, leaves } = buildSchema.parse(request.body);
        const root = computeKeccakMerkleRoot(leaves as unknown as `0x${string}`[]);

        await recordAuditLog(
          {
            actor,
            action: "REGISTRY_BUILD",
            subjectRef: `registry:${version}`,
            metaJson: { leafCount: leaves.length, root },
          },
          prisma,
        );

        // Upsert registry version
        await prisma.registryVersion.upsert({
          where: { version },
          update: { root, leafCount: leaves.length, revoked: false },
          create: { version, root, leafCount: leaves.length, publishedFileHash: "" },
        });

        return reply.send({
          version,
          root,
          leafCount: leaves.length,
          payloadForSetRegistryRoot: {
            version,
            root,
            leafCount: leaves.length,
          },
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Lỗi dựng danh sách thụ hưởng";
        return reply.code(400).send({ error: message });
      }
    },
  );
}
