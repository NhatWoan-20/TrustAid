import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// ───────── Mock Prisma trước khi import app (tránh cần DB thật) ─────────
const alertRows: Map<string, any> = new Map();
const auditLogRows: Map<string, any> = new Map();
let seqCounter = 0;

function uuidv4(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const mockPrisma = vi.hoisted(() => {
  return {
    alert: {
      create: vi.fn(async (args: any) => {
        const id = uuidv4();
        const row = {
          id,
          rule: args.data.rule,
          severity: args.data.severity,
          proposalId: args.data.proposalId ?? null,
          detailJson: args.data.detailJson,
          ts: new Date(),
          ackBy: null,
        };
        alertRows.set(id, row);
        return row;
      }),
      findUnique: vi.fn(async (args: any) => {
        const row = alertRows.get(args.where.id);
        if (!row) return null;
        return row;
      }),
      update: vi.fn(async (args: any) => {
        const row = alertRows.get(args.where.id);
        if (!row) throw new Error("Record not found");
        row.ackBy = args.data.ackBy;
        alertRows.set(args.where.id, row);
        return row;
      }),
      findMany: vi.fn(async () => {
        return Array.from(alertRows.values()).sort(
          (a: any, b: any) => b.ts.getTime() - a.ts.getTime(),
        );
      }),
    },
    auditLog: {
      create: vi.fn(async (args: any) => {
        const id = `audit-${++seqCounter}`;
        const row = { id, ...args.data, ts: new Date() };
        auditLogRows.set(id, row);
        return row;
      }),
      findFirst: vi.fn(async () => undefined),
    },
  };
});

vi.mock("../src/lib/prisma.js", () => ({ prisma: mockPrisma }));

import { buildApp } from "../src/app.js";
import { createSession } from "../src/lib/rbac.js";
import { clearRateLimit } from "../src/lib/rate-limit.js";

const SIGNER_SESSION = createSession("0xSigner1234567890123456789012345678901234567890", "SIGNER");
const GUARDIAN_SESSION = createSession(
  "0xGuardian1234567890123456789012345678901234567890",
  "GUARDIAN",
);

function header(token: string) {
  return { cookie: `session_token=${token}` };
}

const baseTime = new Date("2026-12-17T10:00:00Z");

describe("Phase 6: Anomaly alerts (R1–R9)", () => {
  let app: ReturnType<typeof buildApp>;
  beforeEach(() => {
    app = buildApp();
    alertRows.clear();
    seqCounter = 0;
    clearRateLimit("alerts:evaluate:0xSigner1234567890123456789012345678901234567890");
    clearRateLimit("alerts:evaluate:unknown");
    vi.restoreAllMocks();
    // Giữ now-deterministic: routes/service lấy now từ server (new Date()),
    // nên fake timer về baseTime để các test dùng createdAt=baseTime vẫn chính xác.
    vi.useFakeTimers({ now: baseTime.getTime(), toFake: ["Date"] });
  });
  afterEach(() => {
    vi.useRealTimers();
    app.close();
  });

  /*──────────────────────────── R1 burst ────────────────────────────*/

  it("R1: burst > 5 propos trong 1 giờ → alert Med", async () => {
    const proposals = Array.from({ length: 6 }, (_, i) => ({
      id: i + 1,
      type: "PAYOUT",
      amount: "100000000",
      payout: `0x${String(i + 1).padStart(40, "0")}`,
      createdAt: baseTime.toISOString(),
      tier: 1,
    }));
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      evaluated: number;
      created: Array<{ rule: string; severity: string }>;
    };
    expect(body.created.some((c) => c.rule === "R1" && c.severity === "Med")).toBe(true);
  });

  it("R1: 5 propos trong 1 giờ (không vượt) → không alert R1", async () => {
    const proposals = Array.from({ length: 5 }, (_, i) => ({
      id: i + 1,
      type: "PAYOUT",
      amount: "100000000",
      payout: `0x${String(i + 1).padStart(40, "0")}`,
      createdAt: baseTime.toISOString(),
      tier: 1,
    }));
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string }> };
    expect(body.created.find((c) => c.rule === "R1")).toBeUndefined();
  });

  /*──────────────────────────── R2 structuring ────────────────────────────*/

  it("R2: cùng payout lặp 3 lần → alert High", async () => {
    const proposals = [
      {
        id: 1,
        type: "PAYOUT",
        amount: "180000000",
        payout: "0xaaaa",
        createdAt: baseTime.toISOString(),
        tier: 1,
      },
      {
        id: 2,
        type: "PAYOUT",
        amount: "180000000",
        payout: "0xaaaa",
        createdAt: baseTime.toISOString(),
        tier: 1,
      },
      {
        id: 3,
        type: "PAYOUT",
        amount: "180000000",
        payout: "0xaaaa",
        createdAt: baseTime.toISOString(),
        tier: 1,
      },
    ];
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string; severity: string }> };
    expect(body.created.some((c) => c.rule === "R2" && c.severity === "High")).toBe(true);
  });

  /*──────────────────────────── R3 new payout + large amount ────────────────────────────*/

  it("R3: payout mới + amount lớn → alert Med", async () => {
    const proposals = [
      {
        id: 1,
        type: "PAYOUT",
        amount: "50000000",
        payout: "0xold",
        createdAt: baseTime.toISOString(),
        tier: 1,
      },
      {
        id: 2,
        type: "PAYOUT",
        amount: "300000000",
        payout: "0xnewpayout",
        createdAt: baseTime.toISOString(),
        tier: 1,
      },
    ];
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string }> };
    expect(body.created.some((c) => c.rule === "R3")).toBe(true);
  });

  /*──────────────────────────── R4 unusual signing ────────────────────────────*/

  it("R4: ký dưới 30s sau khi tạo → alert Med", async () => {
    const created = new Date("2026-12-17T10:00:00Z");
    const signed = new Date(created.getTime() + 10 * 1000);
    const proposals = [
      {
        id: 1,
        type: "PAYOUT",
        amount: "100000000",
        payout: "0xaaaa",
        createdAt: created.toISOString(),
        tier: 1,
      },
    ];
    const approvals = [{ proposalId: 1, signer: "0xsigner", createdAt: signed.toISOString() }];
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals, approvals, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string }> };
    expect(body.created.some((c) => c.rule === "R4")).toBe(true);
  });

  /*──────────────────────────── R5 amount deviates benchmark ────────────────────────────*/

  it("R5: amount > 2× benchmark danh mục → alert Med", async () => {
    const proposals = [
      {
        id: 1,
        type: "PAYOUT",
        amount: "500000000", // 5× y tế benchmark 100tr
        payout: "0xaaaa",
        createdAt: baseTime.toISOString(),
        tier: 1,
        categoryId: 2,
      },
    ];
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string }> };
    expect(body.created.some((c) => c.rule === "R5")).toBe(true);
  });

  /*──────────────────────────── R6 SET_* ────────────────────────────*/

  it("R6: proposal SET_THRESHOLD → alert High (luôn báo)", async () => {
    const proposals = [
      {
        id: 1,
        type: "SET_THRESHOLD_TABLE",
        amount: "0",
        payout: "0x0",
        createdAt: baseTime.toISOString(),
        tier: 1,
      },
    ];
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string; severity: string }> };
    expect(body.created.some((c) => c.rule === "R6" && c.severity === "High")).toBe(true);
  });

  /*──────────────────────────── R6 SET_* (khớp contract ProposalType) ────────────────────────────*/

  it("R6: proposal SET_THRESHOLD_TABLE → alert High", async () => {
    const proposals = [
      {
        id: 1,
        type: "SET_THRESHOLD_TABLE",
        amount: "0",
        payout: "0x0",
        createdAt: baseTime.toISOString(),
        tier: 1,
      },
    ];
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string; severity: string }> };
    expect(body.created.some((c) => c.rule === "R6" && c.severity === "High")).toBe(true);
  });

  it("R6: proposal SET_LIMITS → alert High", async () => {
    const proposals = [
      {
        id: 2,
        type: "SET_LIMITS",
        amount: "0",
        payout: "0x0",
        createdAt: baseTime.toISOString(),
        tier: 1,
      },
    ];
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string; severity: string }> };
    expect(body.created.some((c) => c.rule === "R6" && c.severity === "High")).toBe(true);
  });

  it("R6: proposal SWEEP → alert High", async () => {
    const proposals = [
      {
        id: 3,
        type: "SWEEP",
        amount: "0",
        payout: "0x0",
        createdAt: baseTime.toISOString(),
        tier: 1,
      },
    ];
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string; severity: string }> };
    expect(body.created.some((c) => c.rule === "R6" && c.severity === "High")).toBe(true);
  });

  it("R6: proposal UNPAUSE → alert High", async () => {
    const proposals = [
      {
        id: 4,
        type: "UNPAUSE",
        amount: "0",
        payout: "0x0",
        createdAt: baseTime.toISOString(),
        tier: 1,
      },
    ];
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string; severity: string }> };
    expect(body.created.some((c) => c.rule === "R6" && c.severity === "High")).toBe(true);
  });

  it("R6: tên sai SET_SIGNER (không tồn tại trong contract) → không bắn R6", async () => {
    const proposals = [
      {
        id: 5,
        type: "SET_SIGNER",
        amount: "0",
        payout: "0x0",
        createdAt: baseTime.toISOString(),
        tier: 1,
      },
    ];
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string; severity: string }> };
    expect(body.created.some((c) => c.rule === "R6")).toBe(false);
  });

  /*──────────────────────────── R6 numeric enum (indexer gửi số từ chain) ────────────────────────────*/

  // Solidity enum ProposalType: 0 DISBURSE, 1 SET_REGISTRY_ROOT, 2 ADD_SIGNER, 3 REMOVE_SIGNER,
  // 4 SET_THRESHOLD_TABLE, 5 SET_LIMITS, 6 SET_GUARDIAN, 7 UNPAUSE, 8 SWEEP

  it("R6: numeric enum 4 (SET_THRESHOLD_TABLE) → alert High", async () => {
    const proposals = [
      {
        id: 1,
        type: 4,
        amount: "0",
        payout: "0x0",
        createdAt: baseTime.toISOString(),
        tier: 1,
      },
    ];
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string; severity: string }> };
    expect(body.created.some((c) => c.rule === "R6" && c.severity === "High")).toBe(true);
  });

  it("R6: numeric enum 5 (SET_LIMITS) → alert High", async () => {
    const proposals = [
      {
        id: 2,
        type: 5,
        amount: "0",
        payout: "0x0",
        createdAt: baseTime.toISOString(),
        tier: 1,
      },
    ];
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string; severity: string }> };
    expect(body.created.some((c) => c.rule === "R6" && c.severity === "High")).toBe(true);
  });

  it("R6: numeric enum 7 (UNPAUSE) → alert High", async () => {
    const proposals = [
      {
        id: 3,
        type: 7,
        amount: "0",
        payout: "0x0",
        createdAt: baseTime.toISOString(),
        tier: 1,
      },
    ];
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string; severity: string }> };
    expect(body.created.some((c) => c.rule === "R6" && c.severity === "High")).toBe(true);
  });

  it("R6: numeric enum 8 (SWEEP) → alert High", async () => {
    const proposals = [
      {
        id: 4,
        type: 8,
        amount: "0",
        payout: "0x0",
        createdAt: baseTime.toISOString(),
        tier: 1,
      },
    ];
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string; severity: string }> };
    expect(body.created.some((c) => c.rule === "R6" && c.severity === "High")).toBe(true);
  });

  it("R6: numeric enum 0 (DISBURSE, không phải SET_*) → không bắn R6", async () => {
    const proposals = [
      {
        id: 5,
        type: 0,
        amount: "0",
        payout: "0x0",
        createdAt: baseTime.toISOString(),
        tier: 1,
      },
    ];
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string; severity: string }> };
    expect(body.created.some((c) => c.rule === "R6")).toBe(false);
  });

  /*──────────────────────────── R7 nullifier/proof ────────────────────────────*/

  it("R7: nullifier xung đột ≥1 → alert Med", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals: [], nullifierConflicts: 1, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string }> };
    expect(body.created.some((c) => c.rule === "R7")).toBe(true);
  });

  it("R7: proof bị reject lặp ≥3 → alert Med", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals: [], proofRejectRepeat: 3, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string }> };
    expect(body.created.some((c) => c.rule === "R7")).toBe(true);
  });

  /*──────────────────────────── R8 chain mismatch / indexer lag ────────────────────────────*/

  it("R8: indexer lag ≥6 → alert High", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals: [], indexerLagBlocks: 6, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string }> };
    expect(body.created.some((c) => c.rule === "R8")).toBe(true);
  });

  it("R8: chainMismatch=true → alert High", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals: [], chainMismatch: true, now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string }> };
    expect(body.created.some((c) => c.rule === "R8")).toBe(true);
  });

  /*──────────────────────────── R9 daily limit >80% ────────────────────────────*/

  it("R9: chi >80% dailyLimit → alert Med", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: {
        proposals: [],
        dailySpendByPayoutDay: { "0xpayout|2026-12-17": "450000000" }, // 450tr > 400tr (80% × 500tr)
        now: baseTime.toISOString(),
      },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string; severity: string }> };
    expect(body.created.some((c) => c.rule === "R9" && c.severity === "Med")).toBe(true);
  });

  /*──────────────────────────── RBAC on evaluate ────────────────────────────*/

  it("rejects unauthenticated evaluate", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      payload: { proposals: [], now: baseTime.toISOString() },
    });
    expect(res.statusCode).toBe(401);
  });

  /*──────────────────────────── list + ack ────────────────────────────*/

  it("GET /v1/alerts returns alerts after evaluate", async () => {
    await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: {
        proposals: [
          {
            id: 1,
            type: "SET_THRESHOLD_TABLE",
            amount: "0",
            payout: "0x0",
            createdAt: baseTime.toISOString(),
            tier: 1,
          },
        ],
        now: baseTime.toISOString(),
      },
    });

    const listRes = await app.inject({
      method: "GET",
      url: "/v1/alerts",
      headers: header(SIGNER_SESSION),
    });
    expect(listRes.statusCode).toBe(200);
    const listBody = listRes.json() as { alerts: Array<{ rule: string; id: string }> };
    expect(listBody.alerts.length).toBeGreaterThan(0);
    expect(listBody.alerts[0].rule).toBe("R6");

    const id = listBody.alerts[0].id;
    const ackRes = await app.inject({
      method: "POST",
      url: `/v1/alerts/${id}/ack`,
      headers: header(GUARDIAN_SESSION),
    });
    expect(ackRes.statusCode).toBe(200);
    const ackBody = ackRes.json() as { ackBy: string };
    expect(ackBody.ackBy).toBe("0xGuardian1234567890123456789012345678901234567890");
  });

  it("GET /v1/alerts/public works without auth", async () => {
    const res = await app.inject({ method: "GET", url: "/v1/alerts/public" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { alerts: unknown[]; count: number };
    expect(Array.isArray(body.alerts)).toBe(true);
    expect(typeof body.count).toBe("number");
  });

  /*──────────────────────────── Security findings ────────────────────────────*/

  // F1: Public endpoint không rò rỉ trường nhạy cảm (detailJson / proposalId / ackBy).
  it("GET /v1/alerts/public only exposes public-safe fields", async () => {
    await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: {
        proposals: [
          {
            id: 1,
            type: "SET_THRESHOLD_TABLE",
            amount: "0",
            payout: "0x0",
            createdAt: baseTime.toISOString(),
            tier: 1,
          },
        ],
        now: baseTime.toISOString(),
      },
    });

    const res = await app.inject({ method: "GET", url: "/v1/alerts/public" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { alerts: unknown[]; count: number };
    const safeKeys = new Set(["id", "rule", "severity", "ts"]);
    for (const a of body.alerts) {
      for (const k of Object.keys(a as Record<string, unknown>)) {
        expect(safeKeys.has(k)).toBe(true);
      }
    }
    // Không được chứa detailJson / proposalId / ackBy.
    expect(JSON.stringify(body.alerts)).not.toContain("detailJson");
    expect(JSON.stringify(body.alerts)).not.toContain("proposalId");
    expect(JSON.stringify(body.alerts)).not.toContain("ackBy");
  });

  // F2: ack bởi người khác trên alert đã được ack → generic 400 (IDOR / ID enumeration).
  it("POST /v1/alerts/:id/ack rejects conflicting actor with generic error", async () => {
    await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: {
        proposals: [
          {
            id: 1,
            type: "SET_THRESHOLD_TABLE",
            amount: "0",
            payout: "0x0",
            createdAt: baseTime.toISOString(),
            tier: 1,
          },
        ],
        now: baseTime.toISOString(),
      },
    });

    const listRes = await app.inject({
      method: "GET",
      url: "/v1/alerts",
      headers: header(SIGNER_SESSION),
    });
    const listBody = listRes.json() as { alerts: Array<{ id: string }> };
    const id = listBody.alerts[0].id;

    // SIGNER ack thành công trước.
    const first = await app.inject({
      method: "POST",
      url: `/v1/alerts/${id}/ack`,
      headers: header(SIGNER_SESSION),
    });
    expect(first.statusCode).toBe(200);

    // GUARDIAN ack cùng id → generic 400, không phân biệt 404/403.
    const second = await app.inject({
      method: "POST",
      url: `/v1/alerts/${id}/ack`,
      headers: header(GUARDIAN_SESSION),
    });
    expect(second.statusCode).toBe(400);
    const secondBody = second.json() as { error: string };
    expect(secondBody.error).toBe("Không thể xác nhận cảnh báo");
  });

  // F3: now do client cung cấp bị bỏ qua; hệ thống dùng now từ server.
  it("POST /v1/alerts/evaluate ignores client-supplied now (server time only)", async () => {
    const farFuture = new Date(baseTime.getTime() + 5 * 60 * 60 * 1000).toISOString(); // +5 giờ

    const proposals = Array.from({ length: 6 }, (_, i) => ({
      id: i + 1,
      type: "PAYOUT",
      amount: "100000000",
      payout: `0x${String(i + 1).padStart(40, "0")}`,
      createdAt: baseTime.toISOString(),
      tier: 1,
    }));

    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals, now: farFuture }, // bị bỏ qua
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { created: Array<{ rule: string; severity: string }> };
    // Nếu now thực = baseTime (server) → diff 0 → 6 propos trong 1 giờ → R1 fire.
    // Nếu now = farFuture (client) → diff 5 giờ → ngoài cửa sổ → R1 không fire.
    expect(body.created.some((c) => c.rule === "R1" && c.severity === "Med")).toBe(true);
  });

  it("rejects invalid body on evaluate", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/v1/alerts/evaluate",
      headers: header(SIGNER_SESSION),
      payload: { proposals: "not-array" },
    });
    expect(res.statusCode).toBe(400);
  });
});
