import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { requireAuth, requireRole, type AuthenticatedRequest } from "../../lib/rbac.js";
import { processBeneficiaryImport } from "./beneficiary.service.js";
import { recordAuditLog } from "../audit/audit.service.js";
import { prisma } from "../../lib/prisma.js";

const importSchema = z.object({
  rows: z.array(
    z.object({
      fullName: z.string().min(1),
      cccd: z.string().regex(/^\d{9,12}$/, "Invalid CCCD format"),
      phone: z.string().min(8),
      address: z.string().min(1),
      salt: z.string().min(1),
      entitlementCap: z.string().regex(/^\d+$/, "Invalid entitlement cap"),
      regionCode: z.string().regex(/^\d+$/, "Invalid region code"),
    }),
  ),
  kek: z.string().min(1, "KEK là bắt buộc"),
  registryVersion: z.coerce.number().int().positive(),
});

export async function beneficiaryRoutes(app: FastifyInstance) {
  // POST /v1/beneficiaries/import — import danh sách thụ hưởng, mã hoá PII, dựng leaf
  app.post(
    "/v1/beneficiaries/import",
    { preHandler: [requireAuth(), requireRole("OPERATOR")] },
    async (request: AuthenticatedRequest, reply: FastifyReply) => {
      const actor = request.user?.address ?? "unknown";

      try {
        const { rows, kek, registryVersion } = importSchema.parse(request.body);
        const kekBuffer = Buffer.from(kek, "base64");
        if (kekBuffer.length !== 32) {
          return reply.code(400).send({ error: "KEK phải là 32 byte (base64)" });
        }

        const result = await processBeneficiaryImport(rows, kekBuffer, registryVersion);

        // Lưu các beneficiary mã hoá vào DB (không chứa PII toàn vẹn)
        for (const eb of result.encryptedBeneficiaries) {
          await prisma.beneficiary.create({
            data: {
              registryVersion: eb.registryVersion,
              leafIndex: eb.leafIndex,
              leaf: eb.leaf.toString(),
              piiEnc: eb.piiEnc as unknown as Uint8Array<ArrayBuffer>,
              piiNonce: eb.piiNonce as unknown as Uint8Array<ArrayBuffer>,
              piiTag: eb.piiTag as unknown as Uint8Array<ArrayBuffer>,
              dekWrapped: eb.dekWrapped as unknown as Uint8Array<ArrayBuffer>,
              kekId: eb.kekId,
              secretEnc: eb.secretEnc as unknown as Uint8Array<ArrayBuffer>,
              secretNonce: eb.secretNonce as unknown as Uint8Array<ArrayBuffer>,
              secretTag: eb.secretTag as unknown as Uint8Array<ArrayBuffer>,
              entitlementCap: eb.entitlementCap,
              regionCode: eb.regionCode,
            },
          });
        }

        await recordAuditLog(
          {
            actor,
            action: "BENEFICIARY_IMPORT",
            subjectRef: `registry:${registryVersion}`,
            metaJson: { leafCount: result.publicRegistryFile.leafCount, registryVersion },
          },
          prisma,
        );

        // Trả về DTO công khai: KHÔNG chứa PII, chỉ chứa mã băm lá + root
        return reply.send({
          registryVersion: result.publicRegistryFile.version,
          root: result.publicRegistryFile.root,
          leafCount: result.publicRegistryFile.leafCount,
          payloadForSetRegistryRoot: result.payloadForSetRegistryRoot,
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Lỗi xử lý CSV";
        return reply.code(400).send({ error: message });
      }
    },
  );
}
