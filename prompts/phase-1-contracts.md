# Phase 1 — Smart contracts lõi

**Đọc:** docs/02 (toàn bộ), docs/04 (IC-_, KC-_, SR-*), docs/07 (mục 2–3). Dùng subagent `solidity-engineer`.
**Nhiệm vụ (TDD, theo thứ tự)**

1. `MockVND` (decimals 0, faucet có cooldown & cap).
2. `BeneficiaryRegistry` (version, root, revoked; chỉ Vault ghi).
3. `ReliefVault` — làm theo từng lớp, mỗi lớp có test trước:
   a. roles + signer enumerable + org limit + `signerSetVersion`; deployer renounce.
   b. campaign + `donate` (+ `donorCommitment`) + sổ cái nội bộ (I1, I10).
   c. proposal lifecycle (create/approve/revoke/queue/cancel/expire) + `proposerCannotApprove`.
   d. EIP-712 `approveBySig` (+ 1271 qua SignatureChecker); test replay chéo (SR-02).
   e. tier/quorum/delay (`TierLib`), TypeConfig cho SET_*; ràng buộc cứng (SR-07).
   f. timelock execute + veto + flag + pause/unpause-by-proposal (SR-05).
   g. limits: category cap, daily rolling, campaign budget (SR-06); reservation/nullifier (SR-04) — _dùng verifier mock trả true ở phase này_.
   h. `emergencyRemoveSigner` (SR-09), `anchor()` (AuditAnchor).
   i. `receiptHash` + events/errors đúng docs/02 mục 7.
4. Deploy script `--profile demo|prod` + post-deploy assertions (SR-08) + ghi `deployments/<chain>.json` + export ABI vào `packages/shared`.
5. Property/stateful tests cho I1–I10 (fast-check).
   **Acceptance**

- `contracts:test` xanh; coverage ≥ 90% line / 85% branch; Slither không High.
- Mọi test tên trong bảng docs/07 mục 2 (phần contract) tồn tại và pass.
- Kịch bản ví dụ: 3/5 duyệt 100tr → queue → sau delay execute thành công; 3/5 duyệt 900tr → `QuorumNotMet`.
- Chạy `/security-review contracts`, xử lý High+.
