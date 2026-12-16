import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { requireAuth, requireRole, type AuthenticatedRequest } from "../../lib/rbac.js";
import { generateProofJob } from "./prover.service.js";
import { recordAuditLog } from "../audit/audit.service.js";
import { prisma } from "../../lib/prisma.js";

const proofSchema = z.object({
  cccd: z.string(),
  salt: z.string(),
  entitlementCap: z.string(),
  regionCode: z.string(),
  campaignId: z.string(),
  roundId: z.string(),
  amount: z.string(),
  payout: z.string(),
  evidenceRoot: z.string(),
  leaves: z.array(z.string()),
  leafIndex: z.coerce.number().int().nonnegative(),
});

type JobStatus = "pending" | "done" | "failed";

const jobs = new Map<string, { status: JobStatus; result?: unknown; error?: string }>();

export async function proverRoutes(app: FastifyInstance) {
  // POST /v1/proofs — sinh bằng chứng ZK (mock snarkjs cho MVP)
  app.post(
    "/v1/proofs",
    { preHandler: [requireAuth(), requireRole("OPERATOR")] },
    async (request: AuthenticatedRequest, reply: FastifyReply) => {
      const input = proofSchema.parse(request.body);
      const actor = request.user?.address ?? "unknown";
      const jobId = cryptoRandomId();

      jobs.set(jobId, { status: "pending" });

      generateProofJob(input)
        .then((result) => {
          jobs.set(jobId, { status: "done", result });
        })
        .catch((err: unknown) => {
          jobs.set(jobId, {
            status: "failed",
            error: err instanceof Error ? err.message : "Lỗi sinh bằng chứng",
          });
        });

      await recordAuditLog(
        {
          actor,
          action: "PROOF_GENERATE",
          subjectRef: `proof:${jobId}`,
          metaJson: { campaignId: input.campaignId, roundId: input.roundId, amount: input.amount },
        },
        prisma,
      );

      return reply.code(202).send({ jobId, status: "pending" });
    },
  );

  // GET /v1/proofs/:jobId — tra cứu trạng thái và kết quả bằng chứng
  app.get(
    "/v1/proofs/:jobId",
    { preHandler: [requireAuth()] },
    async (request: AuthenticatedRequest, reply: FastifyReply) => {
      const { jobId } = request.params as { jobId: string };
      const job = jobs.get(jobId);
      if (!job) {
        return reply.code(404).send({ error: "Không tìm thấy công việc sinh bằng chứng" });
      }
      return reply.send({ jobId, ...job });
    },
  );
}

function cryptoRandomId(): string {
  const buf = cryptoRandomBytes(16);
  return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
}

function cryptoRandomBytes(size: number): Buffer {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const crypto = require("crypto");
  return crypto.randomBytes(size);
}
