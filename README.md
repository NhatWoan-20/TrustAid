# Relief Fund Transparency (RFT)

Hệ thống minh bạch quyên góp cứu trợ thiên tai: **ví quỹ multi-sig + proposal chi + quorum phân tầng + timelock + public dashboard + receipt hash + ZKP (Circom/snarkjs) cho selective disclosure**.

> **Dự án mô phỏng/học thuật.** Tiền là `MockVND`, chạy trên local/testnet. Không dùng khoá/dữ liệu thật. Không phải sản phẩm tài chính thực.

## Vấn đề & mục tiêu

Quyên góp cứu trợ thiên tai thường thiếu niềm tin: người ủng hộ không biết tiền đi đâu; quỹ khó chứng minh mình không chi sai; nhưng công khai danh tính người nhận (CCCD, địa chỉ, hoàn cảnh) lại xâm phạm riêng tư và có thể gây hại.

**Mục tiêu:** công khai dòng tiền và chứng từ (dưới dạng hash), bảo vệ danh tính, chống thông đồng nội bộ và lộ khoá.

### Nguyên tắc thiết kế

1. **Minh bạch dòng tiền – riêng tư danh tính**: on-chain chỉ có số tiền, địa chỉ ví, hash/commitment; PII off-chain, mã hoá.
2. **Không tin một cá nhân đơn lẻ**: mọi khoản chi cần quorum M/N từ các tổ chức khác nhau (separation of duties).
3. **Chậm có chủ đích**: timelock + cửa sổ phản đối để phát hiện và chặn sớm.
4. **Mọi người đều tự kiểm chứng được**: verifier hash/proof/receipt chạy ngay trong trình duyệt.

### Vai trò (Persona)

| Vai trò                  | Nhiệm vụ chính                                                  |
| ------------------------ | --------------------------------------------------------------- |
| Nhà tài trợ (Donor)      | Đóng góp MockVND, nhận biên nhận; xem tiền đi đâu               |
| Người dân/quan sát       | Chỉ đọc dashboard, kiểm chứng độc lập, không cần ví             |
| Operator/Proposer        | Lập proposal chi, upload chứng từ, quản lý danh sách người nhận |
| Signer (5 tổ chức)       | Duyệt/từ chối proposal qua chữ ký EIP-712 (chống blind-signing) |
| Guardian                 | Pause / veto trong cửa sổ phản đối (không động được tiền)       |
| Auditor                  | Flag, yêu cầu selective disclosure (giải mã có kiểm soát)       |
| Người nhận (Beneficiary) | Kiểm tra mình trong registry & đã được chi; bảo vệ riêng tư     |

## Danh mục tính năng (MVP)

- Ví quỹ multi-sig (M/N), role-based (OpenZeppelin AccessControl)
- Proposal chi: tạo → phê duyệt → queue (timelock) → execute
- Phê duyệt quorum (on-chain `approve` + off-chain EIP-712 `approveBySig`)
- Donate MockVND + sự kiện công khai; faucet cho demo
- Public dashboard: số dư, dòng tiền, proposal, approvals, hash chứng từ
- Receipt hash: băm hoá đơn/chứng từ, neo `evidenceRoot`, `receiptHash` sau execute
- PII off-chain mã hoá, chỉ commitment on-chain (không bao giờ lộ CCCD qua API công khai)
- ZKP: chứng minh khoản chi thuộc danh sách người nhận được duyệt (Merkle membership + nullifier)
- Admin console tiếng Việt: SIWE login, wizard tạo proposal, màn hình ký EIP-712, guardian veto/pause, auditor flag/reveal, beneficiaries admin UI
- Threat model + attack demos

## Kiến trúc & công nghệ

| Lớp       | Công nghệ                                                                                                          |
| --------- | ------------------------------------------------------------------------------------------------------------------ |
| Contracts | Solidity ^0.8.24, Hardhat + TypeScript, OpenZeppelin 5.x, ethers v6                                                |
| ZK        | Circom 2.1.x + snarkjs (Groth16, BN254), circomlib Poseidon                                                        |
| Backend   | Node 20, Fastify + TypeScript + Prisma + PostgreSQL, viem, zod, SIWE (EIP-4361), pino                              |
| Frontend  | Next.js 14 App Router + TS + Tailwind + shadcn/ui + wagmi/viem + TanStack Query + Recharts, i18n vi/en (next-intl) |
| Storage   | MinIO (S3 dev) / IPFS tuỳ chọn; mã hoá phong bì AES-256-GCM                                                        |
| Test      | Hardhat/chai, fast-check, circom_tester, Vitest, Playwright; Slither                                               |

Monorepo npm workspaces: `contracts/`, `circuits/`, `backend/`, `web/`, `packages/shared/`.

## Cấu trúc khoá

```
.
├── README.md
├── CLAUDE.md                 # Hướng dẫn làm việc với Claude Code
├── docs/                     # Tài liệu kỹ thuật (00–11), roadmap, ADR
├── prompts/                  # Nhiệm vụ & acceptance criteria theo phase
├── scripts/                  # Script verify proposal, seed demo
├── docker-compose.yml        # Postgres + MinIO (dev)
├── .env.example              # Biến môi trường mẫu (không commit .env thật)
├── contracts/                # Smart contracts + Hardhat tests
├── circuits/                 # Circom circuits + trusted setup
├── backend/                  # Fastify API (auth, RBAC, proposals, registry, evidence, signatures, relay, auditor, audit-log)
├── web/                      # Next.js frontend (tiếng Việt, next-intl)
└── packages/shared/          # Thư viện dùng chung: hash, zod schemas, ZK helpers, constants
```

## Yêu cầu môi trường

- Node ≥ 20
- Docker & Docker Compose (Postgres + MinIO local)
- Circom ≥ 2.1.6 (nếu build circuits) — xem https://docs.circom.io/getting-started/installation/
- Python3 + slither-analyzer (tuỳ chọn, static analysis contracts)
- Chrome/Chromium (Playwright E2E)

## Cài đặt & chạy từ clean checkout

```bash
# 1. Clone repo & cài dependencies (npm workspaces)
cd relief-fund-transparency
npm install

# 2. Tạo file .env từ mẫu (chỉ dùng local/dev, không dùng key thật)
cp .env.example .env
# Chỉnh .env nếu cần: DATABASE_URL, SIWE_DOMAIN, v.v.

# 3. Khởi động infra (Postgres + MinIO)
npm run infra:up

# 4. Khởi động Hardhat node (localhost, chainId 31337) — chạy ở terminal khác
npm run chain

# 5. Deploy contracts lên localhost
npm run deploy:local

# 6. Seed dữ liệu demo (3/5 signer, 100tr MockVND, v.v.)
npm run demo:seed

# 7. Chạy backend (port 4000)
npm run backend:dev

# 8. Chạy frontend (port 3000)
npm run web:dev
```

Truy cập:

- Frontend: http://localhost:3000 (tiếng Việt)
- Backend API: http://localhost:4000
- Hardhat node: http://127.0.0.1:8545

### Kịch bản demo chuẩn (P7 / S1)

> 3/5 signer duyệt chi **100.000.000 VND (MockVND)** cho đợt cứu trợ: proposer tạo proposal kèm `evidenceRoot` + ZK proof → 3 signer ký EIP-712 → quorum đạt → queue (timelock) → execute → dashboard hiển thị proposal, 3 approvals, hash hoá đơn, nullifier, `receiptHash`; **không** có CCCD/họ tên.

## Kiểm tra chất lượng (Definition of Done)

```bash
# Lint + typecheck (phải sạch trước khi commit)
npm run lint
npm run typecheck

# Test toàn bộ (contracts + circuits + backend + web)
npm test

# Chạy riêng từng lớp
npm run contracts:test
npm run circuits:test
npm run backend:test
npm run web:test

# i18n (vi/en đồng bộ khoá)
npm -w web run i18n:check

# E2E (cần infra + chain + backend đang chạy)
npm run e2e

# Static analysis contracts (tuỳ chọn)
npm run slither
```

## Quy tắc bảo mật & riêng tư (bắt buộc)

- **Không bao giờ** log/commit/trả về qua API công khai: CCCD, họ tên, SĐT, địa chỉ, salt, `idSecret`, witness ZK, private key, KEK.
- Không băm CCCD "trần" — luôn dùng salt ngẫu nhiên ≥128 bit lưu trong vault mã hoá.
- Không sửa tay `contracts/contracts/zk/*Verifier.sol` (sinh từ snarkjs). Sửa circuit → chạy lại `circuits:build`.
- Contract: CEI + `ReentrancyGuard` cho mọi hàm chuyển tiền, `SafeERC20`, custom errors, không `tx.origin`, không `delegatecall` tới địa chỉ do user cung cấp, không selfdestruct, không upgradeable.
- Relayer key chỉ trả gas, **không** được mang role nào trên vault.
- Mọi chữ ký người dùng dùng **EIP-712 typed data** hiển thị đầy đủ nội dung (chống blind-signing). Không bao giờ `personal_sign` cho phê duyệt chi.

## Làm việc với Claude Code

Xem `CLAUDE.md` (playbook lệnh, quy tắc non-negotiable, Definition of Done). Các phase: `/phase 0` → `/phase 7`, trạng thái ở `docs/09-roadmap.md`.

## Roadmap

| Phase | Mục tiêu                                                                      | Trạng thái |
| ----- | ----------------------------------------------------------------------------- | ---------- |
| P0    | Scaffold monorepo, tooling, CI khung                                          | [x]        |
| P1    | Smart contracts lõi (Vault, Registry, MockVND, tier/timelock/limits, EIP-712) | [x]        |
| P2    | Circuit + trusted setup + verifier + tích hợp contract                        | [x]        |
| P3    | Backend: indexer, API public, evidence, beneficiaries, prover, audit-log      | [x]        |
| P4    | Frontend công khai: dashboard, proposals, verify, donate                      | [x]        |
| P5    | Admin console: soạn proposal, ký EIP-712, guardian/auditor                    | [x]        |
| P6    | Threat model thực nghiệm: Attack Lab, anomaly engine, hardening, IR           | [ ]        |
| P7    | Hoàn thiện docs, demo, báo cáo, e2e, slides                                   | [ ]        |

Chi tiết checklist: `docs/09-roadmap.md`.

## Tài liệu tham khảo

- `docs/00-product-and-features.md` — vấn đề, persona, tính năng, KPI
- `docs/01-architecture.md` — kiến trúc tổng thể & luồng
- `docs/02-smart-contracts.md` — đặc tả contract
- `docs/03-privacy-and-zkp.md` — phân loại dữ liệu, commitment, circuit Circom, selective disclosure
- `docs/04-threat-model.md` — threat model (bắt buộc đọc khi đụng contracts/auth/crypto/PII)
- `docs/05-backend-and-data.md` — API, schema DB, indexer, audit-log
- `docs/06-frontend-and-ux.md` — trang, component, UX chống blind-signing
- `docs/07-testing-and-assurance.md` — chiến lược test, ánh xạ threat→test
- `docs/08-devops-and-demo.md` — môi trường, deploy, kịch bản demo
- `docs/09-roadmap.md` — phase, checklist, backlog
- `docs/11-design-system.md` — design system "Sổ cái công khai", thuật ngữ tiếng Việt

## Lưu ý pháp lý

Dự án này chỉ là mô phỏng học thuật, chưa phải tư vấn pháp lý. Nếu triển khai thật cần xác minh: bảo vệ dữ liệu cá nhân (Nghị định 13/2023/NĐ-CP), quy định vận động/tiếp nhận/phân phối nguồn đóng góp tự nguyện (Nghị định 93/2021/NĐ-CP).

## Contributing

- Commit nhỏ, Conventional Commits (`feat(contracts): ...`).
- Không `git push`.
- Mỗi tính năng đi kèm test; contract coverage ≥ 90% line / 85% branch.
- Với contract/circuit/crypto: chạy `/security-review` và xử lý finding mức High+ trước khi merge.
