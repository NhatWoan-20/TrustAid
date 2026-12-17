import type { FastifyInstance } from "fastify";
import Fastify from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { loggerOptions } from "./lib/logger.js";
import { getAllowedOrigins, type Env } from "./lib/env.js";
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
import { alertRoutes } from "./modules/alerts/alert.routes.js";

type AppEnv = Pick<Env, "NODE_ENV" | "ALLOWED_ORIGINS">;

const defaultAppEnv: AppEnv = {
  NODE_ENV: "development",
  ALLOWED_ORIGINS: "http://localhost:3000",
};

export function buildApp(env?: AppEnv): FastifyInstance {
  const resolvedEnv = env ?? defaultAppEnv;
  const app = Fastify({ logger: loggerOptions });

  const allowedOrigins = getAllowedOrigins(resolvedEnv);
  app.register(cors, {
    origin: (
      origin: string | undefined,
      cb: (
        err: Error | null,
        allowed: boolean | string | RegExp | (boolean | string | RegExp)[],
      ) => void,
    ) => {
      // Cho phép request không có origin (curl, mobile, postman)
      if (!origin) return cb(null, true);
      if (allowedOrigins.includes(origin)) return cb(null, true);
      return cb(new Error("Không được phép gọi API từ origin này"), false);
    },
    credentials: true,
  });

  // Rate-limit toàn cục: 60 request/phút/IP
  app.register(rateLimit, { max: 60, timeWindow: "1 minute" });

  // Security headers áp cho mọi phản hồi
  app.addHook("onSend", async (_request, reply) => {
    const isProd = resolvedEnv.NODE_ENV === "production";
    const csp = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
      "img-src 'self' data:",
      "connect-src 'self'",
      "font-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "form-action 'self'",
    ].join("; ");

    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Referrer-Policy", "no-referrer");
    reply.header("Content-Security-Policy", csp);
    if (isProd) {
      reply.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
  });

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
  app.register(alertRoutes);

  return app;
}
