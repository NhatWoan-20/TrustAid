import crypto from "crypto";
import type { FastifyReply, FastifyRequest } from "fastify";

/** Phiên làm việc SIWE trong bộ nhớ (MVP). */
const sessions = new Map<string, { address: string; role: string; expiresAt: number }>();

const SESSION_TTL_MS = 10 * 60 * 1000; // 10 phút

/** Yêu cầu client dùng: loại bỏ prefix "Bearer " nếu có. */
export function extractSessionToken(request: FastifyRequest): string | undefined {
  const auth = request.headers.authorization;
  if (auth && /^Bearer\s/i.test(auth)) {
    return auth.replace(/^Bearer\s/i, "").trim();
  }
  // Fallback cookie cho trình duyệt
  const cookie = request.headers.cookie;
  if (cookie) {
    const match = cookie.match(/(?:^|; )\s*session_token=([^;]+)/);
    if (match) return match[1];
  }
  return undefined;
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function createSession(address: string, role: string): string {
  const token = generateSessionToken();
  sessions.set(token, {
    address,
    role,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

export function getSession(token: string): { address: string; role: string } | undefined {
  const record = sessions.get(token);
  if (!record) return undefined;
  if (Date.now() > record.expiresAt) {
    sessions.delete(token);
    return undefined;
  }
  return record;
}

export function destroySession(token: string): void {
  sessions.delete(token);
}

export interface AuthenticatedRequest extends FastifyRequest {
  user?: { address: string; role: string };
}

/** Middleware: yêu cầu đã xác thực (bất kỳ role nào). */
export function requireAuth() {
  return async function authMiddleware(request: AuthenticatedRequest, reply: FastifyReply) {
    const token = extractSessionToken(request);
    if (!token) {
      return reply.code(401).send({ error: "Chưa xác thực" });
    }
    const session = getSession(token);
    if (!session) {
      return reply.code(401).send({ error: "Phiên làm việc đã hết hạn hoặc không hợp lệ" });
    }
    request.user = session;
  };
}

/** Middleware: yêu cầu một trong các role được cho phép. */
export function requireRole(...allowedRoles: string[]) {
  return async function roleMiddleware(request: AuthenticatedRequest, reply: FastifyReply) {
    const token = extractSessionToken(request);
    if (!token) {
      return reply.code(401).send({ error: "Chưa xác thực" });
    }
    const session = getSession(token);
    if (!session) {
      return reply.code(401).send({ error: "Phiên làm việc đã hết hạn hoặc không hợp lệ" });
    }
    if (!allowedRoles.includes(session.role)) {
      return reply.code(403).send({ error: "Không có quyền thực hiện hành động này" });
    }
    request.user = session;
  };
}
