import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";

export type Severity = "Low" | "Med" | "High";

export interface AlertInput {
  rule: string;
  severity: Severity;
  proposalId?: number | null;
  detailJson: Record<string, unknown>;
}

export interface AlertRecord {
  id: string;
  rule: string;
  severity: string;
  proposalId: number | null;
  detailJson: Record<string, unknown>;
  ts: Date;
  ackBy: string | null;
}

/*───────────────────────────── public-safe view ─────────────────────────────*/

/** Các trường an toàn để hiển thị công khai (không auth): bỏ detailJson, proposalId, ackBy. */
export interface PublicAlert {
  id: string;
  rule: string;
  severity: string;
  ts: Date;
}

/*───────────────────────── context cho đánh giá 규칙 ─────────────────────────*/

export interface ProposalSnapshot {
  id: number;
  /** Chuỗi tên (SET_THRESHOLD_TABLE...) hoặc số enum Solidity (0-8) do indexer truyền từ chain. */
  type: string | number;
  amount?: string | bigint | null;
  payout?: string | null;
  createdAt: Date;
  tier: number;
  categoryId?: number | null;
}

export interface ApprovalSnapshot {
  proposalId: number;
  signer: string;
  createdAt: Date;
}

export interface EvalContext {
  proposals: ProposalSnapshot[];
  approvals: ApprovalSnapshot[];
  /** "payout|YYYY-MM-DD" → tổng chi trong ngày (wei/MockVND decimals=0) */
  dailySpendByPayoutDay: Record<string, bigint>;
  indexerLagBlocks: number;
  chainMismatch: boolean;
  nullifierConflicts: number;
  proofRejectRepeat: number;
  now?: Date;
}

/*──────────────────────────── enum ProposalType (khớp ReliefVault.sol) ────────────────────────────*/

/** Map giá trị numeric enum Solidity → tên chuỗi, khớp thứ tự khai báo trong ReliefVault.sol:
 * 0 DISBURSE, 1 SET_REGISTRY_ROOT, 2 ADD_SIGNER, 3 REMOVE_SIGNER,
 * 4 SET_THRESHOLD_TABLE, 5 SET_LIMITS, 6 SET_GUARDIAN, 7 UNPAUSE, 8 SWEEP */
export const PROPOSAL_TYPE_NAMES: Record<number, string> = {
  0: "DISBURSE",
  1: "SET_REGISTRY_ROOT",
  2: "ADD_SIGNER",
  3: "REMOVE_SIGNER",
  4: "SET_THRESHOLD_TABLE",
  5: "SET_LIMITS",
  6: "SET_GUARDIAN",
  7: "UNPAUSE",
  8: "SWEEP",
};

/** Chuẩn hóa type của proposal về chuỗi tên (khớp setTypes): chấp nhận cả chuỗi và số enum. */
export function proposalTypeName(type: string | number): string {
  if (typeof type === "string") return type;
  const name = PROPOSAL_TYPE_NAMES[type];
  if (name !== undefined) return name;
  return String(type);
}

/*────────────────────────── cấu hình ngưỡng (mặc định) ──────────────────────────*/

export interface AlertConfig {
  burstPerHour: number;
  windowHours: number;
  samePayoutCount: number;
  nearThresholdRatio: number; // R2: >= ratio × T1 cap
  largeAmount: bigint; // R3: payout mới + amount lớn
  oddHourStart: number; // R4: ngoài [start, end) là giờ lạ
  oddHourEnd: number;
  fastSignSeconds: number; // R4: ký dưới n giây sau tạo
  benchmarkMultiplier: number; // R5: > multi × benchmark
  setTypes: string[]; // R6
  nullifierConflict: number; // R7
  proofRejectRepeat: number; // R7
  indexerLagBlocks: number; // R8
  dailyLimit: bigint; // R9
  dailyLimitRatio: number; // R9 > ratio × limit
}

export const defaultAlertConfig: AlertConfig = {
  burstPerHour: 5,
  windowHours: 24,
  samePayoutCount: 3,
  nearThresholdRatio: 0.6,
  largeAmount: 200_000_000n, // 200 tr (MockVND decimals=0)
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
  dailyLimit: 500_000_000n, // 500 tr
  dailyLimitRatio: 0.8,
};

/*──────────────────────────── helpers ────────────────────────────*/

function toBigint(amount?: string | bigint | null): bigint | null {
  if (amount === undefined || amount === null || amount === "") return null;
  if (typeof amount === "bigint") return amount;
  const n = BigInt(amount);
  return n;
}

function inHourWindow(createdAt: Date, now: Date, hours: number): boolean {
  const diffMs = now.getTime() - createdAt.getTime();
  return diffMs >= 0 && diffMs <= hours * 60 * 60 * 1000;
}

function isOddHour(d: Date): boolean {
  const h = d.getUTCHours(); // dùng UTC cho ổn định giữa môi trường
  return h >= 22 || h < 6;
}

/*──────────────────────────── CRUD alerts ────────────────────────────*/

const defaultPrisma: PrismaClient = prisma;

export async function storeAlert(
  input: AlertInput,
  prismaClient: PrismaClient = defaultPrisma,
): Promise<AlertRecord> {
  const created = await prismaClient.alert.create({
    data: {
      rule: input.rule,
      severity: input.severity,
      proposalId: input.proposalId ?? null,
      detailJson: input.detailJson as unknown as object,
    },
  });
  return mapAlert(created);
}

export async function listAlerts(
  prismaClient: PrismaClient = defaultPrisma,
): Promise<AlertRecord[]> {
  const rows = await prismaClient.alert.findMany({ orderBy: { ts: "desc" } });
  return rows.map(mapAlert);
}

export async function getPublicAlerts(
  prismaClient: PrismaClient = defaultPrisma,
): Promise<AlertRecord[]> {
  const rows = await prismaClient.alert.findMany({
    orderBy: { ts: "desc" },
    take: 50,
  });
  return rows.map(mapAlert);
}

/** Lấy danh sách alert công khai: chỉ các trường an toàn, có phân trang (take/skip). */
export async function listPublicAlerts(
  prismaClient: PrismaClient = defaultPrisma,
  { take = 50, skip = 0 }: { take?: number; skip?: number } = {},
): Promise<PublicAlert[]> {
  const rows = await prismaClient.alert.findMany({
    orderBy: { ts: "desc" },
    take,
    skip,
    select: { id: true, rule: true, severity: true, ts: true },
  });
  return rows.map((row) => ({ id: row.id, rule: row.rule, severity: row.severity, ts: row.ts }));
}

/** Xác nhận đã xử lý alert (ack). Trả null nếu không tìm thấy hoặc đã được ack bởi người khác —
 *  trả về generic để không rò rỉ sự tồn tại của ID (phòng ID enumeration). */
export async function ackAlert(
  id: string,
  ackBy: string,
  prismaClient: PrismaClient = defaultPrisma,
): Promise<AlertRecord | null> {
  const existing = await prismaClient.alert.findUnique({ where: { id } });
  if (!existing) return null;
  if (existing.ackBy && existing.ackBy !== ackBy) return null;
  if (existing.ackBy === ackBy) return null; // đã ack bởi cùng người: không xử lý lại

  const updated = await prismaClient.alert.update({
    where: { id },
    data: { ackBy },
  });
  return mapAlert(updated);
}

function mapAlert(row: {
  id: string;
  rule: string;
  severity: string;
  proposalId: number | null;
  detailJson: unknown;
  ts: Date;
  ackBy: string | null;
}): AlertRecord {
  return {
    id: row.id,
    rule: row.rule,
    severity: row.severity,
    proposalId: row.proposalId,
    detailJson:
      row.detailJson && typeof row.detailJson === "object" && !Array.isArray(row.detailJson)
        ? (row.detailJson as Record<string, unknown>)
        : {},
    ts: row.ts,
    ackBy: row.ackBy,
  };
}

/*──────────────────────────── rule evaluation ────────────────────────────*/

/** R1: burst tạo proposal > k trong 1 giờ → Med */
function evalR1(ctx: EvalContext, cfg: AlertConfig, now: Date): AlertInput[] {
  const recent = ctx.proposals.filter((p) => inHourWindow(p.createdAt, now, 1));
  if (recent.length > cfg.burstPerHour) {
    return [
      {
        rule: "R1",
        severity: "Med",
        detailJson: {
          description: "Đột biến số lượng đề xuất trong 1 giờ",
          count: recent.length,
          threshold: cfg.burstPerHour,
          windowHours: 1,
          proposalIds: recent.map((p) => p.id),
        },
      },
    ];
  }
  return [];
}

/** R2: nhiều khoản sát dưới ngưỡng tầng / cùng payout lặp trong cửa sổ → High */
function evalR2(ctx: EvalContext, cfg: AlertConfig, now: Date): AlertInput[] {
  const windowStart = new Date(now.getTime() - cfg.windowHours * 60 * 60 * 1000);
  const inWindow = ctx.proposals.filter((p) => p.createdAt >= windowStart);

  // cùng payout lặp
  const byPayout = new Map<string, number>();
  for (const p of inWindow) {
    if (p.payout) {
      byPayout.set(p.payout, (byPayout.get(p.payout) ?? 0) + 1);
    }
  }
  for (const [payout, count] of byPayout) {
    if (count >= cfg.samePayoutCount) {
      return [
        {
          rule: "R2",
          severity: "High",
          proposalId: inWindow.find((p) => p.payout === payout)?.id ?? null,
          detailJson: {
            description: "Cùng payout lặp trong cửa sổ (cấu trúc lại chi)",
            payout,
            count,
            windowHours: cfg.windowHours,
          },
        },
      ];
    }
  }

  // sát dưới ngưỡng tầng T1 (200tr) theo tier
  const nearThreshold = inWindow.filter((p) => {
    const amt = toBigint(p.amount);
    if (!amt) return false;
    const cap = 200_000_000n; // T1 cap (MockVND decimals=0)
    // nearThresholdRatio là số thực (vd 0.6); tránh nhân BigInt × number
    const nearCap = (cap * BigInt(Math.floor(cfg.nearThresholdRatio * 1000))) / 1000n;
    return amt >= nearCap && amt <= cap;
  });
  if (nearThreshold.length >= cfg.samePayoutCount) {
    return [
      {
        rule: "R2",
        severity: "High",
        proposalId: nearThreshold[0]?.id ?? null,
        detailJson: {
          description: "Nhiều khoản sát dưới ngưỡng tầng (structuring)",
          count: nearThreshold.length,
          threshold: 200_000_000n,
          ratio: cfg.nearThresholdRatio,
          windowHours: cfg.windowHours,
        },
      },
    ];
  }
  return [];
}

/** R3: payout chưa từng thấy + amount lớn → Med */
function evalR3(ctx: EvalContext, cfg: AlertConfig): AlertInput[] {
  for (const p of ctx.proposals) {
    if (!p.payout) continue;
    const amt = toBigint(p.amount);
    if (!amt || amt <= cfg.largeAmount) continue;
    // payout mới = chỉ xuất hiện một lần trong danh sách hiện tại
    const occurrences = ctx.proposals.filter((q) => q.payout === p.payout).length;
    if (occurrences === 1) {
      return [
        {
          rule: "R3",
          severity: "Med",
          proposalId: p.id,
          detailJson: {
            description: "Payout mới coupled với khoản lớn",
            payout: p.payout,
            amount: amt.toString(),
            threshold: cfg.largeAmount.toString(),
          },
        },
      ];
    }
  }
  return [];
}

/** R4: signer ký bất thường (giờ lạ hoặc tốc độ < n giây sau tạo) → Med */
function evalR4(ctx: EvalContext, cfg: AlertConfig): AlertInput[] {
  const byProposal = new Map<number, ProposalSnapshot>();
  for (const p of ctx.proposals) byProposal.set(p.id, p);

  for (const a of ctx.approvals) {
    const proposal = byProposal.get(a.proposalId);
    if (!proposal) continue;
    const diffSec = (a.createdAt.getTime() - proposal.createdAt.getTime()) / 1000;
    const odd = isOddHour(a.createdAt);
    const fast = diffSec >= 0 && diffSec < cfg.fastSignSeconds;
    if (odd || fast) {
      return [
        {
          rule: "R4",
          severity: "Med",
          proposalId: a.proposalId,
          detailJson: {
            description: "Signer ký bất thường",
            signer: a.signer,
            oddHour: odd,
            fastSignSeconds: Math.round(diffSec),
            thresholdSeconds: cfg.fastSignSeconds,
          },
        },
      ];
    }
  }
  return [];
}

/** R5: số tiền lệch xa benchmark danh mục (> multi × benchmark) → Med */
function evalR5(ctx: EvalContext, cfg: AlertConfig): AlertInput[] {
  for (const p of ctx.proposals) {
    const amt = toBigint(p.amount);
    if (!amt) continue;
    // benchmark mặc định = T1 cap theo category (ví dụ y tế/vận chuyển thấp hơn)
    const benchmarks: Record<number, bigint> = {
      1: 200_000_000n, // Lương thực
      2: 100_000_000n, // Y tế
      3: 150_000_000n, // Nơi ở
      4: 80_000_000n, // Vận chuyển
    };
    const defaultBenchmark = benchmarks[1] ?? 0n;
    const benchmark = benchmarks[p.categoryId ?? 1] ?? defaultBenchmark;
    if (amt > benchmark * BigInt(Math.floor(cfg.benchmarkMultiplier))) {
      return [
        {
          rule: "R5",
          severity: "Med",
          proposalId: p.id,
          detailJson: {
            description: "Số tiền lệch xa benchmark danh mục",
            categoryId: p.categoryId,
            amount: amt.toString(),
            benchmark: benchmark.toString(),
            multiplier: cfg.benchmarkMultiplier,
          },
        },
      ];
    }
  }
  return [];
}

/** R6: proposal thay đổi quyền lực (SET_*) → High (luôn báo) */
function evalR6(ctx: EvalContext, cfg: AlertConfig): AlertInput[] {
  for (const p of ctx.proposals) {
    const typeName = proposalTypeName(p.type);
    if (cfg.setTypes.includes(typeName)) {
      return [
        {
          rule: "R6",
          severity: "High",
          proposalId: p.id,
          detailJson: {
            description: "Đề xuất thay đổi quyền lực (SET_*)",
            type: typeName,
          },
        },
      ];
    }
  }
  return [];
}

/** R7: nullifier xung đột / proof bị reject lặp → Med */
function evalR7(ctx: EvalContext, cfg: AlertConfig): AlertInput[] {
  if (
    ctx.nullifierConflicts >= cfg.nullifierConflict ||
    ctx.proofRejectRepeat >= cfg.proofRejectRepeat
  ) {
    return [
      {
        rule: "R7",
        severity: "Med",
        detailJson: {
          description: "Nullifier xung đột / proof bị reject lặp",
          nullifierConflicts: ctx.nullifierConflicts,
          proofRejectRepeat: ctx.proofRejectRepeat,
        },
      },
    ];
  }
  return [];
}

/** R8: chainMismatch hoặc indexer lag > ngưỡng → High */
function evalR8(ctx: EvalContext, cfg: AlertConfig): AlertInput[] {
  if (ctx.chainMismatch || ctx.indexerLagBlocks >= cfg.indexerLagBlocks) {
    return [
      {
        rule: "R8",
        severity: "High",
        detailJson: {
          description: "Chain mismatch hoặc indexer lag",
          chainMismatch: ctx.chainMismatch,
          indexerLagBlocks: ctx.indexerLagBlocks,
          thresholdBlocks: cfg.indexerLagBlocks,
        },
      },
    ];
  }
  return [];
}

/** R9: rút gần trần dailyLimit (>80%) → Med */
function evalR9(ctx: EvalContext, cfg: AlertConfig): AlertInput[] {
  const limit80 = (cfg.dailyLimit * BigInt(Math.floor(cfg.dailyLimitRatio * 100))) / 100n;
  for (const [key, spend] of Object.entries(ctx.dailySpendByPayoutDay)) {
    if (spend > limit80) {
      const [payout] = key.split("|");
      return [
        {
          rule: "R9",
          severity: "Med",
          detailJson: {
            description: "Chi gần trần hạn mức ngày (>80%)",
            payout,
            spend: spend.toString(),
            dailyLimit: cfg.dailyLimit.toString(),
            ratio: cfg.dailyLimitRatio,
          },
        },
      ];
    }
  }
  return [];
}

/** Đánh giá toàn bộ quy tắc R1–R9, trả về các alert input (chưa lưu). */
export function evaluateAllRules(
  ctx: EvalContext,
  cfg: AlertConfig = defaultAlertConfig,
): AlertInput[] {
  const now = ctx.now ?? new Date();
  const results: AlertInput[] = [];
  results.push(...evalR1(ctx, cfg, now));
  results.push(...evalR2(ctx, cfg, now));
  results.push(...evalR3(ctx, cfg));
  results.push(...evalR4(ctx, cfg));
  results.push(...evalR5(ctx, cfg));
  results.push(...evalR6(ctx, cfg));
  results.push(...evalR7(ctx, cfg));
  results.push(...evalR8(ctx, cfg));
  results.push(...evalR9(ctx, cfg));
  return results;
}

/*──────────────────────────── Telegram ────────────────────────────*/

function telegramConfig(): { botToken: string; chatId: string } | null {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) return null;
  return { botToken, chatId };
}

export async function sendTelegramAlert(text: string): Promise<void> {
  const cfg = telegramConfig();
  if (!cfg) return;
  try {
    await fetch(`https://api.telegram.org/bot${cfg.botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: cfg.chatId,
        text,
        parse_mode: "Markdown",
        disable_web_page_preview: true,
      }),
      // timeout nhẹ: nếu mạng chậm không làm gián đoạn luồng chính
      signal: AbortSignal.timeout(5000),
    }).catch(() => {
      // swallowed: Telegram là kênh phụ trợ, không làm fail hành động chính
    });
  } catch {
    // swallowed
  }
}

/** Lưu alert + (nếu High) đẩy Telegram. */
export async function storeAlertAndNotify(
  input: AlertInput,
  prismaClient: PrismaClient = defaultPrisma,
): Promise<AlertRecord> {
  const record = await storeAlert(input, prismaClient);
  if (input.severity === "High") {
    const detail = JSON.stringify(input.detailJson);
    await sendTelegramAlert(
      `*[TrustAid] Cảnh báo ${input.rule} — ${input.severity}*\n${detail}\nProposal: ${input.proposalId ?? "—"}`,
    );
  }
  return record;
}
