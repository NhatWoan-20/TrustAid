# ADR 0001 — Tech Stack

**Date:** 2024-12-04
**Status:** accepted
**Author:** Claude Code

## Context

Phase 0 yêu cầu chọn stack từ CLAUDE.md docs/01 §4-5. Cần pin version để CI ổn định.

## Decision

| Component        | Choice                        | Version                                     | Rationale                                                             |
| ---------------- | ----------------------------- | ------------------------------------------- | --------------------------------------------------------------------- |
| **Contracts**    | Hardhat                       | 3.24.0                                      | Toolbox tích hợp sẵn gas reporter + coverage; solc 0.8.24 theo spec   |
| **OZ Contracts** | OpenZeppelin                  | 5.6.1                                       | Spec yêu cầu 5.x                                                      |
| **Circuits**     | circomlibjs + snarkjs         | 0.1.7 + 0.7.6                               | circomlib 2.x chỉ còn .circom files; circomlibjs cung cấp JS bindings |
| **Backend**      | Fastify                       | 5.12.8                                      | Spec yêu cầu Fastify + TS + Prisma + zod + pino                       |
| **DB**           | Prisma                        | 6.19.3                                      | Spec yêu cầu Prisma + PostgreSQL                                      |
| **Frontend**     | Next.js                       | 14.2.28                                     | Spec yêu cầu Next 14 (App Router); tránh Next 15 vì breaking changes  |
| **UI**           | Tailwind + shadcn pattern     | 3.4.17 + 4.3.5                              | Tailwind 3.x ổn định với shadcn; dùng @tailwindcss/postcss plugin     |
| **Test**         | Vitest                        | 5.x (contracts/backend/circuits), 3.x (web) | Vitest 5 cho backend/circuits, 3 cho web (jsdom env mới nhất)         |
| **Linting**      | ESLint flat config + Prettier | 10.x + 3.x                                  | ESLint 10 là flat config cuối cùng hỗ trợ config cũ                   |
| **CI**           | GitHub Actions                | —                                           | Job: lint → contracts → circuits → backend (pg service) → web → e2e   |

## Trade-offs

- **Hardhat 3** thay vì 2: hỗ trợ tốt hơn, nhưng `hre.network.connect()` sắp bị deprecated → đổi sang `create()`.
- **ESLint 10** thay vì 8: dùng flat config (ESM-native), nhưng `eslint-config-next@14` yêu cầu ESLint ≤8 → dùng riêng config cho web.
- **Tailwind 3 + @tailwindcss/postcss 4**: tránh Tailwind 4 (quá mới, breaking với nhiều patterns).
- **Circomlibjs** thay vì circomlib: circomlib 2.0.5 chỉ còn .circom files, không còn JS exports → dùng circomlibjs cho Poseidon JS API.

## Security notes

- Allowlist `.claude/settings.json` dùng wildcard (`npm run *`, `npx tsx *`, `docker compose *`) để không phải liệt kê từng script. Đánh đổi: agent có thể chạy lệnh tuỳ ý. Giảm thiểu: chỉ dùng trong dự án học thuật, không có production secrets.
- Deny rules cho `Read(.env*)` không chặn được Bash đọc file. Cần `.gitignore` đúng và không commit `.env`.

## Unresolved

- Docker pull bị từ chối trong môi trường này (network/firewall). `infra:up` cần Docker login hoặc image mirror.
