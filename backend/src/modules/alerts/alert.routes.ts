import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { requireAuth, requireRole, type AuthenticatedRequest } from "../../lib/rbac.js";
import { checkRateLimit } from "../../lib/rate-limit.js";
import {
  ackAlert,
  listAlerts,
  listPublicAlerts,
  storeAlertAndNotify,
  evaluateAllRules,
  type EvalContext,
  type AlertConfig,
} from "./alert.service.js";
import { recordAuditLog } from "../../modules/audit/audit.service.js";
import { prisma } from "../../lib/prisma.js";

/*──────────────────────────── validation ────────────────────────────*/

const alertQuerySchema = z.object({
  rule: z.string().optional(),
  severity: z.enum(["Low", "Med", "High"]).optional(),
  ackBy: z.string().optional(),
});

/*──────────────────────────── routes ────────────────────────────*/

export async function alertRoutes(app: FastifyInstance) {
  /* GET /v1/alerts — danh sách cảnh báo (admin, có RBAC) */
  app.get(
    "/v1/alerts",
    { preHandler: [requireAuth(), requireRole("SIGNER", "GUARDIAN", "AUDITOR", "OPERATOR")] },
    async (request: AuthenticatedRequest, reply: FastifyReply) => {
      try {
        const query = alertQuerySchema.parse(request.query);
        const all = await listAlerts(prisma);
        const filtered = all.filter((a) => {
          if (query.rule && a.rule !== query.rule) return false;
          if (query.severity && a.severity !== query.severity) return false;
          if (query.ackBy && a.ackBy !== query.ackBy) return false;
          return true;
        });
        return reply.send({ alerts: filtered, count: filtered.length });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Lỗi lấy cảnh báo";
        return reply.code(400).send({ error: message });
      }
    },
  );

  /* GET /v1/alerts/public — cảnh báo công khai (không auth, rate-limit chung 60/phút/IP)
   * Chỉ trả các trường an toàn (không detailJson/proposalId/ackBy), phân trang qua ?take&?skip. */
  const publicQuerySchema = z.object({
    take: z.coerce.number().int().min(1).max(100).default(50),
    skip: z.coerce.number().int().nonnegative().default(0),
  });
  app.get("/v1/alerts/public", async (request, reply: FastifyReply) => {
    try {
      const { take, skip } = publicQuerySchema.parse(request.query);
      const alerts = await listPublicAlerts(prisma, { take, skip });
      return reply.send({ alerts, count: alerts.length });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Lỗi lấy cảnh báo công khai";
      return reply.code(500).send({ error: message });
    }
  });

  /* POST /v1/alerts/:id/ack — ghi nhận đã xử lý (SIGNER | GUARDIAN) */
  app.post(
    "/v1/alerts/:id/ack",
    { preHandler: [requireAuth(), requireRole("SIGNER", "GUARDIAN")] },
    async (request: AuthenticatedRequest, reply: FastifyReply) => {
      const paramsSchema = z.object({ id: z.string().uuid() });
      const { id } = paramsSchema.parse(request.params);
      const actor = request.user?.address ?? "unknown";

      try {
        const record = await ackAlert(id, actor, prisma);
        if (!record) {
          // Generic: không phân biệt "không tìm thấy" vs "đã ack bởi người khác" vs "không có quyền"
          // để tránh rò rỉ ID enumeration.
          return reply.code(400).send({ error: "Không thể xác nhận cảnh báo" });
        }
        return reply.send({ ok: true, id, ackBy: actor, ackedAt: record.ts });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Lỗi xác nhận cảnh báo";
        return reply.code(400).send({ error: message });
      }
    },
  );

  /* POST /v1/alerts/evaluate — đánh giá quy tắc anomalie từ context (admin, có RBAC) */
  app.post(
    "/v1/alerts/evaluate",
    { preHandler: [requireAuth(), requireRole("SIGNER", "GUARDIAN", "AUDITOR", "OPERATOR")] },
    async (request: AuthenticatedRequest, reply: FastifyReply) => {
      const bodySchema = z.object({
        proposals: z
          .array(
            z.object({
              id: z.number().int().positive(),
              type: z.string().or(z.number()),
              amount: z.string().optional().nullable(),
              payout: z.string().optional().nullable(),
              createdAt: z.string().datetime(),
              tier: z.number().int().positive(),
              categoryId: z.number().int().nonnegative().optional().nullable(),
            }),
          )
          .optional(),
        approvals: z
          .array(
            z.object({
              proposalId: z.number().int().positive(),
              signer: z.string(),
              createdAt: z.string().datetime(),
            }),
          )
          .optional(),
        dailySpendByPayoutDay: z.record(z.string(), z.string()).optional(),
        indexerLagBlocks: z.number().int().nonnegative().optional(),
        chainMismatch: z.boolean().optional(),
        nullifierConflicts: z.number().int().nonnegative().optional(),
        proofRejectRepeat: z.number().int().nonnegative().optional(),
      });

      const actor = request.user?.address ?? "unknown";
      // Rate-limit riêng cho route đánh giá anomalie (đáp cao DB + CPU)
      if (!checkRateLimit(`alerts:evaluate:${actor}`, 5, 60 * 1000)) {
        return reply
          .code(429)
          .send({ error: "Quá nhiều yêu cầu đánh giá, vui lòng chờ và thử lại" });
      }
      const parsed = bodySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: "Dữ liệu đánh giá không hợp lệ", detail: parsed.error.flatten() });
      }

      const b = parsed.data;
      // now luôn lấy từ server: không chấp nhận giá trị do client cung cấp
      // (phòng thao lập thời gian để bypass cửa sổ R1/R2).
      const now = new Date();

      const ctx: EvalContext = {
        proposals: (b.proposals ?? []).map((p) => ({
          id: p.id,
          type: p.type,
          amount: p.amount ?? null,
          payout: p.payout ?? null,
          createdAt: new Date(p.createdAt),
          tier: p.tier,
          categoryId: p.categoryId ?? null,
        })),
        approvals: (b.approvals ?? []).map((a) => ({
          proposalId: a.proposalId,
          signer: a.signer,
          createdAt: new Date(a.createdAt),
        })),
        dailySpendByPayoutDay: Object.fromEntries(
          Object.entries(b.dailySpendByPayoutDay ?? {}).map(([k, v]) => [k, BigInt(v)]),
        ),
        indexerLagBlocks: b.indexerLagBlocks ?? 0,
        chainMismatch: b.chainMismatch ?? false,
        nullifierConflicts: b.nullifierConflicts ?? 0,
        proofRejectRepeat: b.proofRejectRepeat ?? 0,
        now,
      };

      const cfg: AlertConfig = {
        burstPerHour: 5,
        windowHours: 24,
        samePayoutCount: 3,
        nearThresholdRatio: 0.6,
        largeAmount: 200_000_000n,
        oddHourStart: 22,
        oddHourEnd: 6,
        fastSignSeconds: 30,
        benchmarkMultiplier: 2,
        setTypes: [
          "SET_REGISTRY_ROOT",
          "ADD_SIGNER",
          "REMOVE_SIGNER",
          "SET_THRESHOLD_TABLE",
          "SET_LIMITS",
          "SET_GUARDIAN",
          "UNPAUSE",
          "SWEEP",
        ],
        nullifierConflict: 1,
        proofRejectRepeat: 3,
        indexerLagBlocks: 6,
        dailyLimit: 500_000_000n,
        dailyLimitRatio: 0.8,
      };

      const results = evaluateAllRules(ctx, cfg);
      const created: Array<{ rule: string; severity: string; id: string }> = [];
      for (const r of results) {
        const record = await storeAlertAndNotify(r, prisma);
        created.push({ rule: record.rule, severity: record.severity, id: record.id });
      }

      await recordAuditLog(
        {
          actor,
          action: "ALERT_EVALUATE",
          subjectRef: "alerts",
          metaJson: { rules: results.map((r) => r.rule), count: results.length },
        },
        prisma,
      );

      return reply.send({ evaluated: results.length, created });
    },
  );
}
