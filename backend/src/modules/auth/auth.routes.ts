import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { generateNonce, verifySiweSignature } from "./auth.service.js";
import { createSession, extractSessionToken } from "../../lib/rbac.js";

/** Đomain SIWE. Trùng với domain client dùng khi ký. */
export const SIWE_DOMAIN = process.env.SIWE_DOMAIN ?? "localhost";
export const SIWE_CHAIN_ID = Number(process.env.SIWE_CHAIN_ID ?? 31337);

const nonceSchema = z.object({
  address: z.string().min(1, "Địa chỉ ví là bắt buộc"),
});

const verifySchema = z.object({
  message: z.string().min(1, "Thông điệp SIWE là bắt buộc"),
  signature: z.string().min(1, "Chữ ký là bắt buộc"),
});

function setSessionCookie(reply: FastifyReply, token: string): void {
  reply.header(
    "Set-Cookie",
    `session_token=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=600${
      process.env.NODE_ENV === "production" ? "; Secure" : ""
    }`,
  );
}

function clearSessionCookie(reply: FastifyReply): void {
  reply.header("Set-Cookie", "session_token=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
}

export async function authRoutes(app: FastifyInstance) {
  // POST /v1/auth/nonce — lấy nonce dùng ký SIWE
  app.post("/v1/auth/nonce", async (request, reply) => {
    nonceSchema.parse(request.body);
    const nonce = generateNonce();
    return reply.send({ nonce, domain: SIWE_DOMAIN, chainId: SIWE_CHAIN_ID });
  });

  // POST /v1/auth/verify — xác thực chữ ký SIWE, trả session token
  app.post("/v1/auth/verify", async (request, reply: FastifyReply) => {
    const { message, signature } = verifySchema.parse(request.body);

    const { address, role } = await verifySiweSignature(
      message,
      signature,
      SIWE_DOMAIN,
      SIWE_CHAIN_ID,
    );

    const token = createSession(address, role);
    setSessionCookie(reply, token);
    return reply.code(200).send({ address, role });
  });

  // POST /v1/auth/logout — huỷ phiên
  app.post("/v1/auth/logout", async (request, reply: FastifyReply) => {
    const token = request.headers.cookie?.match(/(?:^|; )\s*session_token=([^;]+)/)?.[1];
    if (token) {
      const { destroySession } = await import("../../lib/rbac.js");
      destroySession(token);
    }
    clearSessionCookie(reply);
    return reply.send({ ok: true });
  });

  // GET /v1/auth/session — lấy session hiện tại (dùng cho frontend admin pages)
  app.get("/v1/auth/session", async (request, reply: FastifyReply) => {
    const { getSession } = await import("../../lib/rbac.js");
    const token = extractSessionToken(request);
    if (!token) {
      return reply.code(401).send({ error: "Chưa xác thực" });
    }
    const session = getSession(token);
    if (!session) {
      return reply.code(401).send({ error: "Phiên làm việc đã hết hạn hoặc không hợp lệ" });
    }
    return reply.send({ address: session.address, role: session.role });
  });
}
