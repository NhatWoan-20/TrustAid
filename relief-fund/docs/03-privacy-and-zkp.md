# 03 — Privacy, Selective Disclosure & ZKP

Tham khảo: Circom/snarkjs https://docs.circom.io/getting-started/proving-circuits/

## 1. Phân loại dữ liệu

| Lớp                     | Ví dụ                                                                                       | Lưu ở đâu                                            | Ai thấy                              |
| ----------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------ |
| **P0 Public**           | số tiền, địa chỉ payout, approvals, `evidenceRoot`, `receiptHash`, nullifier, registry root | On-chain + dashboard                                 | Mọi người                            |
| **P1 Pseudonymous**     | địa chỉ ví donor/signer, tên tổ chức signer (đã đồng ý công khai)                           | On-chain/DB                                          | Mọi người (tự nguyện)                |
| **P2 Confidential PII** | CCCD, họ tên, SĐT, địa chỉ, hoàn cảnh, ảnh                                                  | Postgres `*_enc` (AES-256-GCM, envelope) / S3 mã hoá | Operator có quyền + Auditor (có log) |
| **P3 Secret**           | salt, `idSecret`, witness, KEK, private keys                                                | KMS/vault; không rời worker                          | Không ai (trừ prover worker)         |

**Quy tắc:** P2/P3 không bao giờ vào log, URL, metadataURI, event, analytics, message lỗi. Test canary: seed dữ liệu giả có chuỗi canary (`CANARY-CCCD-…`) → quét response/log/chain xác nhận không xuất hiện.

## 2. Mật mã dữ liệu off-chain

- **Envelope encryption:** mỗi bản ghi PII có DEK ngẫu nhiên (AES-256-GCM, nonce 96-bit); DEK được bọc bằng KEK (`KEK_BASE64` dev; KMS/HSM prod). Lưu `ciphertext, nonce, tag, dek_wrapped, kek_id`.
- **Salt cho định danh:** `salt` ngẫu nhiên 256-bit/người; **CCCD 12 chữ số chỉ có ~10^12 khả năng ⇒ hash trần bị brute-force trong vài giờ**. Vì vậy `idSecret = Poseidon(cccdAsField, salt)` và salt không bao giờ công khai.
- **Crypto-shredding / quyền xoá:** xoá salt + DEK ⇒ commitment on-chain thành "mồ côi", không truy ngược được (đáp ứng nguyên tắc xoá/hạn chế lưu trữ).
- **Retention:** PII xoá/ẩn sau `RETENTION_DAYS` kể từ khi chiến dịch đóng (cấu hình).
- **Consent & DPIA:** form đồng ý thu thập, mục đích, thời hạn; nhật ký consent; tài liệu đánh giá tác động (mẫu ở `docs/adr/` khi triển khai thật).

## 3. Registry người nhận (Merkle)

```
cccdField   = BigInt(cccd) mod P                      (P = bậc trường BN254)
idSecret    = Poseidon([cccdField, salt])             (salt ∈ F_P, ngẫu nhiên 248 bit)
leaf        = Poseidon([idSecret, entitlementCap, regionCode])
tree        = Poseidon Merkle, depth D = 16 (65.536 lá), lá rỗng = 0
rootVersion = tăng dần; mỗi version do proposal SET_REGISTRY_ROOT 4/5 + 48h
```

`entitlementCap` = hạn mức tối đa/đợt cho hộ (VND, < 2^64). `regionCode` = mã vùng bị thiên tai (chống chi sai vùng; có thể ràng buộc thêm vào public input ở v2).
Backend giữ cây ở dạng mã hoá (chỉ lá/chỉ số, không PII) để dựng Merkle path cho prover. Danh sách lá + root được publish dạng `registry-v{n}.json` **không chứa PII** (chỉ lá hash) để ai cũng kiểm chứng root khớp on-chain.

## 4. Circuit `EligibleDisbursement` (Groth16)

**Mục tiêu:** chứng minh _"khoản chi X VND tới địa chỉ A, cho chiến dịch C, đợt R, thuộc về một người nằm trong registry root hiện hành, X ≤ hạn mức của người đó, và nullifier này đúng cho (người, C, R)"_ — mà không lộ người nào.

| Loại        | Signal                            | Ý nghĩa                                                                    |
| ----------- | --------------------------------- | -------------------------------------------------------------------------- |
| **Public**  | `root`                            | Merkle root registry (on-chain)                                            |
|             | `nullifierHash`                   | `Poseidon(idSecret, campaignId, roundId)` — chặn chi trùng                 |
|             | `campaignId`, `roundId`           | Ràng buộc ngữ cảnh                                                         |
|             | `amount`                          | Số tiền chi (< 2^64)                                                       |
|             | `payout`                          | `uint160(address)` — ràng buộc người nhận tiền (chống front-run/đổi payee) |
|             | `evidenceRootF`                   | `evidenceRoot mod P` — ràng buộc chứng từ vào proof                        |
| **Private** | `cccdField, salt`                 | Danh tính (P3)                                                             |
|             | `entitlementCap, regionCode`      | Thuộc tính leaf                                                            |
|             | `pathElements[D], pathIndices[D]` | Merkle path                                                                |

**Ràng buộc (constraints):**

1. `idSecret = Poseidon(cccdField, salt)`
2. `leaf = Poseidon(idSecret, entitlementCap, regionCode)`
3. `pathIndices[i] ∈ {0,1}` (`i * (i-1) === 0`) và `MerkleProof(leaf, path) === root` (Poseidon, `Mux1`/`Switcher`)
4. `nullifierHash === Poseidon(idSecret, campaignId, roundId)`
5. `Num2Bits(64)(amount)`, `Num2Bits(64)(entitlementCap)`, `LessEqThan(64)(amount, entitlementCap) === 1`
6. **Signal binding:** `payoutSq <== payout*payout; evidenceSq <== evidenceRootF*evidenceRootF; campaignSq…` (đảm bảo các public input tham gia ràng buộc, tránh tối ưu hoá bỏ qua)
   Ước lượng: ~5–7k constraint ⇒ proof < 2s (server), vài giây (browser WASM).

**Thứ tự `publicSignals` (cố định, dùng đồng nhất ở circuit/verifier/contract/backend):**
`[root, nullifierHash, campaignId, roundId, amount, payout, evidenceRootF]`

**Skeleton Circom (để Claude Code hoàn thiện & kiểm thử):**

```circom
pragma circom 2.1.6;
include "circomlib/circuits/poseidon.circom";
include "circomlib/circuits/comparators.circom";
include "circomlib/circuits/bitify.circom";
include "circomlib/circuits/mux1.circom";

template MerkleProof(D) {
  signal input leaf; signal input pathElements[D]; signal input pathIndices[D];
  signal output root;
  component h[D]; component mux[D]; signal cur[D+1]; cur[0] <== leaf;
  for (var i=0;i<D;i++){
    pathIndices[i] * (pathIndices[i]-1) === 0;
    mux[i] = MultiMux1(2);
    mux[i].c[0][0] <== cur[i];  mux[i].c[0][1] <== pathElements[i];
    mux[i].c[1][0] <== pathElements[i]; mux[i].c[1][1] <== cur[i];
    mux[i].s <== pathIndices[i];
    h[i] = Poseidon(2); h[i].inputs[0] <== mux[i].out[0]; h[i].inputs[1] <== mux[i].out[1];
    cur[i+1] <== h[i].out;
  }
  root <== cur[D];
}
template EligibleDisbursement(D) {
  signal input root; signal input nullifierHash; signal input campaignId; signal input roundId;
  signal input amount; signal input payout; signal input evidenceRootF;           // public
  signal input cccdField; signal input salt; signal input entitlementCap; signal input regionCode;
  signal input pathElements[D]; signal input pathIndices[D];                       // private
  // ... constraints 1-6 như trên ...
}
component main { public [root,nullifierHash,campaignId,roundId,amount,payout,evidenceRootF] } = EligibleDisbursement(16);
```

## 5. Trusted setup & build pipeline

`scripts/build-circuit.sh`: `circom → r1cs/wasm` → tải **Powers of Tau** (≥ 2^14 ràng buộc; có checksum) → `groth16 setup` → **≥3 phase-2 contributions** (mỗi người đóng góp ngẫu nhiên riêng, lưu hash transcript vào `circuits/CEREMONY.md`) → `beacon` → `zkey verify` → export `verification_key.json` + `EligibilityVerifier.sol` → copy vào `contracts/contracts/zk/` và `web/public/zk/` (wasm + final zkey + vkey).
**Rủi ro:** _toxic waste_ — nếu mọi người đóng góp thông đồng/lộ ngẫu nhiên, có thể giả proof. Giảm thiểu: nhiều bên độc lập, beacon công khai, công bố transcript; hoặc chuyển PLONK/universal setup (ADR). Trong demo, ghi rõ "setup mô phỏng".

## 6. Selective Disclosure (không phải mọi thứ đều cần ZK)

| Nhu cầu                          | Cơ chế                                                                                                                                                        | Ghi chú                                                              |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Public: khoản chi thuộc registry | **ZKP Groth16** (mục 4)                                                                                                                                       | Không lộ ai                                                          |
| Auditor xem _một_ bản ghi cụ thể | **Sealed box (X25519 + XSalsa20-Poly1305/libsodium)** mã hoá tới `AUDITOR_PUBKEY`; kèm Merkle reveal từ lá → root; mỗi lần mở = 1 dòng audit-log (hash-chain) | Auditor chỉ thấy cái được cấp                                        |
| Người nhận tự kiểm tra           | `claimCode` (ngẫu nhiên, chỉ đưa cho người nhận) → backend trả "bạn nằm trong v{n}, đã chi đợt R: có/không"                                                   | Rate-limit, không lộ cho bên thứ ba                                  |
| Donor lấy biên nhận ẩn danh      | `donorCommitment = keccak256(donorSecret, campaignId, nonce)`; donor reveal `donorSecret` → backend ký biên nhận (EIP-712)                                    | Có thể nâng cấp thành ZK "đã donate ≥ X" ở v2 (circuit `DonorProof`) |
| Chứng từ (hoá đơn)               | Salted-hash đối với trường nhạy cảm (SD-JWT-like): công khai `H(salt‖field)` từng trường, tiết lộ chọn lọc trường cần                                         | Hash chỉ chứng minh _không bị sửa_                                   |

## 7. Evidence & receipt hash

- Mỗi chứng từ: `fileHash = SHA-256(file)` (browser tính được) **và** `leafHash = keccak256(abi.encode(fileHash, docType, issuedAtDay))` (không chứa PII).
- `evidenceRoot` = Merkle (keccak, sorted pairs, OZ `MerkleProof` tương thích) của các `leafHash`.
- Hoá đơn có PII (tên người mua): lưu bản mã hoá; **hash của bản đã che (redacted)** + hash bản gốc (chỉ auditor đối chiếu được).
- Metadata JSON canonical (RFC 8785/JCS) → `metadataHash`; `metadataURI` chỉ trỏ tới dữ liệu P0.

## 8. Giới hạn trung thực (đưa vào báo cáo)

1. **Operator/Prover thấy witness (MVP):** quyền riêng tư là _đối với công chúng_, không đối với operator. Giảm bằng: client-side proving (F-23), tách vai trò, audit-log mọi truy cập.
2. **ZKP không chứng minh danh sách đúng:** nếu registry bị nhồi "người ma", proof vẫn hợp lệ. Giảm bằng: registry 4/5 + 48h, kiểm toán mẫu (selective disclosure), đối chiếu độc lập với danh sách chính quyền địa phương, công bố số lượng lá & số vùng.
3. **Hash chứng từ ≠ chứng từ thật:** hoá đơn giả vẫn có hash. Giảm bằng: kiểm toán mẫu, nhiều nguồn xác nhận (nhà cung cấp ký hoá đơn bằng khoá riêng — v2), ảnh hiện trường kèm metadata.
4. **Chain công khai ⇒ liên kết địa chỉ:** payout vào ví người nhận có thể bị liên kết. Giảm bằng: payout tập trung theo xã/phường (ví tổ chức địa phương) hoặc stealth address (v2); không dùng ví cá nhân tái sử dụng.
5. **Metadata/timing side-channel:** số tiền + thời điểm có thể suy ra đối tượng nhỏ. Dùng làm tròn/gộp đợt, không công khai vùng quá chi tiết.
