# Phase 0 — Scaffold

**Đọc:** CLAUDE.md, docs/01 (mục 5), docs/07 (CI).
**Nhiệm vụ**

1. Khởi tạo workspaces: `contracts` (Hardhat+TS, OZ 5.x, hardhat-gas-reporter, solidity-coverage), `circuits` (circom_tester, snarkjs, circomlib), `backend` (Fastify+TS+Prisma+vitest+pino+zod), `web` (Next.js 14 + Tailwind + shadcn + next-intl + wagmi/viem), `packages/shared` (zod, constants, hash utils).
2. TS `strict`, eslint + prettier chung, husky + lint-staged, `.editorconfig`, script `npm run lint|typecheck|test` chạy ở root.
3. Zod-validated env loader dùng chung cho backend (fail-fast), kèm test.
4. GitHub Actions khung theo docs/07 mục 4 (job nào chưa có code thì skip có điều kiện).
5. `docs/adr/0001-stack.md` ghi lại stack đã chốt + lý do (tóm từ docs/01).
   **Acceptance**

- `npm ci --ignore-scripts && npm run lint && npm run typecheck && npm test` xanh (test rỗng/hello được chấp nhận).
- `npm run infra:up` khởi động Postgres + MinIO.
- Không có secret trong repo; `.env.example` đủ biến.
  **Gợi ý:** Plan mode trước; pin version dependency; không thêm lib ngoài danh sách nếu không ghi ADR.
