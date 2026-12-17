# 09 — Roadmap & Backlog

Ước lượng cho 1 dev + Claude Code (≈ 6–8 tuần). Tick `[x]` khi xong. Chi tiết nhiệm vụ & acceptance: `prompts/phase-N-*.md`.

| Phase | Mục tiêu                                                                      | Ước lượng | Trạng thái |
| ----- | ----------------------------------------------------------------------------- | --------- | ---------- |
| 0     | Scaffold monorepo, tooling, CI khung                                          | 0.5 tuần  | [x]        |
| 1     | Smart contracts lõi (Vault, Registry, MockVND, tier/timelock/limits, EIP-712) | 1.5 tuần  | [x]        |
| 2     | Circuit + trusted setup (demo) + verifier + tích hợp contract                 | 1 tuần    | [x]        |
| 3     | Backend: indexer, API public, evidence, beneficiaries, prover, audit-log      | 1.5 tuần  | [x]        |
| 4     | Frontend công khai: dashboard, proposals, verify, donate                      | 1 tuần    | [x]        |
| 5     | Admin console: soạn proposal, ký EIP-712, guardian/auditor                    | 1 tuần    | [x]        |
| 6     | Threat model thực nghiệm: Attack Lab, anomaly engine, hardening, IR           | 1 tuần    | [x]        |
| 7     | Hoàn thiện docs, demo, báo cáo, e2e, slides                                   | 0.5 tuần  | [ ]        |

## Checklist theo phase

**P0:** [x] workspaces chạy · [x] eslint/prettier/tsconfig strict · [x] husky pre-commit (lint-staged) · [x] CI khung · [x] docker infra up
**P1:** [x] MockVND · [x] Registry · [x] Vault (roles, signer management, org limits, signerSetVersion) · [x] proposals, tiers, queue/execute · [x] approveBySig (EIP-712) · [x] veto/flag/pause · [x] limits · [x] emergencyRemove · [x] deploy script + post-assert · [x] unit ≥90% · [x] property I1–I10 · [x] Slither sạch High
**P2:** [x] circuit + test (1 hợp lệ + ≥10 sai) · [x] build script + ceremony demo (≥3 contributor) · [x] verifier tích hợp · [x] proof JS helper (`packages/shared/zk`) · [x] test on-chain reject payout/evidence/amount đổi · [x] benchmark proof & gas
**P3:** [x] Prisma schema+migrate · [x] indexer (idempotent, reorg) · [x] SIWE+RBAC · [x] beneficiaries import/encrypt/tree · [x] evidence upload/hash/root/proof · [x] prover worker · [x] public API + OpenAPI · [x] audit-log + anchorer · [x] canary no-PII test
**P4:** [x] layout + i18n · [x] `/`, `/proposals`, `/proposals/[id]` · [x] `/campaigns/[id]` · [x] `/donate` + `/receipt` · [x] `/verify` (hash/ZK/receipt) · [x] `/registry`, `/transparency`, `/security` · [x] a11y check
**P5:** [x] SIWE login · [x] wizard tạo proposal (+proof) · [x] màn hình ký EIP-712 (mục 2 của `06`) · [x] relay approveBySig · [x] guardian veto/pause · [x] auditor flag/reveal · [x] beneficiaries admin UI
**P6:** [x] anomaly R1–R9 + Telegram · [x] Attack Lab L1–L10 (9/10 chặn đúng; L10 cần backend) · [x] kiểm tra threat-map script (21/21 threat mapped) · [x] security review toàn bộ · [x] tabletop IR-1 · [x] ADR cho các lệch spec
**P7:** [ ] e2e kịch bản S1–S6 · [ ] seed + demo script · [ ] báo cáo (threat model, thiết kế, kết quả đo) · [ ] slides · [ ] video demo

## Backlog (sau MVP)

F-22 beneficiary self-check · F-23 client-side proving & ZK claim · F-24 đối soát sao kê · F-25 báo cáo PDF neo hash · F-26 EIP-1271/hardware · F-27 batch disbursement · F-28 kênh tố giác · RecoveryModule · DonorProof circuit (ZK "đã donate ≥X") · nhà cung cấp ký hoá đơn · stealth payout · PLONK/universal setup · subgraph (The Graph) thay indexer tự viết.

## Rủi ro dự án

| Rủi ro                              | Giảm thiểu                                                                  |
| ----------------------------------- | --------------------------------------------------------------------------- |
| Circuit under-constrained           | Test âm tính, review độc lập, differential test                             |
| Phạm vi quá rộng                    | Cắt theo MoSCoW; Phase 6–7 chỉ nhận S/C nếu còn thời gian                   |
| Vibecoding sinh code sai logic tiền | TDD bắt buộc, property test, `/security-review` mỗi phase, subagent độc lập |
| Hiệu năng proof ở browser           | Ưu tiên prover server; browser chỉ verify (MVP)                             |
| Lệch spec                           | `/spec-check` + ADR                                                         |
