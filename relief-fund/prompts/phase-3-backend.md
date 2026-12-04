# Phase 3 — Backend

**Đọc:** docs/05 (toàn bộ), docs/03 (mục 1–3, 6–7), docs/04 (IC-7/8, SR-10/11/16/17).
**Nhiệm vụ**

1. Prisma schema (docs/05 mục 3) + migration + view/DTO cho public.
2. `lib/crypto`: envelope AES-256-GCM (KEK→DEK), sealed box (libsodium) cho auditor, canonical JSON, redaction pino. Test đầy đủ (vector, tamper → fail).
3. `lib/merkle`: Poseidon tree (khớp packages/shared/zk) + keccak sorted-pair tree (khớp OZ MerkleProof). Test chéo với contract.
4. Indexer viem: idempotent + reorg guard + reconcile on-chain; test với Hardhat node (kể cả `evm_revert/snapshot` giả lập reorg).
5. Auth SIWE + JWT + RBAC theo role on-chain; test replay nonce/expiry/domain.
6. Beneficiaries: import CSV (zod, giới hạn, báo lỗi không lộ PII) → mã hoá → leaf → cây → `registry-v{n}.json` (không PII) → payload cho `SET_REGISTRY_ROOT`.
7. Evidence: upload an toàn (MIME whitelist, ≤10MB, strip EXIF, tên ngẫu nhiên) → sha256+keccak → evidenceRoot → Merkle proof.
8. Prover worker (pg-boss) cô lập; tự verify proof trước khi trả; không log witness.
9. Public API + OpenAPI (docs/05 mục 2); cache; rate-limit.
10. Audit-log hash-chain + anchorer + `/audit-log/verify`.
11. Test canary `no_pii_in_logs_api_chain`; test `public/` không import bảng P2.
    **Acceptance:** `backend:test` xanh (≥85%); luồng integration donate→proof→proposal→approvals→execute→API đúng; canary 0 rò rỉ; `/security-review backend`.
