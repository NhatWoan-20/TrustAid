import type { FastifyInstance } from "fastify";
import { verifyAuditChain, recordAuditLog } from "./audit.service";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function auditRoutes(app: FastifyInstance) {
  app.get("/v1/audit-log/verify", async (_request, reply) => {
    try {
      const result = await verifyAuditChain(prisma);
      return reply.send(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return reply.code(500).send({ error: message });
    }
  });

  app.post("/v1/audit-log", async (request, reply) => {
    const body = request.body as {
      actor: string;
      action: string;
      subjectRef: string;
      metaJson: Record<string, unknown>;
    };

    if (!body || !body.actor || !body.action) {
      return reply.code(400).send({ error: "Missing required audit fields" });
    }

    try {
      const entry = await recordAuditLog(
        {
          actor: body.actor,
          action: body.action,
          subjectRef: body.subjectRef || "none",
          metaJson: body.metaJson || {},
        },
        prisma,
      );
      return reply.code(201).send({
        seq: Number(entry.seq),
        hash: entry.hash,
        prevHash: entry.prevHash,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return reply.code(500).send({ error: message });
    }
  });
}
