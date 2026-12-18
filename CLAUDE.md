# CLAUDE.md — Relief Fund Transparency (RFT)

Hệ thống minh bạch quyên góp cứu trợ thiên tai: **ví quỹ multi-sig + proposal chi + quorum + timelock + public dashboard + receipt hash + ZKP (Circom/snarkjs) cho selective disclosure**. Đây là dự án **mô phỏng/học thuật** (tiền = `MockVND`, testnet/local). Không dùng khoá/dữ liệu thật.

## Đọc trước khi code (theo thứ tự)

1. `docs/00-product-and-features.md` — phạm vi, tính năng, ưu tiên
2. `docs/01-architecture.md` — kiến trúc & luồng
3. Tài liệu của lớp bạn đang làm: `02` contracts · `03` privacy/ZKP · `05` backend · `06` frontend
4. `docs/04-threat-model.md` — **bắt buộc đọc mọi lần đụng vào contracts/auth/crypto/PII**
5. `docs/11-design-system.md` (khi làm UI) · `prompts/phase-N-*.md` — nhiệm vụ + acceptance criteria của phase hiện tại. Trạng thái ở `docs/09-roadmap.md`.

## Giao diện & ngôn ngữ (BẮT BUỘC)

- **Toàn bộ UI tiếng Việt** (`<html lang="vi">`), dùng `next-intl`, không hard-code chuỗi; viết `messages/vi.json` trước.
- Mọi việc UI: dùng skill **`frontend-design`** (plugin) + **`vi-ui-design`** (`.claude/skills/`), đọc `docs/11-design-system.md` (token, font có subset `vietnamese`, thuật ngữ, danh sách CẤM kiểu "AI mặc định").
- Trước khi báo xong 1 trang: `npm -w web run i18n:check`, chụp ảnh 375/768/1280, `/ui-review <route>`.
- Playbook lệnh chi tiết: `docs/10-claude-code-playbook.md`.

## Tech stack (đã chốt, đừng tự đổi)

- Contracts: Solidity ^0.8.24, **Hardhat + TypeScript**, OpenZeppelin Contracts **5.x**, ethers v6 (test), không upgradeable proxy
- ZK: **Circom 2.1.x + snarkjs (Groth16, BN254)**, circomlib (Poseidon), verifier Solidity sinh tự động
- Backend: Node 20, **Fastify + TypeScript + Prisma + PostgreSQL**, viem (indexer), zod, SIWE (EIP-4361), pino
- Storage: MinIO (S3) dev / IPFS tuỳ chọn; mã hoá phong bì AES-256-GCM
- Frontend: **Next.js 14 (App Router) + TS + Tailwind + shadcn/ui + wagmi/viem + TanStack Query + Recharts**, i18n vi/en (next-intl)
- Test: Hardhat/chai, fast-check (property), circom_tester, Vitest, Playwright; Slither cho static analysis
- Monorepo npm workspaces: `contracts/ circuits/ backend/ web/ packages/shared/`

## Lệnh thường dùng

```
npm run infra:up | chain | deploy:local | demo:seed
npm run contracts:test | contracts:coverage | slither
npm run circuits:build | circuits:test
npm run backend:dev | backend:test
npm run web:dev | web:test | e2e
npm run lint && npm run typecheck && npm test      # phải xanh trước khi commit
```

## Quy tắc BẮT BUỘC (non-negotiable)

**Bảo mật & riêng tư**

- KHÔNG BAO GIỜ log/commit/trả về qua API công khai: CCCD, họ tên, SĐT, địa chỉ, salt, `idSecret`, witness ZK, private key, KEK. PII chỉ nằm trong bảng mã hoá (`*_enc`) + trả qua endpoint admin có role + audit-log.
- Không băm CCCD "trần" (không gian 10^12 → brute-force được). Luôn dùng salt ngẫu nhiên ≥128 bit lưu trong vault mã hoá.
- Không sửa tay `contracts/contracts/zk/*Verifier.sol` (sinh từ snarkjs). Sửa circuit → chạy lại `circuits:build`.
- Contract: CEI + `ReentrancyGuard` cho mọi hàm chuyển tiền, `SafeERC20`, custom errors, không `tx.origin`, không `delegatecall` tới địa chỉ do user cung cấp, không selfdestruct, không upgradeable.
- Mọi hàm đổi trạng thái phải emit event; dashboard dựng hoàn toàn từ event (indexer idempotent, chịu reorg).
- Relayer key chỉ trả gas, **không** được mang role nào trên vault.
- Mọi chữ ký người dùng dùng **EIP-712 typed data** hiển thị đầy đủ nội dung (chống blind-signing). Không bao giờ `personal_sign` cho phê duyệt chi.
  **Kỹ thuật**
- TypeScript `strict: true`; không `any` không có comment lý do; validate input bằng zod ở mọi biên (API, env).
- Số tiền: `bigint`/string ở mọi lớp, không `number`. Token `MockVND` decimals = 0.
- Mỗi tính năng đi kèm test; contract coverage ≥ 90% line / 85% branch; mỗi threat ID trong `04-threat-model.md` có ≥1 test (xem bảng ánh xạ ở `docs/07-testing-and-assurance.md`).
- Không thêm dependency nặng/không rõ nguồn gốc mà không ghi lý do vào `docs/adr/`. (Chống supply-chain.)
- Với tính năng chưa quen hoặc phức tạp: nghiên cứu trước các dự án open-source có sẵn trên GitHub — so sánh cách tiếp cận, kiến trúc, license, trade-off — rồi chọn giải pháp phù hợp cho dự án, không tự "reinvent the wheel".
- Commit nhỏ, Conventional Commits (`feat(contracts): ...`). Không `git push`.

## Cách làm việc với Claude Code (workflow)

1. Dùng **Plan mode** cho mỗi phase: đọc spec → lập kế hoạch → xin xác nhận → code.
2. Dùng `/phase N` để nạp nhiệm vụ; làm TDD: viết test theo acceptance → implement → refactor.
3. Sau mỗi phase: `/spec-check` (đối chiếu code ↔ docs), `/security-review` (subagent), cập nhật `docs/09-roadmap.md` (tick checklist) và ghi ADR nếu lệch spec.
4. Nếu spec mâu thuẫn/thiếu: **dừng và hỏi**, đừng tự đoán ở các phần liên quan tiền/khoá/PII.
5. Giữ context gọn: đọc đúng file docs cần, dùng subagent (`solidity-engineer`, `zk-engineer`, `security-reviewer`) cho tác vụ chuyên sâu.

## Definition of Done (mỗi task)

- [ ] Chạy được từ clean checkout theo README
- [ ] Test mới + test cũ xanh; lint/typecheck sạch
- [ ] Không vi phạm "Quy tắc bắt buộc"
- [ ] Docs/ADR/roadmap cập nhật
- [ ] Với contract/circuit/crypto: đã chạy `/security-review` và xử lý finding mức High+

## Thuật ngữ nhanh

Vault = ví quỹ multi-sig · Proposal = đề xuất chi/đổi cấu hình · Quorum = M/N chữ ký hợp lệ · Queue/ETA = hàng đợi timelock · Evidence root = Merkle root các chứng từ băm · Registry root = Merkle root danh sách người nhận được duyệt · Nullifier = định danh chống chi trùng · Receipt hash = hash biên nhận sau khi execute.
