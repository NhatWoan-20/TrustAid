import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { loggerOptions } from "./lib/logger.js";
import { publicRoutes } from "./modules/public/public.routes.js";
import { auditRoutes } from "./modules/audit/audit.routes.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { beneficiaryRoutes } from "./modules/beneficiaries/beneficiary.routes.js";
import { registryRoutes } from "./modules/registry/registry.routes.js";
import { evidenceRoutes } from "./modules/evidence/evidence.routes.js";
import { proposalsRoutes } from "./modules/proposals/proposals.routes.js";
import { proverRoutes } from "./modules/prover/prover.routes.js";
import { signaturesRoutes } from "./modules/signatures/signatures.routes.js";
import { relayRoutes } from "./modules/relay/relay.routes.js";
import { auditorRoutes } from "./modules/auditor/auditor.routes.js";

export function buildApp(): FastifyInstance {
  const app = Fastify({ logger: loggerOptions });

  app.register(cors, { origin: true });
  app.register(rateLimit, { max: 60, timeWindow: "1 minute" });

  app.get("/health", async () => ({ status: "ok" as const }));

  app.register(publicRoutes);
  app.register(auditRoutes);
  app.register(authRoutes, { prefix: "/v1/auth" });

  // Admin routes — RBAC enforced inside each route module
  app.register(beneficiaryRoutes);
  app.register(registryRoutes);
  app.register(evidenceRoutes);
  app.register(proposalsRoutes);
  app.register(proverRoutes);
  app.register(signaturesRoutes);
  app.register(relayRoutes);
  app.register(auditorRoutes);

  return app;
}
