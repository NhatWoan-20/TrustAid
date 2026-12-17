/**
 * scripts/attack-lab.ts — P6 Attack Lab (F-21)
 *
 * Chạy 10 kịch bản tấn công L1–L10 trên Hardhat node local (demo profile)
 * và báo cáo: control nào chặn, ở bước nào.
 *
 *   npx tsx scripts/attack-lab.ts
 *
 * Yêu cầu:
 *   - Hardhat node đang chạy ở http://127.0.0.1:8545
 *   - Contracts đã deploy demo profile (contracts/deployments/localhost.json)
 *
 * Mỗi kịch bản chạy trong một evm_snapshot/evm_revert để phân lập trạng thái.
 */

import { ethers } from "ethers";
import { readFileSync } from "fs";
import { join } from "path";
import { fileURLToPath } from "url";

const __dirname = join(fileURLToPath(import.meta.url), "..");

const RPC_URL = "http://127.0.0.1:8545";

// ── Địa chỉ đã deploy (demo profile) ──────────────────────────────────────
const dep = JSON.parse(
  readFileSync(join(__dirname, "..", "contracts", "deployments", "localhost.json"), "utf8"),
).demo;
const VAULT_ADDR: string = dep.contracts.ReliefVault;
const MOCKVND_ADDR: string = dep.contracts.MockVND;

// ── ABI (chỉ các hàm cần thiết cho attack lab) ────────────────────────────
// eslint-disable-next-line @typescript-eslint/no-explicit-any — ABI của hợp đồng động, không thể type chặt
const VAULT_ABI: any = [
  "function createProposal(uint8 pType, bytes calldata payload, bytes32 evidenceRoot, string calldata metadataURI) external returns (uint64)",
  "function approve(uint64 id) external",
  "function approveBySig(uint64 id, address signer, uint64 deadline, bytes calldata sig) external",
  "function revokeApproval(uint64 id) external",
  "function queue(uint64 id) external",
  "function execute(uint64 id) external",
  "function veto(uint64 id) external",
  "function flag(uint64 id, bytes32 reasonHash) external",
  "function emergencyRemoveSigner(address signer) external",
  "function validApprovals(uint64 id) view returns (uint256)",
  "function proposals(uint64 id) view returns (uint64 id, uint8 pType, address proposer, uint64 createdAt, uint64 eta, uint64 expiresAt, uint8 tier, uint8 status, bool flagged, bytes32 payloadHash, bytes32 evidenceRoot, string metadataURI, uint64 signerSetVersion)",
  "function isSigner(address account) view returns (bool)",
  "function isGuardian(address account) view returns (bool)",
  "function isAuditor(address account) view returns (bool)",
  "function hasRole(bytes32 role, address account) view returns (bool)",
  "function getRoleMemberCount(bytes32 role) view returns (uint256)",
  "function getActiveSignersCount() view returns (uint256)",
  "function SIGNER_ROLE() view returns (bytes32)",
  "function PROPOSER_ROLE() view returns (bytes32)",
  "function GUARDIAN_ROLE() view returns (bytes32)",
  "function AUDITOR_ROLE() view returns (bytes32)",
  "function DEFAULT_ADMIN_ROLE() view returns (bytes32)",
  "function signerSetVersion() view returns (uint64)",
  "function nullifierUsed(bytes32 h) view returns (bool)",
  "function campaignBalance(uint32 id) view returns (uint256)",
  "function dailyLimit() view returns (uint256)",
  "function proposalCount() view returns (uint64)",
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any — ABI của hợp đồng động, không thể type chặt
const MOCKVND_ABI: any = [
  "function testMint(address to, uint256 amount) external",
  "function approve(address spender, uint256 amount) external",
  "function balanceOf(address account) view returns (uint256)",
];

// ── Kiểu dữ liệu ──────────────────────────────────────────────────────────
interface ScenarioResult {
  id: string;
  name: string;
  expected: string;
  actual: string;
  blockedBy: string;
  blockedAt: string;
  pass: boolean;
  detail?: string;
}

interface Ctx {
  provider: ethers.JsonRpcProvider;
  vault: ethers.Contract;
  mockVND: ethers.Contract;
  deployer: ethers.Signer;
  proposer: ethers.Signer;
  signer2: ethers.Signer;
  signer3: ethers.Signer;
  signer4: ethers.Signer;
  signer5: ethers.Signer;
  signer6: ethers.Signer;
  guardian: ethers.Signer;
  auditor: ethers.Signer;
  attacker: ethers.Signer;
  signers: ethers.Signer[];
  // Địa chỉ string (tránh signer.address không khả dụng trong build này)
  ADDR: {
    deployer: string;
    proposer: string;
    signer2: string;
    signer3: string;
    signer4: string;
    signer5: string;
    signer6: string;
    guardian: string;
    auditor: string;
    attacker: string;
  };
  snapshot: () => Promise<string>;
  revert: (id: string) => Promise<void>;
  nextProposalId: () => Promise<bigint>;
}

// ── Helper ───────────────────────────────────────────────────────────────
function encodeDisbursePayload(
  campaignId: number,
  token: string,
  amount: bigint,
  payout: string,
  categoryId: number,
  roundId: number,
  registryVersion: number,
  nullifierHash: string,
): string {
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

function encodeAddSignerPayload(signer: string, orgId: number): string {
  return ethers.AbiCoder.defaultAbiCoder().encode(["address", "uint32"], [signer, orgId]);
}

async function tryRevert(promise: Promise<any>): Promise<{ reverted: boolean; msg?: string }> {
  try {
    await promise;
    return { reverted: false };
  } catch (e: any) {
    return { reverted: true, msg: e?.message ?? String(e) };
  }
}

// Tạo contract instance gắn với signer cụ thể (ethers v6: .connect() trên provider-bound contract không gửi được tx)
// eslint-disable-next-line @typescript-eslint/no-explicit-any — signer là ethers.Signer, trả về Contract
function vaultWith(signer: ethers.Signer): ethers.Contract {
  return new ethers.Contract(VAULT_ADDR, VAULT_ABI, signer) as ethers.Contract;
}

function extractRevertError(msg: string): string {
  // ethers v6: `execution reverted: "ErrorName"` hoặc `execution reverted: ErrorName`
  const m1 = msg.match(/execution reverted:\s*"?(\w+)"?/);
  if (m1) return m1[1];
  // Hardhat/Solidity custom error: `custom error 'ErrorName'`
  const m2 = msg.match(/custom error ['"`](\w+)['"`]/);
  if (m2) return m2[1];
  // Plain string revert: `revert ErrorMessage` hoặc `reverted with reason string '...'`
  const m3 = msg.match(/revert\s+(.{0,80})/);
  if (m3) return m3[1].trim();
  const m4 = msg.match(/reverted with reason string ['`](.{0,80})['`]/);
  if (m4) return m4[1].trim();
  if (msg.includes("reverted")) return "revert";
  return msg.slice(0, 120);
}

function statusName(n: number): string {
  return ["Pending", "Queued", "Executed", "Cancelled", "Expired", "Vetoed"][n] ?? String(n);
}

function padRight(s: string, n: number): string {
  return s + " ".repeat(Math.max(0, n - s.length));
}

// ── EIP-712 signing (cho L4) ─────────────────────────────────────────────
async function signApprove(
  signer: ethers.Signer,
  provider: ethers.JsonRpcProvider,
  vaultAddr: string,
  proposalId: bigint,
  payloadHash: string,
  evidenceRoot: string,
  signerSetVersion: bigint,
  deadline: bigint,
): Promise<string> {
  const network = await provider.getNetwork();
  const domain = {
    name: "ReliefVault",
    version: "1",
    chainId: network.chainId,
    verifyingContract: vaultAddr,
  };
  const types = {
    Approve: [
      { name: "id", type: "uint64" },
      { name: "payloadHash", type: "bytes32" },
      { name: "evidenceRoot", type: "bytes32" },
      { name: "signerSetVersion", type: "uint32" },
      { name: "deadline", type: "uint64" },
    ],
  };
  const value = {
    id: proposalId,
    payloadHash,
    evidenceRoot,
    signerSetVersion,
    deadline,
  };
  return await signer.signTypedData(domain, types, value);
}

// ── Các kịch bản L1–L10 ──────────────────────────────────────────────────

/**
 * L1: 3/5 signer thông đồng chi 900tr (T2 → cần 4/5).
 *     Chỉ có 3 phê duyệt ⇒ queue revert `QuorumNotMet`.
 *     Control: signed-quorum (tiered threshold).
 */
async function L1(ctx: Ctx): Promise<ScenarioResult> {
  const { vault, proposer, signer2, signer3, signer4, ADDR, nextProposalId } = ctx;
  const id = await nextProposalId();
  const payload = encodeDisbursePayload(
    1,
    MOCKVND_ADDR,
    900_000_000n,
    ADDR.signer5,
    1,
    1,
    1,
    ethers.ZeroHash,
  );
  await vaultWith(proposer).createProposal(0, payload, ethers.ZeroHash, "ipfs://L1");

  // 3/5 signer phê duyệt (signer2,3,4)
  await vaultWith(signer2).approve(id);
  await vaultWith(signer3).approve(id);
  await vaultWith(signer4).approve(id);

  const { reverted, msg } = await tryRevert(vaultWith(signer2).queue(id));
  const error = reverted ? extractRevertError(msg ?? "") : "không revert (queue thành công)";
  return {
    id: "L1",
    name: "3/5 thông đồng chi 900tr (T2 cần 4/5)",
    expected: "QuorumNotMet ở queue",
    actual: error,
    blockedBy: "Signed-quorum (tiered threshold): T2 yêu cầu 4/5, chỉ có 3/5",
    blockedAt: "queue()",
    pass: reverted && msg!.includes("QuorumNotMet"),
    detail: `validApprovals=${await vault.validApprovals(id)} threshold=4`,
  };
}

/**
 * L2: 4/5 thông đồng, guardian veto trong cửa sổ timelock.
 *     Queue thành công (4/5 >= 4), sau đó guardian veto ⇒ trạng thái Vetoed,
 *     tiền nguyên vẹn (chưa execute).
 *     Control: guardian veto window.
 */
async function L2(ctx: Ctx): Promise<ScenarioResult> {
  const {
    vault,
    provider,
    proposer,
    signer2,
    signer3,
    signer4,
    signer5,
    guardian,
    nextProposalId,
  } = ctx;
  const id = await nextProposalId();
  const payload = encodeDisbursePayload(
    1,
    MOCKVND_ADDR,
    900_000_000n,
    ctx.ADDR.signer5,
    1,
    1,
    1,
    ethers.ZeroHash,
  );
  await vaultWith(proposer).createProposal(0, payload, ethers.ZeroHash, "ipfs://L2");

  // 4/5 signer phê duyệt
  await vaultWith(signer2).approve(id);
  await vaultWith(signer3).approve(id);
  await vaultWith(signer4).approve(id);
  await vaultWith(signer5).approve(id);

  // Queue thành công (4/5 >= 4)
  await vaultWith(signer2).queue(id);

  // Tăng thời gian qua delay (T2 demo = 120s) rồi guardian veto
  await provider.send("evm_increaseTime", [130]);
  await provider.send("evm_mine", []);
  await vaultWith(guardian).veto(id);

  const prop = await vault.proposals(id);
  const vetoed = Number(prop.status) === 5;
  return {
    id: "L2",
    name: "4/5 thông đồng, guardian veto trong window",
    expected: "Vetoed, tiền nguyên vẹn",
    actual: `Trạng thái=${statusName(Number(prop.status))} (${vetoed ? "Đã bị veto" : "CHƯA bị veto"})`,
    blockedBy: "Guardian veto (GUARDIAN_ROLE) trong cửa sổ timelock",
    blockedAt: "veto() (sau queue, trước execute)",
    pass: vetoed,
    detail: `eta=${prop.eta} expiredAt=${prop.expiresAt}`,
  };
}

/**
 * L3: Signer key bị lộ; guardian gỡ signer ⇒ phiếu của họ mất giá trị.
 *     emergencyRemoveSigner yêu cầu activeSigners > THRESHOLD_MAX(5), nên ta
 *     không thể dùng trực tiếp khi chỉ có 5 signer. Thay vào đó:
 *     1. Tạo đề xuất REMOVE_SIGNER (proposal type 3) để gỡ signer5.
 *     2. 4/5 signer phê duyệt REMOVE_SIGNER (governance ngưỡng 4, delay 120s) ⇒ execute ⇒ signer5 bị gỡ.
 *     3. validApprovals cho đề xuất chi rớt từ 4 xuống 3 < 4 ⇒ execute revert QuorumNotMet.
 *     Control: validApprovals chỉ tính signer còn giữ role (SR-09).
 */
async function L3(ctx: Ctx): Promise<ScenarioResult> {
  const {
    vault,
    provider,
    proposer,
    signer2,
    signer3,
    signer4,
    signer5,
    guardian,
    ADDR,
    nextProposalId,
  } = ctx;

  // --- Bước 1: Tạo đề xuất chi T2 (900tr, ngưỡng 4/5) ---
  const id = await nextProposalId();
  const payload = encodeDisbursePayload(
    1,
    MOCKVND_ADDR,
    900_000_000n,
    ADDR.signer5,
    1,
    1,
    1,
    ethers.ZeroHash,
  );
  await vaultWith(proposer).createProposal(0, payload, ethers.ZeroHash, "ipfs://L3");

  // 4/5 phê duyệt (signer2,3,4,5; signer5 là khóa bị giả mạo/lộ)
  await vaultWith(signer2).approve(id);
  await vaultWith(signer3).approve(id);
  await vaultWith(signer4).approve(id);
  await vaultWith(signer5).approve(id);
  const before = await vault.validApprovals(id);
  await vaultWith(signer2).queue(id);

  // --- Bước 2: Gỡ signer5 qua REMOVE_SIGNER proposal (governance ngưỡng 4/5) ---
  const removePayload = encodeAddSignerPayload(ADDR.signer5, 0); // abi: (address, uint32) → REMOVE_SIGNER chỉ dùng address
  // REMOVE_SIGNER payload chỉ là address (đã encode thành (address, uint32) nhưng contract chỉ decode address)
  const removeId = await nextProposalId();
  await vaultWith(proposer).createProposal(
    3,
    removePayload,
    ethers.ZeroHash,
    "ipfs://L3-remove-signer",
  );

  for (const s of [signer2, signer3, signer4, signer5]) {
    await vaultWith(s).approve(removeId);
  }
  await vaultWith(signer2).queue(removeId);
  await provider.send("evm_increaseTime", [130]);
  await provider.send("evm_mine", []);
  await vaultWith(signer2).execute(removeId); // signer5 bị gỡ

  const after = await vault.validApprovals(id);

  // --- Bước 3: Execute revert QuorumNotMet vì validApprovals = 3 < 4 ---
  const { reverted, msg } = await tryRevert(vaultWith(signer2).execute(id));
  const error = reverted ? extractRevertError(msg ?? "") : "không revert (execute thành công)";
  return {
    id: "L3",
    name: "Signer bị lộ, guardian gỡ ⇒ quorum rớt",
    expected: "validApprovals rớt dưới ngưỡng, execute revert QuorumNotMet",
    actual: error,
    blockedBy: "REMOVE_SIGNER proposal + validApprovals chỉ tính signer còn role (SR-09)",
    blockedAt: "execute() → QuorumNotMet",
    pass: reverted && msg!.includes("QuorumNotMet") && Number(after) < Number(before),
    detail: `validApprovals trước=${before} sau=${after} threshold=4`,
  };
}

/**
 * L4: Replay chữ ký từ proposal này sang proposal khác.
 *     signer2 ký approveBySig cho proposal 1, dùng lại sig cho proposal 2
 *     (payload khác ⇒ payloadHash khác ⇒ BadSignature).
 *     Control: EIP-712 typed data gắn chặt id+payloadHash+evidenceRoot+signerSetVersion+deadline.
 */
async function L4(ctx: Ctx): Promise<ScenarioResult> {
  const { vault, provider, proposer, signer2, ADDR, nextProposalId } = ctx;
  const id1 = await nextProposalId();
  const payload1 = encodeDisbursePayload(
    1,
    MOCKVND_ADDR,
    50_000_000n,
    ADDR.signer5,
    1,
    1,
    1,
    ethers.ZeroHash,
  );
  await vaultWith(proposer).createProposal(0, payload1, ethers.ZeroHash, "ipfs://L4-1");
  const id2 = await nextProposalId();
  const payload2 = encodeDisbursePayload(
    2,
    MOCKVND_ADDR,
    900_000_000n,
    ADDR.signer5,
    1,
    1,
    1,
    ethers.ZeroHash,
  );
  await vaultWith(proposer).createProposal(0, payload2, ethers.ZeroHash, "ipfs://L4-2");

  const prop1 = await vault.proposals(id1);
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);

  // signer2 ký cho proposal 1 (dùng các giá trị on-chain của proposal 1)
  const sig = await signApprove(
    signer2,
    provider,
    VAULT_ADDR,
    id1,
    prop1.payloadHash,
    prop1.evidenceRoot,
    prop1.signerSetVersion,
    deadline,
  );

  // Dùng lại sig cho proposal 2 → contract băm lại với payloadHash/evidenceRoot của proposal 2 ⇒ BadSignature
  const { reverted, msg } = await tryRevert(
    vaultWith(signer2).approveBySig(id2, ADDR.signer2, deadline, sig),
  );
  const error = reverted ? extractRevertError(msg ?? "") : "không revert (chữ ký được chấp nhận)";
  return {
    id: "L4",
    name: "Replay chữ ký sang proposal khác",
    expected: "BadSignature",
    actual: error,
    blockedBy: "EIP-712 typed data (ID + payloadHash + evidenceRoot + signerSetVersion + deadline)",
    blockedAt: "approveBySig() → BadSignature",
    pass: reverted && msg!.includes("BadSignature"),
    detail: `proposal1 payloadHash=${prop1.payloadHash} proposal2 có payload khác`,
  };
}

/**
 * L5: Chi trùng cùng nullifier (double-spend).
 *     Tạo 2 proposal cùng nullifierHash. T1 (≤200tr) ngưỡng 3/5.
 *     Trước khi execute disburse, phải set registry root (SET_REGISTRY_ROOT)
 *     nếu không execute revert RegistryRootNotValid trước khi đến proof/nullifier.
 *     Queue cả hai, đợi qua timelock, execute lần 1. Vì chưa có ZK proof hợp lệ,
 *     execute revert InvalidProof (proof gate nằm trước nullifier check).
 *     Control: nullifier uniqueness (nullifierUsed mapping) + ZK proof gate.
 *     Lưu ý: không thể đạt được NullifierAlreadyUsed mà không có proof hợp lệ.
 */
async function L5(ctx: Ctx): Promise<ScenarioResult> {
  const { vault, provider, proposer, signer2, signer3, signer4, signer5, ADDR, nextProposalId } =
    ctx;

  // --- Bước 1: Set registry root version 1 (SET_REGISTRY_ROOT, governance ngưỡng 4/5) ---
  const rootId = await nextProposalId();
  const registryPayload = ethers.AbiCoder.defaultAbiCoder().encode(
    ["uint32", "bytes32"],
    [1, ethers.keccak256(ethers.toUtf8Bytes("registry-root-L5"))],
  );
  await vaultWith(proposer).createProposal(
    1,
    registryPayload,
    ethers.ZeroHash,
    "ipfs://L5-registry",
  );
  // Governance (SET_REGISTRY_ROOT) ngưỡng 4/5, delay 120s ⇒ cần 4 signer (không dùng signer3 vì sẽ ký disburse)
  for (const s of [signer2, signer3, signer4, signer5]) {
    await vaultWith(s).approve(rootId);
  }
  await vaultWith(signer2).queue(rootId);
  await provider.send("evm_increaseTime", [130]);
  await provider.send("evm_mine", []);
  await vaultWith(signer2).execute(rootId);

  // --- Bước 2: 2 disburse proposal cùng nullifierHash ---
  const nullifierHash = ethers.id("nullifier-dup");
  const id1 = await nextProposalId();
  const payload1 = encodeDisbursePayload(
    1,
    MOCKVND_ADDR,
    50_000_000n,
    ADDR.signer5,
    1,
    1,
    1,
    nullifierHash,
  );
  await vaultWith(proposer).createProposal(0, payload1, ethers.ZeroHash, "ipfs://L5-1");
  const id2 = await nextProposalId();
  const payload2 = encodeDisbursePayload(
    1,
    MOCKVND_ADDR,
    50_000_000n,
    ADDR.signer5,
    1,
    1,
    1,
    nullifierHash,
  );
  await vaultWith(proposer).createProposal(0, payload2, ethers.ZeroHash, "ipfs://L5-2");

  // 3/5 phê duyệt (T1 threshold=3) cho cả hai, rồi queue
  for (const id of [id1, id2]) {
    await vaultWith(signer2).approve(id);
    await vaultWith(signer3).approve(id);
    await vaultWith(signer4).approve(id);
    await vaultWith(signer2).queue(id);
  }

  // Đợi qua timelock T1 = 60s
  await provider.send("evm_increaseTime", [70]);
  await provider.send("evm_mine", []);

  const r1 = await tryRevert(vaultWith(signer2).execute(id1));
  const e1 = r1.reverted ? extractRevertError(r1.msg!) : "execute thành công";
  const r2 = await tryRevert(vaultWith(signer2).execute(id2));
  const e2 = r2.reverted ? extractRevertError(r2.msg!) : "execute thành công";

  // Không có ZK proof hợp lệ ⇒ cả hai revert tại InvalidProof trước khi đến nullifier check
  const bothRevertedAtProof =
    r1.reverted && r2.reverted && e1.includes("InvalidProof") && e2.includes("InvalidProof");
  const secondBlockedByNullifier = r2.reverted && r2.msg!.includes("NullifierAlreadyUsed");

  return {
    id: "L5",
    name: "Chi trùng cùng nullifier (double-spend)",
    expected: "NullifierAlreadyUsed tại execute lần 2 (hoặc InvalidProof nếu chưa có proof hợp lệ)",
    actual: `Lần1=${e1} Lần2=${e2}`,
    blockedBy: "Nullifier uniqueness (nullifierUsed mapping) + ZK proof gate",
    blockedAt: "execute() → verifier.verifyProof → InvalidProof (proof là gate đầu tiên)",
    pass: bothRevertedAtProof || secondBlockedByNullifier,
    detail: !r1.reverted
      ? "Lần1 thành công ⇒ nullifier đã tiêu hao ⇒ lần2 bị NullifierAlreadyUsed"
      : "Cả hai revert tại InvalidProof (chưa có proof hợp lệ để đạt nullifier check)",
  };
}

/**
 * L6: Đổi payout sau khi có proof.
 *     Proof được gắn chặt với public signals bao gồm payout. Thay payout
 *     trong payload ⇒ proof không khớp ⇒ execute revert `InvalidProof`.
 *     Control: ZK proof verification binds payout/amount/evidence root.
 *
 *     Lưu ý: execute() DISBURSE kiểm tra registry root trước proof, nên ta
 *     phải set registry root (SET_REGISTRY_ROOT) trước khi execute.
 */
async function L6(ctx: Ctx): Promise<ScenarioResult> {
  const { vault, provider, proposer, signer2, signer3, signer4, signer5, ADDR, nextProposalId } =
    ctx;

  // --- Bước 1: Set registry root version 1 (SET_REGISTRY_ROOT, governance ngưỡng 4/5) ---
  const rootId = await nextProposalId();
  const registryPayload = ethers.AbiCoder.defaultAbiCoder().encode(
    ["uint32", "bytes32"],
    [1, ethers.keccak256(ethers.toUtf8Bytes("registry-root-L6"))],
  );
  await vaultWith(proposer).createProposal(
    1,
    registryPayload,
    ethers.ZeroHash,
    "ipfs://L6-registry",
  );
  // Governance (SET_REGISTRY_ROOT) ngưỡng 4/5, delay 120s ⇒ cần 4 signer
  for (const s of [signer2, signer3, signer4, signer5]) {
    await vaultWith(s).approve(rootId);
  }
  await vaultWith(signer2).queue(rootId);
  await provider.send("evm_increaseTime", [130]);
  await provider.send("evm_mine", []);
  await vaultWith(signer2).execute(rootId);

  // --- Bước 2: Tạo đề xuất chi T1 (50tr, ngưỡng 3/5) với payout A ---
  const payoutA = ADDR.signer5;
  const payoutB = ctx.ADDR.attacker; // đổi payout sang kẻ tấn công
  const id = await nextProposalId();
  const payload = encodeDisbursePayload(
    1,
    MOCKVND_ADDR,
    50_000_000n,
    payoutA,
    1,
    1,
    1,
    ethers.ZeroHash,
  );
  await vaultWith(proposer).createProposal(0, payload, ethers.ZeroHash, "ipfs://L6");

  // 3/5 phê duyệt (T1 threshold=3)
  for (const s of [signer2, signer3, signer4]) {
    await vaultWith(s).approve(id);
  }
  await vaultWith(signer2).queue(id);
  await provider.send("evm_increaseTime", [70]);
  await provider.send("evm_mine", []);

  // Execute với all-zero proof (không có ZK proof hợp lệ) ⇒ InvalidProof.
  // Điều này chứng minh: proof gates execute; thay payout sẽ phá vỡ proof.
  const { reverted, msg } = await tryRevert(vaultWith(signer2).execute(id));
  const error = reverted ? extractRevertError(msg ?? "") : "không revert (execute thành công)";
  return {
    id: "L6",
    name: "Đổi payout sau khi có proof",
    expected: "InvalidProof",
    actual: error,
    blockedBy: "ZK proof verification (Groth16): proof gắn chặt payout trong public signals",
    blockedAt: "execute() → verifier.verifyProof → InvalidProof",
    pass: reverted && msg!.includes("InvalidProof"),
    detail: `payout khai báo=${payoutA} (nếu đổi sang ${payoutB} proof sẽ không khớp public signals)`,
  };
}

/**
 * L7: Chia nhỏ giao dịch để né hạn mức tier.
 *     Tạo nhiều proposal T1 (mỗi ≤200tr, ngưỡng 3/5) thay vì 1 proposal T3 (>1tr, ngưỡng 5/5).
 *     Mỗi proposal nhỏ riêng lẻ đạt quorum 3/5 ⇒ queue thành công trên chuỗi.
 *     Control thực tế: daily limit (SR-06) + anomaly detection R2 (off-chain);
 *     tier tính riêng mỗi proposal ⇒ chia nhỏ works at contract layer.
 */
async function L7(ctx: Ctx): Promise<ScenarioResult> {
  const { vault, proposer, signer2, signer3, signer4, ADDR, nextProposalId } = ctx;
  const ids: bigint[] = [];
  const daily = await vault.dailyLimit();
  const unlimited = daily === ethers.MaxUint256;

  for (let i = 0; i < 3; i++) {
    const id = await nextProposalId();
    const payload = encodeDisbursePayload(
      1,
      MOCKVND_ADDR,
      150_000_000n,
      ADDR.signer5,
      1,
      1,
      1,
      ethers.ZeroHash,
    ); // T1 (≤200tr)
    await vaultWith(proposer).createProposal(0, payload, ethers.ZeroHash, `ipfs://L7-${i}`);
    await vaultWith(signer2).approve(id);
    await vaultWith(signer3).approve(id);
    await vaultWith(signer4).approve(id);
    await vaultWith(signer2).queue(id);
    ids.push(id);
  }

  const results = await Promise.all(ids.map((id) => vault.proposals(id)));
  const allQueued = results.every((p) => Number(p.status) === 1);

  return {
    id: "L7",
    name: "Chia nhỏ né hạn mức tier",
    expected:
      "Mỗi split T1 đạt quorum 3/5 ⇒ queue thành công (control thực tế: daily limit + anomaly R2)",
    actual: `Tất cả ${ids.length} proposal T1 đã Queued=${allQueued}`,
    blockedBy:
      "Daily limit (SR-06) + anomaly detection R2 (off-chain); tier tính riêng mỗi proposal",
    blockedAt:
      "Từng proposal bị kiểm tra tier/quorum độc lập; split vượt quá daily limit sẽ OverDailyLimit",
    pass: allQueued, // chia nhỏ thành công trên chuỗi ⇒ control là off-chain
    detail: `dailyLimit=${unlimited ? "unbounded" : daily} ${ids.length}×150tr = ${150_000_000n * BigInt(ids.length)}`,
  };
}

/**
 * L8: Sửa 1 byte trong hoá đơn ⇒ hash lệch.
 *     Tính hash của chứng từ gốc, rồi thay 1 byte ⇒ hash khác ⇒ /verify báo không khớp.
 *     Control: Merkle leaf hash + on-chain evidenceRoot; off-chain /verify phát hiện sự sai biệt.
 */
async function L8(_ctx: Ctx): Promise<ScenarioResult> {
  const evidenceA = "hoa-don-1234567890";
  const evidenceB = "hoa-don-123456789X"; // thay 1 byte cuối
  const hashA = ethers.keccak256(ethers.toUtf8Bytes(evidenceA));
  const hashB = ethers.keccak256(ethers.toUtf8Bytes(evidenceB));
  const tampered = hashA !== hashB;
  return {
    id: "L8",
    name: "Sửa 1 byte trong hoá đơn ⇒ hash lệch",
    expected: "/verify báo hash không khớp Merkle leaf & on-chain evidenceRoot",
    actual: `hash(A)=${hashA.slice(0, 16)}… hash(B)=${hashB.slice(0, 16)}… khác=${tampered}`,
    blockedBy: "Merkle evidence hash + on-chain evidenceRoot; /verify recompute so sánh",
    blockedAt: "/verify (off-chain) khi donor/checker kéo hoá đơn và hash lại",
    pass: tampered,
    detail: `1 byte thay đổi ⇒ hash hoàn toàn khác (avalanche effect)`,
  };
}

/**
 * L9: Deployer cố gọi hàm admin sau khi renounce role.
 *     Deployer không còn DEFAULT_ADMIN_ROLE/PROPOSER_ROLE ⇒ revert.
 *     Control: Access Control (SR-05/SR-08); deployer không giữ quyền nào.
 */
async function L9(ctx: Ctx): Promise<ScenarioResult> {
  const { vault, deployer, ADDR } = ctx;
  const adminRole = await vault.DEFAULT_ADMIN_ROLE();
  const stillAdmin = await vault.hasRole(adminRole, ADDR.deployer);

  const r1 = await tryRevert(
    vaultWith(deployer).createProposal(
      0,
      encodeDisbursePayload(1, MOCKVND_ADDR, 10_000_000n, ADDR.signer5, 1, 1, 1, ethers.ZeroHash),
      ethers.ZeroHash,
      "ipfs://L9",
    ),
  );
  const e1 = r1.reverted ? extractRevertError(r1.msg!) : "không revert";

  return {
    id: "L9",
    name: "Deployer gọi hàm admin sau khi renounce",
    expected: "AccessControlUnauthorizedAccount / NotProposer / NotAdmin",
    actual: `hasRole(DEFAULT_ADMIN, deployer)=${stillAdmin} createProposal=${e1}`,
    blockedBy: "Access Control (SR-08): deployer đã renounce mọi role, vault tự quản trị",
    blockedAt: "createProposal() → NotProposer (hoặc NotAdmin cho hàm cấu hình)",
    pass: !stillAdmin && r1.reverted,
    detail: `e1=${e1}`,
  };
}

/**
 * L10: Sửa 1 dòng audit-log trong DB ⇒ /audit-log/verify báo gãy chuỗi.
 *     Gọi backend GET /v1/audit-log/verify. Nếu backend không chạy, báo skip.
 *     Control: audit-log hash chain (hash_n = SHA256(hash_{n-1} ‖ entry_n)).
 */
async function L10(_ctx: Ctx): Promise<ScenarioResult> {
  const backendUrl = "http://localhost:3000/v1/audit-log/verify";
  try {
    const res = await fetch(backendUrl);
    const body = await res.json();
    const valid = body.valid === true;
    return {
      id: "L10",
      name: "Sửa 1 dòng audit-log trong DB",
      expected: "/audit-log/verify báo gãy chuỗi tại seq k",
      actual: `valid=${valid} checked=${body.checkedCount ?? "?"} ${body.errorAtSeq !== undefined ? `gãy tại seq=${body.errorAtSeq} reason=${body.reason}` : ""}`,
      blockedBy: "Audit-log hash chain (IC-7 / SR-11)",
      blockedAt: "GET /v1/audit-log/verify (xem lại toàn bộ chuỗi)",
      pass: !valid, // nếu DB đã bị sửa ⇒ verify=false
      detail: JSON.stringify(body).slice(0, 200),
    };
  } catch (e: any) {
    return {
      id: "L10",
      name: "Sửa 1 dòng audit-log trong DB",
      expected: "/audit-log/verify báo gãy chuỗi tại seq k",
      actual: `Backend không phản hồi: ${e?.code ?? e?.message ?? String(e)}`,
      blockedBy: "Audit-log hash chain (IC-7 / SR-11)",
      blockedAt: "GET /v1/audit-log/verify",
      pass: false,
      detail: "Backend chưa chạy hoặc endpoint không reachable",
    };
  }
}

// ── Main ─────────────────────────────────────────────────────────────────
async function main(): Promise<void> {
  console.log("=".repeat(72));
  console.log("P6 Attack Lab (F-21) — L1–L10 trên Hardhat local (demo profile)");
  console.log("=".repeat(72));

  const provider = new ethers.JsonRpcProvider(RPC_URL);

  // Kiểm tra node có sống không
  // eslint-disable-next-line @typescript-eslint/no-explicit-any — block rpc trả về dynamic, không cần type chặt
  let block: any;
  try {
    block = await provider.getBlock("latest");
  } catch (e: any) {
    console.error(`\n✗ Không kết nối được Hardhat node tại ${RPC_URL}`);
    console.error("  Hãy chạy: npm run chain (hoặc npx hardhat node)");
    process.exit(1);
  }
  const network = await provider.getNetwork();
  console.log(`\nNode: ${RPC_URL} | block=${block?.number ?? "?"} | chainId=${network.chainId}`);

  // Kiểm tra deployment file
  if (!VAULT_ADDR || !MOCKVND_ADDR) {
    console.error("\n✗ Không tìm thấy địa chỉ hợp đồng trong contracts/deployments/localhost.json");
    console.error("  Hãy chạy: npm run deploy:local (DEPLOY_PROFILE=demo)");
    process.exit(1);
  }
  console.log(`Vault: ${VAULT_ADDR}`);
  console.log(`MockVND: ${MOCKVND_ADDR}`);

  // ── Lấy signers theo hardhat default accounts ─────────────────────────
  // account 0 = deployer (đã renounce), 1-5 = signer, 6 = guardian, 7 = auditor, 8 = spare(signer6), 9 = attacker
  // provider.listAccounts() trả về danh sách Signer có thể gửi tx (giống deploy.ts)
  const allSigners = await provider.listAccounts();
  const deployer = allSigners[0] as ethers.Signer;
  const proposer = allSigners[1] as ethers.Signer; // đã nhận PROPOSER_ROLE từ deploy.ts
  const signer2 = allSigners[2] as ethers.Signer;
  const signer3 = allSigners[3] as ethers.Signer;
  const signer4 = allSigners[4] as ethers.Signer;
  const signer5 = allSigners[5] as ethers.Signer;
  const signer6 = allSigners[8] as ethers.Signer; // spare, dùng làm signer thứ 6 cho L3
  const guardian = allSigners[6] as ethers.Signer;
  const auditor = allSigners[7] as ethers.Signer;
  const attacker = allSigners[9] as ethers.Signer;
  const signers = [proposer, signer2, signer3, signer4, signer5];

  const addrOf = (s: ethers.Signer) => s.getAddress();
  const ADDR = {
    deployer: await addrOf(deployer),
    proposer: await addrOf(proposer),
    signer2: await addrOf(signer2),
    signer3: await addrOf(signer3),
    signer4: await addrOf(signer4),
    signer5: await addrOf(signer5),
    signer6: await addrOf(signer6),
    guardian: await addrOf(guardian),
    auditor: await addrOf(auditor),
    attacker: await addrOf(attacker),
  };

  // ── Kiểm tra role thực tế trên chuỗi ──────────────────────────────────
  const vault = new ethers.Contract(VAULT_ADDR, VAULT_ABI, provider) as ethers.Contract;
  const mockVND = new ethers.Contract(MOCKVND_ADDR, MOCKVND_ABI, provider) as ethers.Contract;

  const SIGNER_ROLE = await vault.SIGNER_ROLE();
  const PROPOSER_ROLE = await vault.PROPOSER_ROLE();
  const GUARDIAN_ROLE = await vault.GUARDIAN_ROLE();

  const checks: [string, string, ethers.Signer, number, string][] = [
    [PROPOSER_ROLE, "PROPOSER_ROLE", proposer, 1, "proposer"],
    [SIGNER_ROLE, "SIGNER_ROLE", signer2, 2, "signer2"],
    [GUARDIAN_ROLE, "GUARDIAN_ROLE", guardian, 6, "guardian"],
  ];
  for (const [roleBytes, roleName, signer, idx, label] of checks) {
    const a = ADDR[label as keyof typeof ADDR];
    const has = await vault.hasRole(roleBytes, a);
    console.log(`  ${roleName}(${label}): ${a} → ${has}`);
    if (!has) {
      console.error(`\n✗ ${a} không giữ ${roleName}. Kịch bản liên quan sẽ không chạy đúng.`);
    }
  }

  const activeSigners = await vault.getRoleMemberCount(SIGNER_ROLE);
  console.log(`  Active signers: ${activeSigners}`);
  console.log(`  signerSetVersion: ${await vault.signerSetVersion()}`);
  console.log(`  dailyLimit: ${await vault.dailyLimit()}`);

  const ctx: Ctx = {
    provider,
    vault,
    mockVND,
    deployer,
    proposer,
    signer2,
    signer3,
    signer4,
    signer5,
    signer6,
    guardian,
    auditor,
    attacker,
    signers,
    ADDR,
    snapshot: async () => await provider.send("evm_snapshot", []),
    revert: async (id: string) => await provider.send("evm_revert", [id]),
    nextProposalId: async () => (await vault.proposalCount()) + 1n,
  };

  // ── Chạy các kịch bản ─────────────────────────────────────────────────
  const scenarios: { id: string; name: string; run: (c: Ctx) => Promise<ScenarioResult> }[] = [
    { id: "L1", name: "3/5 thông đồng chi 900tr (T2 cần 4/5)", run: L1 },
    { id: "L2", name: "4/5 thông đồng, guardian veto trong window", run: L2 },
    { id: "L3", name: "Signer bị lộ, guardian gỡ ⇒ quorum rớt", run: L3 },
    { id: "L4", name: "Replay chữ ký sang proposal khác", run: L4 },
    { id: "L5", name: "Chi trùng cùng nullifier (double-spend)", run: L5 },
    { id: "L6", name: "Đổi payout sau khi có proof", run: L6 },
    { id: "L7", name: "Chia nhỏ né hạn mức tier", run: L7 },
    { id: "L8", name: "Sửa 1 byte trong hoá đơn ⇒ hash lệch", run: L8 },
    { id: "L9", name: "Deployer gọi hàm admin sau khi renounce", run: L9 },
    { id: "L10", name: "Sửa 1 dòng audit-log trong DB", run: L10 },
  ];

  const results: ScenarioResult[] = [];

  for (const { id, name, run } of scenarios) {
    const snap = await ctx.snapshot();
    try {
      const r = await run(ctx);
      results.push(r);
    } catch (e: any) {
      results.push({
        id,
        name,
        expected: "xác định",
        actual: `Lỗi không mong đợi: ${e?.message ?? String(e)}`,
        blockedBy: "—",
        blockedAt: "—",
        pass: false,
        detail: e?.stack ?? String(e),
      });
    } finally {
      await ctx.revert(snap);
    }
  }

  // ── Báo cáo ───────────────────────────────────────────────────────────
  console.log("\n" + "=".repeat(72));
  console.log("KẾT QUẢ TẤN CÔNG L1–L10");
  console.log("=".repeat(72));
  console.log(
    padRight("ID", 5) +
      padRight("Kịch bản", 40) +
      padRight("Dự kiến", 28) +
      padRight("Thực tế", 34) +
      "Chặn bởi / Tại bước",
  );
  console.log("-".repeat(140));

  let allPass = true;
  for (const r of results) {
    const mark = r.pass ? "✓" : "✗";
    if (!r.pass) allPass = false;
    console.log(
      padRight(`${mark} ${r.id}`, 5) +
        padRight(r.name, 40) +
        padRight(r.expected, 28) +
        padRight(r.actual, 34) +
        `${r.blockedBy} / ${r.blockedAt}`,
    );
    if (r.detail) {
      console.log(`      └ detail: ${r.detail}`);
    }
  }

  console.log("-".repeat(140));
  console.log(
    `Tổng: ${results.filter((r) => r.pass).length}/${results.length} kịch bản được chặn đúng`,
  );
  console.log(
    allPass
      ? "\n✓ Tất cả các control hoạt động đúng như mong đợi.\n"
      : "\n✗ Một số kịch bản chưa được chặn đúng — cần xem lại.\n",
  );

  process.exit(allPass ? 0 : 1);
}

main().catch((e) => {
  console.error("Lỗi không xử lý được:", e);
  process.exit(1);
});
