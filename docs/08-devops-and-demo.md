# 08 — DevOps, Triển khai & Kịch bản Demo

## 1. Môi trường

| Env        | Chain                        | Delay                | Dữ liệu  | Ghi chú                                        |
| ---------- | ---------------------------- | -------------------- | -------- | ---------------------------------------------- |
| `local`    | Hardhat node (chainId 31337) | demo (60/120/180s)   | seed giả | Docker: Postgres + MinIO                       |
| `testnet`  | Sepolia                      | demo hoặc prod-short | seed giả | RPC key trong env; faucet ETH cho relayer      |
| `prod-sim` | Sepolia                      | prod (1h/12h/48h)    | seed giả | Chỉ để trình diễn quy trình; **không mainnet** |

## 2. Biến môi trường

Xem `.env.example`. Quy tắc: không commit `.env`; sinh `KEK_BASE64` bằng `openssl rand -base64 32`; mọi env được validate bằng zod khi khởi động (fail-fast).

## 3. Khởi chạy local (mục tiêu sau Phase 7)

```bash
npm ci --ignore-scripts && npm rebuild   # chỉ rebuild gói tin cậy cần thiết
cp .env.example .env
npm run infra:up
npm run circuits:build                    # tải ptau (checksum) + setup demo + export verifier
npm run chain &                           # hardhat node
npm run deploy:local                      # --profile demo, ghi deployments/local.json
npx -w backend prisma migrate deploy
npm run demo:seed
npm run backend:dev & npm run web:dev     # http://localhost:3000
```

## 4. Quy trình triển khai Sepolia

1. `DEPLOY_PROFILE=demo|prod` → `npm -w contracts run deploy:sepolia`.
2. Script **post-deploy assertions**: deployer không còn role; admin = Vault; N, threshold, tier, delay đúng cấu hình; Verifier trỏ đúng; ghi `deployments/sepolia.json`.
3. Verify source trên Etherscan; sinh ABI → `packages/shared`.
4. Công bố: hash bundle web, hash `zkey`/`vkey`, `CEREMONY.md`, địa chỉ contract & danh sách signer (tổ chức) tại `/transparency`.

## 5. Quản lý khoá (demo)

Signer dùng ví trình duyệt/hardware tách biệt; **không** dùng chung máy. Relayer key trong env chỉ có ETH testnet. Tài liệu `docs/adr/0003-key-management.md` mô tả quy trình onboarding signer (tạo khoá offline, kiểm tra sao lưu, checklist) và tabletop IR.

## 6. Kịch bản demo (thứ tự trình bày ~15 phút)

**S1 — Happy path (3/5, 100.000.000 ₫ mô phỏng)**

1. Dashboard: số dư quỹ, Sankey. Donor ẩn danh donate 50tr (commitment) + donor công khai 80tr.
2. Operator tạo proposal DISBURSE 100tr/Lương thực: upload 3 chứng từ → `evidenceRoot`; chọn người nhận (mask) → tạo proof (hiển thị tiến trình).
3. Signer #1,#2,#3 mở `/admin/signing`: màn hình EIP-712 đầy đủ → ký (off-chain) → relayer `approveBySig`. Proposer thử tự duyệt → bị chặn.
4. Đủ 3/5 → `queue` (ETA +60s) → đếm ngược trên trang proposal.
5. `execute` → `Executed` + `receiptHash`. Dashboard: proposal, 3 approvals (tổ chức), hash chứng từ, nullifier; **tìm "CCCD"/tên: không thấy** (test canary hiển thị).
6. `/verify`: kéo-thả hoá đơn gốc → khớp; sửa 1 byte → lệch. Verify proof trong browser. Recompute receipt.
   **S2 — Collusion bị chặn:** 3 signer duyệt 900tr (T2 cần 4/5) → `QuorumNotMet`; 4 signer duyệt → queued → Auditor flag → Guardian veto → tiền nguyên vẹn.
   **S3 — Key compromise:** khoá signer #4 "bị lộ" → kẻ tấn công ký proposal rác → alert R4 → guardian `emergencyRemove` → phiếu vô hiệu → proposal không thể execute.
   **S4 — Double-pay & đổi payout:** tái dùng nullifier → `NullifierUsed`; đổi payout sau proof → `InvalidProof`.
   **S5 — Registry "người ma":** proposal đổi root bị auditor kiểm mẫu bằng selective disclosure → phát hiện → veto/revoke.
   **S6 — Audit-log tamper:** sửa DB 1 dòng → `/audit-log/verify` báo gãy chuỗi + so với anchor on-chain.
   Mỗi S2–S6 chạy bằng `/lab` hoặc `npm run attack-lab -- --scenario L2`.

## 7. Giám sát

`/healthz` (indexer lag, DB, RPC), metrics Prometheus (`proposals_by_status`, `proof_duration_ms`, `alerts_total`), log pino JSON (redaction). Cảnh báo High gửi Telegram.

## 8. Backup & phục hồi

Postgres dump hằng ngày (mã hoá); MinIO versioning; **chain là nguồn sự thật** ⇒ có thể dựng lại dashboard bằng cách replay event từ block deploy (`npm -w backend run reindex`). Kiểm thử phục hồi 1 lần/phase.
