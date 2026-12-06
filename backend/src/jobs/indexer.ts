import { createPublicClient, http, type PublicClient } from "viem";
import { prisma } from "../lib/prisma";
import { logger } from "../lib/logger";

export interface IndexerOptions {
  rpcUrl: string;
  confirmations?: number;
  pollingIntervalMs?: number;
}

export class BlockchainIndexer {
  private client: PublicClient;
  private confirmations: number;
  private isRunning = false;

  constructor(options: IndexerOptions) {
    this.client = createPublicClient({
      transport: http(options.rpcUrl),
    });
    this.confirmations = options.confirmations ?? 1;
  }

  async getLatestCursor() {
    let cursor = await prisma.chainCursor.findUnique({ where: { id: 1 } });
    if (!cursor) {
      const currentBlock = await this.client.getBlockNumber();
      cursor = await prisma.chainCursor.create({
        data: {
          id: 1,
          lastBlock: currentBlock - 1n >= 0n ? currentBlock - 1n : 0n,
          lastHash: "0x0000000000000000000000000000000000000000000000000000000000000000",
        },
      });
    }
    return cursor;
  }

  async processBlock(blockNumber: bigint): Promise<boolean> {
    const block = await this.client.getBlock({ blockNumber, includeTransactions: false });
    if (!block) return false;

    const cursor = await this.getLatestCursor();

    // Reorg Guard check if not first block
    if (cursor.lastBlock > 0n && blockNumber === cursor.lastBlock + 1n) {
      if (
        cursor.lastHash !== "0x0000000000000000000000000000000000000000000000000000000000000000"
      ) {
        const parentBlock = await this.client.getBlock({ blockNumber: blockNumber - 1n });
        if (parentBlock && parentBlock.hash !== cursor.lastHash) {
          logger.warn(
            { expected: cursor.lastHash, actual: parentBlock.hash },
            "Reorg detected! Rolling back...",
          );
          // Rollback handling: rewind cursor by 1 block
          await prisma.chainCursor.update({
            where: { id: 1 },
            data: {
              lastBlock: cursor.lastBlock - 1n,
              lastHash: parentBlock.parentHash,
            },
          });
          return false;
        }
      }
    }

    // Update cursor idempotently
    await prisma.chainCursor.upsert({
      where: { id: 1 },
      create: {
        id: 1,
        lastBlock: blockNumber,
        lastHash: block.hash ?? "0x0",
      },
      update: {
        lastBlock: blockNumber,
        lastHash: block.hash ?? "0x0",
      },
    });

    return true;
  }

  async pollOnce(): Promise<number> {
    const latestBlock = await this.client.getBlockNumber();
    const cursor = await this.getLatestCursor();

    const targetBlock = latestBlock - BigInt(this.confirmations);
    let processedCount = 0;

    let nextBlock = cursor.lastBlock + 1n;
    while (nextBlock <= targetBlock) {
      const success = await this.processBlock(nextBlock);
      if (success) {
        processedCount++;
        nextBlock++;
      } else {
        // Reorg occurred, retry from new cursor
        break;
      }
    }

    return processedCount;
  }
}
