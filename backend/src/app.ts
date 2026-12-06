import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { loggerOptions } from "./lib/logger.js";
import { publicRoutes } from "./modules/public/public.routes.js";
import { auditRoutes } from "./modules/audit/audit.routes.js";

export function buildApp(): FastifyInstance {
  const app = Fastify({ logger: loggerOptions });

  app.register(cors, { origin: true });
  app.register(rateLimit, { max: 60, timeWindow: "1 minute" });

  app.get("/health", async () => ({ status: "ok" as const }));

  app.register(publicRoutes);
  app.register(auditRoutes);

  return app;
}
