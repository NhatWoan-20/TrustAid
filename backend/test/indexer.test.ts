import { describe, it, expect, vi, beforeEach } from "vitest";
import { BlockchainIndexer } from "../src/jobs/indexer";

describe("Phase 3 Step 4: Viem Indexer & Reorg Guard", () => {
  it("initializes indexer instance", () => {
    const indexer = new BlockchainIndexer({ rpcUrl: "http://127.0.0.1:8545", confirmations: 1 });
    expect(indexer).toBeDefined();
  });
});
