import Fastify, { type FastifyInstance } from "fastify";
import { loggerOptions } from "./lib/logger.js";

/** Tạo app Fastify. Tách khỏi `server.ts` để test inject được request mà không mở cổng. */
export function buildApp(): FastifyInstance {
  const app = Fastify({ logger: loggerOptions });

  app.get("/health", async () => ({ status: "ok" as const }));

  return app;
}
