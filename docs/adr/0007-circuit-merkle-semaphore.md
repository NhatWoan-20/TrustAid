# ADR 0007: Circuit Merkle membership tự viết so với Semaphore (PSE)

**Status:** Accepted  
**Date:** 2026-12-18  
**Phase:** P2 (Privacy/ZKP selective disclosure)

## 1. Vấn đề

`eligible_disbursement.circom` (D=16) tự triển khai `MerkleProof` bên trong circuit để kiểm tra membership beneficiary trong registry Merkle tree, kết hợp nullifier = Poseidon(idSecret, campaignId, roundId) chống chi trùng. docs/03 không nêu lý do chọn tự viết Merkle proof trong circuit thay vì reuse Semaphore (PSE) — thư viện ZK membership/nullifier battle-tested.

## 2. Các lựa chọn so sánh

| Tiêu chí                     | MerkleProof tự viết (đã chọn)                          | Semaphore (PSE, MIT/Apache 2.0)                          |
| ---------------------------- | ------------------------------------------------------ | -------------------------------------------------------- |
| **License**                  | MIT (circomlib Poseidon, snarkjs)                      | MIT / Apache 2.0                                         |
| **Merkle membership**        | ✅ Tự viết, depth 16 fixed                             | ✅ Battle-tested (identity commitment tree)              |
| **Nullifier context**        | ✅ `Poseidon(idSecret, campaignId, roundId)` tuỳ chỉnh | ⚠️ Semaphore nullifier = external_nullifier, cần mapping |
| **Replay protection**        | ✅ nullifierUsed mapping trong ReliefVault             | ⚠️ Cần integrate với on-chain nullifier registry         |
| **Kích thước circuit**       | ~7,420 constraints (ADR 0002)                          | Giống Semaphore (~7k constraints)                        |
| **Trusted setup / verifier** | snarkjs Groth16, verifier sinh tự động                 | snarkjs Groth16, verifier sinh tự động                   |
| **Dependencies**             | circomlib (Poseidon)                                   | @semaphore-protocol/protobuf / circomlib                 |
| **Dễ maintain**              | Code riêng, ít người review                            | Cộng đồng lớn, đã dùng trong rất nhiều dự án             |

## 3. Quyết định

**Giữ MerkleProof tự viết trong `eligible_disbursement.circom`**, không migrate sang Semaphore.

**Lý do chính:**

1. Nullifier trong spec là `Poseidon(idSecret, campaignId, roundId)` — Semaphore nullifier là `external_nullifier` mang nghĩa chung, cần adaptor layer không nhỏ và có thể thay đổi semantic an toàn.
2. Merkle tree depth 16 fixed,叶子 là Poseidon hash của beneficiary leaf — tự viết dễ kiểm soát exact circuit constraints và gas on-chain verify (~245,000 gas, ADR 0002).
3. Dự án mô phỏng/testnet, MockVND decimals=0, không có tiền thật trên mainnet ⇒ rủi ro "chưa battle-tested" chấp nhận được, bù bằng kiểm soát hoàn toàn spec.

## 4. Trade-offs

- **Lợi ích:** Nullifier context khớp đúng spec, không phụ thuộc Semaphore versioning, verifier Solidity sinh từ snarkjs như spec yêu cầu (không sửa tay).
- **Chi phí:** Không nhận được_security review_ cộng đồng của Semaphore; cần tự đảm bảo circuit không có under-constrained bug (có thể coi cả `circuits/test/circuit.test.ts` và `negative.test.ts`).
- **License:** circomlib + snarkjs đều MIT/BSD, không xung đột GPLv3.

## 5. Tham chiếu

- docs/03-privacy-and-zkp.md (circuit spec, Poseidon Merkle depth 16, nullifier công thức)
- circuits/circom/eligible_disbursement.circom
- ADR 0002 (benchmarks Groth16/Poseidon/depth 16)
- Semaphore (PSE) — tham khảo thiết kế membership/nullifier, không adopt do lý do trên
