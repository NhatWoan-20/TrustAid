import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { requireAuth, requireRole, type AuthenticatedRequest } from "../../lib/rbac.js";
import { processEvidenceUpload } from "./evidence.service.js";
import { recordAuditLog } from "../audit/audit.service.js";
import { prisma } from "../../lib/prisma.js";

const evidenceSchema = z.object({
  docType: z.string().regex(/^[a-zA-Z0-9_-]+$/, "Loại chứng từ không hợp lệ"),
  createdBy: z.string().min(1),
});

export async function evidenceRoutes(app: FastifyInstance) {
  // POST /v1/evidence — tải chứng từ, kiểm tra MIME + magic bytes, tính hash, trả leafHash
  app.post(
    "/v1/evidence",
    { preHandler: [requireAuth(), requireRole("OPERATOR")] },
    async (request: AuthenticatedRequest, reply: FastifyReply) => {
      const actor = request.user?.address ?? "unknown";

      try {
        const parts = await (request as unknown as { files: () => Promise<unknown[]> }).files();
        if (!parts || parts.length === 0) {
          return reply.code(400).send({ error: "Không có tệp được tải lên" });
        }

        const part = parts[0] as { file: AsyncIterable<Uint8Array>; mimetype: string };
        const docType = (request.body as unknown as { docType?: string })?.docType;
        const createdBy = (request.body as unknown as { createdBy?: string })?.createdBy ?? actor;

        const parsed = evidenceSchema.safeParse({ docType, createdBy });
        if (!parsed.success) {
          return reply.code(400).send({ error: "Thông tin chứng từ không hợp lệ" });
        }

        const buffers: Buffer[] = [];
        for await (const chunk of part.file) {
          buffers.push(Buffer.from(chunk as Uint8Array));
        }
        const buffer = Buffer.concat(buffers);

        const result = processEvidenceUpload({
          mimetype: part.mimetype,
          size: buffer.length,
          buffer,
          docType: parsed.data.docType,
          createdBy: parsed.data.createdBy,
        });

        await prisma.evidenceFile.create({
          data: {
            docType: result.docType,
            fileHash: result.fileHash,
            leafHash: result.leafHash,
            storageKey: result.storageKey,
            createdBy: result.createdBy,
          },
        });

        await recordAuditLog(
          {
            actor,
            action: "EVIDENCE_UPLOAD",
            subjectRef: result.storageKey,
            metaJson: {
              docType: result.docType,
              fileHash: result.fileHash,
              leafHash: result.leafHash,
            },
          },
          prisma,
        );

        return reply.send({
          storageKey: result.storageKey,
          fileHash: result.fileHash,
          keccakHash: result.keccakHash,
          leafHash: result.leafHash,
          docType: result.docType,
          createdBy: result.createdBy,
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Lỗi tải chứng từ";
        return reply.code(400).send({ error: message });
      }
    },
  );
}
