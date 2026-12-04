# 02 — Đặc tả Smart Contracts

Solidity ^0.8.24 · Hardhat · OpenZeppelin Contracts 5.x (https://docs.openzeppelin.com/contracts/5.x) · **không upgradeable**.

## 1. Danh sách contract

| Contract                                           | Vai trò                                                                                           |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `MockVND.sol`                                      | ERC20 decimals=0; `faucet()` có cooldown/giới hạn (chỉ local/testnet)                             |
| `ReliefVault.sol`                                  | Lõi: campaign, donate, proposal, quorum phân tầng, timelock, veto/flag, execute, hạn mức, receipt |
| `BeneficiaryRegistry.sol`                          | Lưu `rootVersion → merkleRoot`, trạng thái revoked; chỉ Vault được ghi                            |
| `zk/EligibilityVerifier.sol`                       | **Sinh tự động** từ snarkjs (`Groth16Verifier`) — không sửa tay                                   |
| `libs/ProposalLib.sol`, `libs/TierLib.sol`         | Hash payload, chọn tầng quorum/delay theo amount                                                  |
| `AuditAnchor.sol` (tuỳ chọn, có thể gộp vào Vault) | Neo Merkle root audit-log/báo cáo (`anchor(bytes32 root, string kind)` — chỉ GUARDIAN/PROPOSER)   |

Kế thừa trong Vault: `AccessControlEnumerable`, `EIP712`, `Pausable`, `ReentrancyGuard`. Dùng `SafeERC20`, `SignatureChecker` (hỗ trợ EIP-1271), `Math`.

## 2. Vai trò (roles)

| Role                 | Quyền                                                                                         | Ghi chú                                                                     |
| -------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `DEFAULT_ADMIN_ROLE` | Sau setup **gán cho chính Vault** (tự quản trị qua proposal); deployer `renounce`             | Không ai giữ admin EOA                                                      |
| `SIGNER_ROLE`        | `approve`, `approveBySig`, `revokeApproval`, `execute`(ai cũng execute được nếu đủ điều kiện) | N ≤ 15; mỗi signer gắn `orgId` (1 tổ chức ≤ `maxSignersPerOrg`, mặc định 1) |
| `PROPOSER_ROLE`      | `createProposal`, `cancel` (proposal của mình)                                                | `proposerCannotApprove = true` (mặc định)                                   |
| `GUARDIAN_ROLE`      | `pause`, `veto` trong challenge window, `emergencyRemoveSigner` (theo mục 6)                  | **Không** có quyền chi/đổi cấu hình; ≥2 guardian độc lập                    |
| `AUDITOR_ROLE`       | `flag(id, reasonHash)`                                                                        | Giải mã off-chain; on-chain chỉ flag                                        |

## 3. Loại proposal & cấu hình quorum

```solidity
enum ProposalType { DISBURSE, SET_REGISTRY_ROOT, ADD_SIGNER, REMOVE_SIGNER, SET_THRESHOLD_TABLE, SET_LIMITS, SET_GUARDIAN, UNPAUSE, SWEEP }
```

**Bảng tầng DISBURSE (mặc định profile `prod`; `demo` rút ngắn delay):**

| Tầng                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | amount (VND)    | Quorum | Delay (queue→execute) | Challenge window |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- | ------ | --------------------- | ---------------- |
| T1                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | ≤ 200.000.000   | 3/5    | 1h (demo 60s)         | = delay          |
| T2                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | ≤ 1.000.000.000 | 4/5    | 12h (demo 120s)       | = delay          |
| T3                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | > 1.000.000.000 | 5/5    | 48h (demo 180s)       | = delay          |
| **Khác:** `SET_REGISTRY_ROOT`, `ADD/REMOVE_SIGNER`, `SET_THRESHOLD_TABLE`, `SET_LIMITS`, `SET_GUARDIAN`, `SWEEP`: **4/5 + 48h** (demo 120s). `UNPAUSE`: 3/5 + guardian đồng thuận. Tất cả tham số nằm trong `TierConfig[]`/`TypeConfig` storage, **chỉ đổi qua `SET_THRESHOLD_TABLE`**; ràng buộc cứng: `threshold ≥ 2`, `threshold ≤ activeSigners`, `delay ≥ MIN_DELAY` (hằng, 60s), không được hạ mức bảo vệ của loại SET_* xuống dưới 4/5 nếu N=5 (`MIN_CONFIG_THRESHOLD_BPS = 6600`). |

## 4. State machine

```mermaid
stateDiagram-v2
  [*] --> Pending: createProposal
  Pending --> Pending: approve / revokeApproval
  Pending --> Queued: queue() khi validApprovals ≥ threshold(tier)
  Pending --> Cancelled: cancel (proposer) / expiry
  Queued --> Flagged: flag (auditor) → eta += flagExtension (1 lần)
  Flagged --> Queued: hết extension
  Queued --> Vetoed: veto (guardian, trong window)
  Flagged --> Vetoed: veto
  Queued --> Cancelled: cancel (≥ threshold approvals huỷ)
  Queued --> Executed: execute() sau eta, trước expiry
  Queued --> Expired: now > eta + GRACE_PERIOD (7d)
  Executed --> [*]
```

Thời hạn: `PENDING_TTL = 7d` (không đủ quorum → hết hạn). Khi `Vetoed/Cancelled/Expired` ⇒ **giải phóng nullifier**.

## 5. Dữ liệu & API (spec để implement)

```solidity
struct Proposal {
  uint64 id; ProposalType pType; address proposer;
  uint64 createdAt; uint64 eta; uint64 expiresAt; uint8 tier; uint8 status; bool flagged;
  bytes32 payloadHash;      // keccak256(abi.encode(pType, payload)) — là thứ signer ký
  bytes32 evidenceRoot;     // Merkle root chứng từ (keccak, sorted pairs)
  string  metadataURI;      // ipfs:// hoặc https:// — KHÔNG chứa PII
  uint32  signerSetVersion; // phiên bản tập signer lúc tạo
}
struct DisbursePayload {
  uint32 campaignId; address token; uint256 amount; address payout;
  uint8  categoryId; uint32 roundId;
  uint32 registryVersion; bytes32 nullifierHash;
  uint256[2] pA; uint256[2][2] pB; uint256[2] pC;   // Groth16
}
```

Hàm công khai:

```
createProposal(ProposalType t, bytes payload, bytes32 evidenceRoot, string metadataURI) → id   [PROPOSER]
approve(uint64 id)                                                                           [SIGNER]
approveBySig(uint64 id, address signer, uint64 deadline, bytes sig)                          [ai cũng relay được]
revokeApproval(uint64 id)                                                                    [SIGNER]
queue(uint64 id)                       // kiểm validApprovals ≥ threshold, set eta
execute(uint64 id)                     // sau eta; ai cũng gọi được; nonReentrant
cancel(uint64 id) / veto(uint64 id) / flag(uint64 id, bytes32 reasonHash)
donate(uint32 campaignId, uint256 amount, bytes32 donorCommitment)   // commitment = 0x0 nếu công khai
createCampaign(...) [qua proposal loại tương ứng hoặc PROPOSER + quorum — chốt ở ADR]
pause() [GUARDIAN] / unpause qua proposal
emergencyRemoveSigner(address) [GUARDIAN ≥ g-of-G, rate-limit 1 lần/24h, không hạ dưới threshold]
view: getProposal, approvalsOf, validApprovals, nullifierUsed, spentBy(campaign,category), campaignBalance
```

**EIP-712 `Approve`:**

```
Approve(uint64 id, bytes32 payloadHash, bytes32 evidenceRoot, uint32 signerSetVersion, uint64 deadline)
domain: { name:"ReliefVault", version:"1", chainId, verifyingContract }
```

Ràng buộc chữ ký vào _nội dung đầy đủ_ ⇒ chống blind-signing/replay chéo proposal, chéo chain, chéo contract. `approveBySig` dùng `SignatureChecker.isValidSignatureNow` (EOA + 1271). Không cần nonce vì `(id, signer)` chỉ được tính 1 lần.

**Đếm approvals hợp lệ (`validApprovals`)**: lặp qua danh sách approver của proposal (≤15), chỉ tính signer _hiện còn_ giữ `SIGNER_ROLE` ⇒ signer bị gỡ làm mất giá trị phiếu. Đồng thời kiểm tra org-uniqueness nếu bật.

**Tạo proposal DISBURSE (kiểm tra theo thứ tự):**

1. `!paused`, `campaign.active`, `token == campaign.token`
2. `registry.isValid(registryVersion)` (không bị revoked) & lấy `root`
3. `!nullifierUsed[nullifierHash]` → đặt `nullifierReserved[nullifierHash] = id`
4. Verify Groth16 với `pubSignals = [root, nullifierHash, campaignId, roundId, amount, uint160(payout), uint256(evidenceRoot) % P]` (xem `03`; reduce mod field P)
5. Hạn mức: `campaignSpent + reserved + amount ≤ campaignBudget`, `categorySpent + amount ≤ categoryCap`, rolling `dailyLimit`
6. `amount > 0`, `payout != 0 && payout != address(this)`, `payout` không nằm trong `blocklist` (tuỳ chọn)
7. Tính tier theo `amount`, lưu proposal (ghi `reserved`)

**Execute (CEI):** kiểm `status==Queued`, `now ≥ eta`, `now ≤ eta + GRACE`, `!flagged || extensionElapsed`, `validApprovals ≥ threshold(tier)` _tính lại tại thời điểm execute_, `!paused`, registry version vẫn hợp lệ → cập nhật state (`Executed`, `spent`, nullifier=used) → `safeTransfer` → tính & lưu `receiptHash`, emit `Executed`.

**Receipt hash:**

```
receiptHash = keccak256(abi.encode(block.chainid, address(this), id, campaignId, token, amount, payout,
                                   evidenceRoot, nullifierHash, executedAt, validApprovalsBitmap))
```

## 6. Key-compromise / recovery (on-chain)

- **Rotation**: `ADD_SIGNER/REMOVE_SIGNER` qua proposal 4/5 + 48h; tăng `signerSetVersion` ⇒ approvals cũ của signer bị gỡ mất hiệu lực.
- **Emergency remove** (nghi ngờ lộ khoá): `emergencyRemoveSigner` bởi ≥ g-of-G guardian; chỉ _gỡ_, không _thêm_; không được làm `activeSigners < threshold_max`; giới hạn 1 lần/24h/giám hộ ⇒ giảm rủi ro guardian lạm quyền (DoS/takeover).
- **Pause**: guardian pause ngay; chỉ **unpause bằng proposal** (3/5 + chờ) ⇒ kẻ tấn công không mở lại được chỉ với guardian.
- **Quorum-loss recovery** (mất ≥ N−M+1 khoá): `RecoveryModule` (v2) — guardian-set + 14 ngày delay + public notice mới được thay signer set; ghi rõ trong ADR vì tăng bề mặt tấn công.

## 7. Events (dashboard dựng hoàn toàn từ đây)

```
CampaignCreated(campaignId, token, budget, metadataHash)
Donated(campaignId, donor, amount, donorCommitment, receiptNonce)
ProposalCreated(id, pType, proposer, payloadHash, evidenceRoot, metadataURI, tier)
DisburseDetails(id, campaignId, token, amount, payout, categoryId, roundId, registryVersion, nullifierHash)
Approved(id, signer, via /*0=onchain,1=sig*/, signerSetVersion)
ApprovalRevoked(id, signer)
Queued(id, eta, tier, threshold)  Flagged(id, auditor, reasonHash, newEta)  Vetoed(id, guardian)
Cancelled(id, by)  Expired(id)
Executed(id, receiptHash, amount, payout, executedAt)
RegistryRootSet(version, root, effectiveAt)  RegistryRootRevoked(version)
SignerAdded/Removed(signer, orgId, signerSetVersion)  EmergencySignerRemoved(signer, guardian)
Paused(by)  Unpaused(id)  AnchorPosted(kind, root, by)
```

**Custom errors** (ví dụ): `NotSigner, NotProposer, ProposerCannotApprove, AlreadyApproved, BadSignature, SigExpired, WrongStatus, QuorumNotMet, TooEarly, Expired, NullifierUsed, InvalidProof, InvalidRoot, OverBudget, OverCategoryCap, OverDailyLimit, TierConfigInvalid, ThresholdTooLow, SignerLimit, OrgLimit, Paused_`.

## 8. Invariants (phải có property/fuzz test)

| ID  | Invariant                                                                                     |
| --- | --------------------------------------------------------------------------------------------- |
| I1  | `Σ executed + Σ reserved ≤ Σ donated` (không chi quá số dư)                                   |
| I2  | Mỗi `nullifierHash` được `Executed` tối đa 1 lần                                              |
| I3  | `Executed ⇒ validApprovals(t_exec) ≥ threshold(tier)` và `now ≥ eta`                          |
| I4  | Không proposal nào `Executed` nếu từng `Vetoed/Cancelled/Expired` (trạng thái cuối bất biến)  |
| I5  | `activeSigners ≥ maxThreshold` luôn đúng sau mọi thao tác                                     |
| I6  | Chữ ký approve cho proposal A không dùng được cho B/chain khác/contract khác                  |
| I7  | Guardian/Auditor/Relayer không thể làm giảm số dư vault                                       |
| I8  | Mỗi `(id, signer)` đếm tối đa 1 phiếu                                                         |
| I9  | Tổng chi theo (campaign, category) ≤ cap; daily rolling ≤ dailyLimit                          |
| I10 | Tổng token trong vault ≥ `campaignBalance` kế toán nội bộ (không bị "rút lén" qua đường khác) |

## 9. Gas & giới hạn

N signer ≤ 15 (vòng lặp bị chặn). `createProposal(DISBURSE)` ≈ verify Groth16 (~230k) + storage. Dùng `uint64` packing. Không lưu mảng không giới hạn; approvals lưu `mapping(id => mapping(address => bool))` + `address[]` nhỏ.

## 10. Kịch bản deploy (Hardhat)

`scripts/deploy.ts --profile demo|prod`: deploy MockVND → Verifier → Registry → Vault(signers, orgIds, guardians, tiers, delays) → `registry.setVault` → deployer `renounceRole` mọi quyền → in địa chỉ vào `deployments/<chain>.json` + sinh ABI vào `packages/shared`.
