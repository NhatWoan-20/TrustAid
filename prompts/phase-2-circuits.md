# Phase 2 — Circuit, trusted setup, verifier

**Đọc:** docs/03 (mục 3–5, 8), docs/04 (SR-13/14, KC-7). Dùng subagent `zk-engineer`.
**Nhiệm vụ**

1. Viết `circuits/circom/eligible_disbursement.circom` đúng spec (public/private signals, thứ tự publicSignals cố định, signal binding, range check, bit-check).
2. JS reference (`packages/shared/zk`): Poseidon (circomlibjs), dựng Merkle tree D=16, tính `idSecret/leaf/nullifier`, sinh input cho circuit; differential test với circuit.
3. `scripts/build-circuit.sh`: compile → ptau (có checksum, không commit) → groth16 setup → ≥3 contribution (script mô phỏng) → beacon → verify → export vkey + `EligibilityVerifier.sol` → copy sang `contracts/contracts/zk/` và `web/public/zk/`; ghi `circuits/CEREMONY.md`.
4. Test circuit: 1 hợp lệ + ≥10 bất hợp lệ (sai root; sai nullifier; amount > cap; path bit = 2; leaf không thuộc cây; đổi salt; đổi payout sau khi có proof→ verify fail; campaign/round sai; amount ≥ 2^64; cap ≥ 2^64).
5. Thay verifier mock ở Vault bằng verifier thật; test on-chain: proof hợp lệ pass; đổi payout/evidenceRoot/amount/nullifier ⇒ `InvalidProof`; dùng lại nullifier ⇒ `NullifierUsed`; `evidenceRoot mod P` helper thống nhất giữa contract/JS.
6. Benchmark: thời gian prove (Node), kích thước proof, gas `createProposal`.
   **Acceptance:** `circuits:test` + contract integration test xanh; benchmark ghi vào `docs/adr/0002-zk-benchmark.md`; chạy `/security-review circuits`.
