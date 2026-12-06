import { keccak256, toBytes } from "viem";
import type { PrismaClient } from "@prisma/client";
import { canonicalJson } from "../../lib/crypto";

export interface AuditLogInput {
  actor: string;
  action: string;
  subjectRef: string;
  metaJson: Record<string, unknown>;
}

export interface AuditLogRecord {
  seq: bigint | number;
  actor: string;
  action: string;
  subjectRef: string;
  metaJson: Record<string, unknown>;
  prevHash: string;
  hash: string;
}

export function computeAuditHash(
  prevHash: string,
  actor: string,
  action: string,
  subjectRef: string,
  metaJson: Record<string, unknown>,
): string {
  const canonicalStr = canonicalJson({
    prevHash,
    actor,
    action,
    subjectRef,
    metaJson,
  });
  return keccak256(toBytes(canonicalStr));
}

export async function recordAuditLog(input: AuditLogInput, prisma: PrismaClient) {
  const lastLog = await prisma.auditLog.findFirst({
    orderBy: { seq: "desc" },
  });

  const prevHash =
    lastLog?.hash ?? "0x0000000000000000000000000000000000000000000000000000000000000000";
  const hash = computeAuditHash(
    prevHash,
    input.actor,
    input.action,
    input.subjectRef,
    input.metaJson,
  );

  return prisma.auditLog.create({
    data: {
      actor: input.actor,
      action: input.action,
      subjectRef: input.subjectRef,
      metaJson: input.metaJson as object,
      prevHash,
      hash,
    },
  });
}

export async function verifyAuditChain(
  prismaOrLogs: PrismaClient | AuditLogRecord[],
  options?: { limit?: number; skip?: number },
) {
  let expectedPrevHash = "0x0000000000000000000000000000000000000000000000000000000000000000";
  let totalChecked = 0;

  if (Array.isArray(prismaOrLogs)) {
    const logs = prismaOrLogs;
    for (const log of logs) {
      totalChecked++;
      if (log.prevHash !== expectedPrevHash) {
        return {
          valid: false,
          checkedCount: totalChecked - 1,
          errorAtSeq: Number(log.seq),
          reason: "PrevHash mismatch",
        };
      }

      const computedHash = computeAuditHash(
        log.prevHash,
        log.actor,
        log.action,
        log.subjectRef,
        log.metaJson,
      );

      if (log.hash !== computedHash) {
        return {
          valid: false,
          checkedCount: totalChecked - 1,
          errorAtSeq: Number(log.seq),
          reason: "Hash mismatch",
        };
      }

      expectedPrevHash = log.hash;
    }
  } else {
    const batchSize = 5000;
    let skip = options?.skip ?? 0;
    if (typeof skip !== "number" || Number.isNaN(skip) || skip < 0 || skip > 10000000) {
      return {
        valid: false,
        checkedCount: 0,
        reason: "Invalid skip offset",
      };
    }

    if (skip > 0) {
      const prevRecord = await prismaOrLogs.auditLog.findFirst({
        orderBy: { seq: "asc" },
        skip: skip - 1,
        take: 1,
      });
      if (!prevRecord) {
        return {
          valid: false,
          checkedCount: 0,
          reason: "Invalid skip offset: preceding audit record not found",
        };
      }
      expectedPrevHash = prevRecord.hash;
    }

    let hasMore = true;

    while (hasMore) {
      const rawLogs = await prismaOrLogs.auditLog.findMany({
        orderBy: { seq: "asc" },
        take: batchSize,
        skip,
      });

      if (rawLogs.length === 0) {
        break;
      }

      for (const l of rawLogs) {
        totalChecked++;
        const log: AuditLogRecord = {
          seq: l.seq,
          actor: l.actor,
          action: l.action,
          subjectRef: l.subjectRef,
          metaJson: (l.metaJson && typeof l.metaJson === "object" && !Array.isArray(l.metaJson)
            ? l.metaJson
            : {}) as Record<string, unknown>,
          prevHash: l.prevHash,
          hash: l.hash,
        };

        if (log.prevHash !== expectedPrevHash) {
          return {
            valid: false,
            checkedCount: totalChecked - 1,
            errorAtSeq: Number(log.seq),
            reason: "PrevHash mismatch",
          };
        }

        const computedHash = computeAuditHash(
          log.prevHash,
          log.actor,
          log.action,
          log.subjectRef,
          log.metaJson,
        );

        if (log.hash !== computedHash) {
          return {
            valid: false,
            checkedCount: totalChecked - 1,
            errorAtSeq: Number(log.seq),
            reason: "Hash mismatch",
          };
        }

        expectedPrevHash = log.hash;
      }

      if (rawLogs.length < batchSize) {
        hasMore = false;
      } else {
        skip += batchSize;
      }
    }
  }

  return {
    valid: true,
    checkedCount: totalChecked,
  };
}

export async function anchorAuditLogs(
  params: { kind: string; txHash: string; fromSeq: bigint; toSeq: bigint },
  prisma: PrismaClient,
) {
  return prisma.anchor.create({
    data: {
      kind: params.kind,
      root: params.txHash,
      fromSeq: params.fromSeq,
      toSeq: params.toSeq,
      txHash: params.txHash,
    },
  });
}
