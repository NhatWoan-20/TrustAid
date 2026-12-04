# 07 — Kiểm thử & Đảm bảo an toàn

## 1. Kim tự tháp test

| Lớp                    | Công cụ                                          | Nội dung                                                                                     | Mục tiêu             |
| ---------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------- | -------------------- |
| Contract unit          | Hardhat + chai                                   | Mọi hàm, mọi revert, mọi event                                                               | ≥90% line/85% branch |
| Contract property/fuzz | fast-check (stateful model) / Echidna (tuỳ chọn) | Invariants I1–I10 với chuỗi hành động ngẫu nhiên (donate/create/approve/veto/execute/rotate) | ≥1.000 chuỗi/CI      |
| Circuit                | circom_tester + snarkjs                          | 1 case hợp lệ + ≥10 bất hợp lệ; differential test với bản JS Poseidon/Merkle                 | 100% case pass       |
| Integration            | Hardhat node + backend                           | Luồng donate→proof→proposal→approvals→execute→indexer→API                                    | Xanh                 |
| Backend unit           | Vitest                                           | crypto envelope, canonical JSON, merkle, RBAC, zod                                           | ≥85%                 |
| Security tests         | Vitest/Playwright                                | Canary PII, rate-limit, SIWE replay, upload độc, audit-log tamper                            | Xanh                 |
| E2E                    | Playwright                                       | Kịch bản demo chuẩn + 3 attack                                                               | Xanh                 |
| Static                 | Slither, solhint, eslint, `npm audit`            | Không High chưa giải trình                                                                   | CI gate              |
| Gas                    | hardhat-gas-reporter                             | Theo dõi `createProposal/approve/execute`                                                    | Báo cáo              |

## 2. Ánh xạ Threat → Test (mỗi dòng phải có test thực)

| Threat/SR    | Test (tên gợi ý)                                                                   | Hành vi mong đợi                        |
| ------------ | ---------------------------------------------------------------------------------- | --------------------------------------- |
| IC-1 / SR-01 | `collusion_3of5_cannot_exceed_T1`, `tiered_quorum_requires_4of5_for_T2`            | Revert `QuorumNotMet`                   |
| IC-1 / SR-05 | `guardian_veto_blocks_execute`, `auditor_flag_extends_eta`                         | Revert / eta tăng                       |
| IC-2 / SR-03 | `proposer_cannot_approve_own`                                                      | Revert `ProposerCannotApprove`          |
| IC-3 / SR-06 | `structuring_blocked_by_daily_limit`, `category_cap_enforced`                      | Revert `OverDailyLimit/OverCategoryCap` |
| IC-4         | `registry_update_needs_4of5_48h`, `revoked_root_blocks_execute`                    | Revert                                  |
| IC-5 / SR-07 | `set_config_needs_4of5_and_delay`, `cannot_lower_below_min_threshold`              | Revert                                  |
| IC-7 / SR-11 | `auditlog_tamper_detected`, `anchor_matches_chain`                                 | Phát hiện gãy chuỗi                     |
| IC-8 / SR-10 | `no_pii_in_logs_api_chain` (canary)                                                | 0 lần xuất hiện                         |
| IC-9 / SR-18 | `typed_data_review_shows_all_fields` (e2e)                                         | Hiển thị đủ; payloadHash lệch ⇒ chặn    |
| KC-1 / SR-15 | `removed_signer_approval_invalid`                                                  | `validApprovals` giảm, execute revert   |
| KC-2         | `attacker_with_M_keys_still_blocked_by_timelock_and_veto`, `loss_capped_by_limits` | Tiền ≤ trần                             |
| KC-3 / SR-05 | `guardian_cannot_move_funds`, `unpause_only_by_proposal`                           | Revert                                  |
| KC-4 / SR-12 | `relayer_has_no_roles`                                                             | hasRole=false                           |
| KC-5 / SR-08 | `deployer_renounced_all` (post-deploy check)                                       | Đúng                                    |
| SR-02        | `signature_not_replayable_across_proposal_chain_contract`                          | `BadSignature`                          |
| SR-04        | `nullifier_single_use`, `nullifier_released_on_cancel`                             | Đúng                                    |
| SR-09        | `emergency_remove_only_remove_rate_limited_not_below_threshold`                    | Đúng                                    |
| SR-13        | `circuit_rejects_*` (≥10)                                                          | Không sinh được witness/proof           |
| SR-14        | `verifier_rejects_modified_payout_evidence_root_amount`                            | `InvalidProof`                          |
| SR-16        | `indexer_reorg_rollback_replay`                                                    | DB khớp chain sau reorg                 |
| SR-17        | `upload_rejects_bad_mime_oversize_zipbomb`                                         | 4xx, không lưu                          |

## 3. Security checklist (dùng cho `/security-review`) {#security-checklist}

**Contracts:** reentrancy (execute/donate) · CEI · SafeERC20 & token không chuẩn (fee-on-transfer: từ chối token ngoài whitelist) · access control mọi hàm ghi · replay/domain EIP-712 · vòng lặp có chặn · overflow/rounding · đồng hồ `block.timestamp` (độ lệch ~15s chấp nhận) · front-running `createProposal` với cùng nullifier (griefing → release/cancel) · gas griefing `execute` · không `tx.origin`/`delegatecall`/`selfdestruct` · event đầy đủ · hằng số cấu hình bất biến hợp lý.
**Circuits:** under-constrained signals · public input binding · range check 64-bit · bit-check pathIndices · lá rỗng/giá trị 0 · field overflow `evidenceRoot mod P` (tránh hai evidenceRoot khác nhau cùng mod P — xác suất ~0 nhưng ghi nhận; hoặc dùng 2 limb 128-bit) · phiên bản circuit/zkey khớp verifier.
**Backend:** SIWE đúng · RBAC · IDOR · mass-assignment · SQLi (Prisma OK, cẩn thận raw) · SSRF/Path traversal ở upload · log chứa PII · rate-limit · CORS · secrets · phụ thuộc.
**Frontend:** XSS · CSP · phishing-hardening trang ký · không lưu secret trong localStorage (donorSecret chỉ cho tải file) · SRI.
**Quy trình:** `npm audit`, Slither, review độc lập (subagent), tabletop IR.

## 4. CI (GitHub Actions)

Jobs: `lint+typecheck` → `contracts (test+coverage+slither)` → `circuits (build+test, cache ptau)` → `backend (pg service)` → `web (unit)` → `e2e (anvil + backend + web)`. Chặn merge nếu: coverage dưới ngưỡng, Slither High, test threat-map thiếu (script `scripts/check-threat-map.ts` đọc bảng mục 2 và kiểm tên test tồn tại).

## 5. Dữ liệu test

`scripts/seed-demo.ts`: 5 signer (5 tổ chức), 2 guardian, 1 auditor, 1 operator; 200 người nhận giả (CCCD giả có canary `CANARY-…`), 1 campaign "Bão Yagi – Lào Cai", ngân sách 2 tỷ, 4 category (Lương thực, Y tế, Nơi ở, Vận chuyển), 30 donations; script tạo trước 1 proposal Executed + 1 Queued để dashboard không trống.
