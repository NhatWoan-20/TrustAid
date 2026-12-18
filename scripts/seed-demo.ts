/**
 * scripts/seed-demo.ts — P7 Task 1 (Hoàn thiện / demo)
 *
 * Seed dữ liệu demo cho Hardhat node local (profile demo). Idempotent: chạy
 * nhiều lần không tạo trùng campaign/proposal (skip nếu đã tồn tại).
 *
 *   SEEDER_PRIVATE_KEY=<key có PROPOSER_ROLE> \
 *   [DEPLOYER_PRIVATE_KEY=<key owner MockVND, để testMint + gửi ETH donor>] \
 *   [ADMIN_PRIVATE_KEY=<key có DEFAULT_ADMIN_ROLE, để create campaign>] \
 *   npx tsx scripts/seed-demo.ts
 *
 * Yêu cầu:
 *   - Hardhat node chạy tại http://127.0.0.1:8545
 *   - Contracts đã deploy demo profile (contracts/deployments/localhost.json)
 *
 * Luồng:
 *   1. Đọc deployment localhost.json (profile demo).
 *   2. Kết nối provider + wallet SEEDER (PROPOSER_ROLE).
 *   3. (Tuỳ chọn) Dùng DEPLOYER_PRIVATE_KEY testMint MockVND + gửi ETH cho donor.
 *   4. (Tuỳ chọn) Dùng ADMIN_PRIVATE_KEY create campaign #1 "Bão Yagi – Lào Cai"
 *      (2 tỷ VND, 4 category). Nếu không có key → skip, in cảnh báo.
 *   5. 30 donor donate vào campaign #1 (tổng ~2 tỷ VND).
 *   6. Tạo 1 proposal SET_REGISTRY_ROOT + 1 proposal DISBURSE (Pending).
 *   7. In tổng kết. Không log private key / salt / witness.
 */

import { ethers } from "ethers";
import { readFileSync, existsSync } from "fs";
import { join } from "path";
import { fileURLToPath } from "url";

const __dirname = join(fileURLToPath(import.meta.url), "..");

const RPC_URL = process.env.SEEDER_RPC_URL ?? "http://127.0.0.1:8545";
const DEPLOYMENT_PATH = join(__dirname, "..", "contracts", "deployments", "localhost.json");

// ProposalType theo ReliefVault.sol:49 (DISBURSE=0, SET_REGISTRY_ROOT=1, …)
const P_TYPE_DISBURSE = 0;
const P_TYPE_SET_REGISTRY_ROOT = 1;

// Campaign #1
const CAMPAIGN_ID = 1;
const CAMPAIGN_BUDGET = 2_000_000_000n; // 2 tỷ VND (decimals = 0)
const DONATION_COUNT = 30;
const DONATION_AMOUNT = CAMPAIGN_BUDGET / BigInt(DONATION_COUNT); // ~66 666 666 VND

const MOCKVND_ABI = [
  "function testMint(address to, uint256 amount) external",
  "function balanceOf(address account) view returns (uint256)",
  "function owner() view returns (address)",
];

const VAULT_ABI = [
  "function createProposal(uint8 pType, bytes calldata payload, bytes32 evidenceRoot, string calldata metadataURI) external returns (uint64)",
  "function createCampaign(uint32 campaignId, address _token, uint256 budget, string memory metadataURI) external",
  "function campaigns(uint32) view returns (uint32 id, address token, uint256 budget, bool active, string metadataURI)",
  "function donate(uint32 campaignId, uint256 amount, bytes32 donorCommitment) external",
  "function proposalCount() view returns (uint64)",
  "function token() view returns (address)",
];

interface Ctx {
  provider: ethers.JsonRpcProvider;
  seeder: ethers.Wallet;
  deployer?: ethers.Wallet;
  admin?: ethers.Wallet;
  vault: ethers.Contract;
  mockVnd: ethers.Contract;
}

/** Tạo private key determinist từ seed + index (chỉ demo local, KHÔNG là key thật). */
function donorPrivateKey(index: number): string {
  return ethers.keccak256(ethers.toUtf8Bytes(`relief-seed-demo-v1:donor:${index}`));
}

/** Mã hóa payload SET_REGISTRY_ROOT: (uint32 version, bytes32 root). */
function encodeSetRegistryRoot(version: number, root: string): string {
  return ethers.AbiCoder.defaultAbiCoder().encode(["uint32", "bytes32"], [version, root]);
}

/** Mã hóa payload DISBURSE (DisbursePayload). */
function encodeDisbursePayload({
  campaignId,
  token,
  amount,
  payout,
  categoryId,
  roundId,
  registryVersion,
  nullifierHash,
}: {
  campaignId: number;
  token: string;
  amount: bigint;
  payout: string;
  categoryId: number;
  roundId: number;
  registryVersion: number;
  nullifierHash: string;
}): string {
  return ethers.AbiCoder.defaultAbiCoder().encode(
    [
      "uint32",
      "address",
      "uint256",
      "address",
      "uint8",
      "uint32",
      "uint32",
      "bytes32",
      "uint256[2]",
      "uint256[2][2]",
      "uint256[2]",
    ],
    [
      campaignId,
      token,
      amount,
      payout,
      categoryId,
      roundId,
      registryVersion,
      nullifierHash,
      [0n, 0n],
      [
        [0n, 0n],
        [0n, 0n],
      ],
      [0n, 0n],
    ],
  );
}

/** Log duy nhất (script seed dùng console để in tiến trình demo). */
function log(msg: string): void {
  // eslint-disable-next-line no-console -- seed script chỉ in tiến trình ra terminal
  console.log(msg);
}

async function waitTx(tx: { wait: () => Promise<unknown> }): Promise<void> {
  await tx.wait();
}

async function main(): Promise<void> {
  // ── 1. Đọc deployment ──
  if (!existsSync(DEPLOYMENT_PATH)) {
    throw new Error(`Không tìm thấy ${DEPLOYMENT_PATH}. Chạy 'npm run deploy:local' trước.`);
  }
  const deployment = JSON.parse(readFileSync(DEPLOYMENT_PATH, "utf8")) as {
    demo?: Record<string, unknown>;
  };
  const profile = (deployment.demo ?? {}) as Record<string, unknown>;
  const contracts = (profile.contracts ?? {}) as Record<string, string>;
  const VAULT_ADDR: string = contracts.ReliefVault;
  const MOCKVND_ADDR: string = contracts.MockVND;
  if (!VAULT_ADDR || !MOCKVND_ADDR) {
    throw new Error("localhost.json thiếu ReliefVault/MockVND (profile demo).");
  }

  // ── 2. Kết nối ──
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const seederPrivateKey = process.env.SEEDER_PRIVATE_KEY;
  if (!seederPrivateKey) {
    throw new Error("SEEDER_PRIVATE_KEY là bắt buộc (không commit key thật).");
  }
  const seeder = new ethers.Wallet(seederPrivateKey, provider);

  let deployer: ethers.Wallet | undefined;
  if (process.env.DEPLOYER_PRIVATE_KEY) {
    deployer = new ethers.Wallet(process.env.DEPLOYER_PRIVATE_KEY, provider);
  }
  let admin: ethers.Wallet | undefined;
  if (process.env.ADMIN_PRIVATE_KEY) {
    admin = new ethers.Wallet(process.env.ADMIN_PRIVATE_KEY, provider);
  }

  const vault = new ethers.Contract(VAULT_ADDR, VAULT_ABI, seeder) as Ctx["vault"] & {
    approve: (id: bigint) => Promise<unknown>;
    queue: (id: bigint) => Promise<unknown>;
    execute: (id: bigint) => Promise<unknown>;
  };
  const mockVnd = new ethers.Contract(MOCKVND_ADDR, MOCKVND_ABI, seeder) as Ctx["mockVnd"];

  log(`[seed] RPC=${RPC_URL} vault=${VAULT_ADDR} mockVND=${MOCKVND_ADDR}`);
  log(`[seed] seeder=${await seeder.getAddress()}`);

  // ── 3. Chuẩn bị donor accounts (deterministic) + MockVND + ETH ──
  const donors = Array.from(
    { length: DONATION_COUNT },
    (_, i) => new ethers.Wallet(donorPrivateKey(i), provider),
  );

  if (deployer) {
    const owner = await mockVnd.owner();
    const deployerAddr = await deployer.getAddress();
    if (owner.toLowerCase() === deployerAddr.toLowerCase()) {
      // testMint MockVND cho mỗi donor (chỉ mint nếu balance < cần)
      for (const d of donors) {
        const dAddr = await d.getAddress();
        const bal = await mockVnd.balanceOf(dAddr);
        if (bal < DONATION_AMOUNT) {
          const tx = await deployer.testMint(dAddr, DONATION_AMOUNT);
          await waitTx(tx as { wait: () => Promise<unknown> });
          log(`[seed] testMint ${DONATION_AMOUNT} → ${dAddr}`);
        }
      }
      // Gửi ETH cho donor để đủ gas donate (hardhat local: donor cần ETH)
      for (const d of donors) {
        const dAddr = await d.getAddress();
        const ethBal = await provider.getBalance(dAddr);
        if (ethBal < ethers.parseEther("0.01")) {
          const tx = await deployer.sendTransaction({
            to: dAddr,
            value: ethers.parseEther("0.05"),
          });
          await waitTx(tx as { wait: () => Promise<unknown> });
          log(`[seed] gửi ETH → ${dAddr}`);
        }
      }
    } else {
      log(
        `[seed] DEPLOYER_PRIVATE_KEY không phải owner MockVND (owner=${owner}), bỏ qua testMint.`,
      );
    }
  }

  // ── 4. Create campaign #1 (nếu có admin key) ──
  let campaignActive = false;
  let campaignBudget = 0n;
  try {
    const camp = await vault.campaigns(CAMPAIGN_ID);
    campaignActive = Boolean(camp.active);
    campaignBudget = camp.budget;
  } catch {
    // giữ false
  }
  log(`[seed] campaign #${CAMPAIGN_ID} active=${campaignActive} budget=${campaignBudget}`);

  if (!campaignActive && admin) {
    const adminVault = new ethers.Contract(VAULT_ADDR, VAULT_ABI, admin);
    try {
      const tx = await adminVault.createCampaign(
        CAMPAIGN_ID,
        MOCKVND_ADDR,
        CAMPAIGN_BUDGET,
        "ipfs://Qmseed-campaign-yagi-laocai",
      );
      await waitTx(tx as { wait: () => Promise<unknown> });
      campaignActive = true;
      log(`[seed] createCampaign #${CAMPAIGN_ID}`);
    } catch (e) {
      log(`[seed] createCampaign bỏ qua (đã tồn tại/lỗi): ${errorMessage(e)}`);
    }
  }

  if (!campaignActive) {
    log(
      `[seed] CẢNH BÁO: campaign #${CAMPAIGN_ID} chưa active. Đăng ký ADMIN_PRIVATE_KEY (DEFAULT_ADMIN_ROLE) hoặc tạo campaign trước khi donate.`,
    );
  }

  // ── 5. 30 donor donate ──
  const token = await vault.token();
  let donatedCount = 0;
  for (let i = 0; i < donors.length; i++) {
    const d = donors[i];
    const dAddr = await d.getAddress();
    const donorVault = new ethers.Contract(VAULT_ADDR, VAULT_ABI, d);
    const donorMockVnd = new ethers.Contract(MOCKVND_ADDR, MOCKVND_ABI, d);

    // Approve vault chi MockVnd thay donor.
    try {
      const bal = await donorMockVnd.balanceOf(dAddr);
      if (bal < DONATION_AMOUNT) {
        log(`[seed] donor ${i} (${dAddr}) không đủ MockVND (${bal}), bỏ qua donate.`);
        continue;
      }
      const approveTx = await donorMockVnd.approve(VAULT_ADDR, DONATION_AMOUNT);
      await waitTx(approveTx as { wait: () => Promise<unknown> });
      const donateTx = await donorVault.donate(
        CAMPAIGN_ID,
        DONATION_AMOUNT,
        ethers.keccak256(ethers.toUtf8Bytes(`donation:${i}`)),
        {
          nonce: await provider.getTransactionCount(dAddr, "pending"),
        },
      );
      await waitTx(donateTx as { wait: () => Promise<unknown> });
      donatedCount++;
      log(`[seed] donate #${i} ${DONATION_AMOUNT} → campaign #${CAMPAIGN_ID}`);
    } catch (e) {
      log(`[seed] donor ${i} donate bỏ qua: ${errorMessage(e)}`);
    }
  }
  log(`[seed] Đã donate thành công ${donatedCount}/${DONATION_COUNT} lần.`);

  // ── 6. Tạo proposal ──
  const registryRoot = ethers.keccak256(ethers.toUtf8Bytes("registry-root-demo-v1"));
  const nullifierHash = ethers.keccak256(ethers.toUtf8Bytes("nullifier-demo-v1"));

  const pCountBefore = await vault.proposalCount();
  log(`[seed] proposalCount trước = ${pCountBefore}`);

  // 6a. SET_REGISTRY_ROOT
  const metaSetRoot = `ipfs://Qmseed-set-registry-root-${Date.now()}`;
  try {
    const tx = await vault.createProposal(
      P_TYPE_SET_REGISTRY_ROOT,
      encodeSetRegistryRoot(1, registryRoot),
      ethers.randomBytes(32),
      metaSetRoot,
    );
    await waitTx(tx as { wait: () => Promise<unknown> });
    log(`[seed] Tạo proposal SET_REGISTRY_ROOT`);
  } catch (e) {
    log(`[seed] Tạo SET_REGISTRY_ROOT bỏ qua: ${errorMessage(e)}`);
  }

  // 6b. DISBURSE (cần ZK proof hợp lệ khi execute → để ở trạng thái Pending/Queued cho demo)
  const metaDisburse = `ipfs://Qmseed-disburse-yagi-${Date.now()}`;
  try {
    const tx = await vault.createProposal(
      P_TYPE_DISBURSE,
      encodeDisbursePayload({
        campaignId: CAMPAIGN_ID,
        token,
        amount: DONATION_AMOUNT,
        payout: await donors[0].getAddress(),
        categoryId: 1,
        roundId: 1,
        registryVersion: 1,
        nullifierHash,
      }),
      ethers.randomBytes(32),
      metaDisburse,
    );
    await waitTx(tx as { wait: () => Promise<unknown> });
    log(`[seed] Tạo proposal DISBURSE ${DONATION_AMOUNT}`);
  } catch (e) {
    log(`[seed] Tạo DISBURSE bỏ qua: ${errorMessage(e)}`);
  }

  const pCountAfter = await vault.proposalCount();
  log(`[seed] proposalCount sau = ${pCountAfter}`);
  log("[seed] Hoàn tất seed-demo.");
}

function errorMessage(e: unknown): string {
  if (e instanceof Error) {
    return e.message;
  }
  return String(e);
}

main().catch((error) => {
  // eslint-disable-next-line no-console -- in lỗi khi script thất bại
  console.error(error);
  process.exitCode = 1;
});
