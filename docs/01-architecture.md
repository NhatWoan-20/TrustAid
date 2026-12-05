# 01 — Kiến trúc tổng thể

## 1. Sơ đồ thành phần

```mermaid
flowchart LR
  subgraph Client
    PUB[Public Dashboard<br/>Next.js]
    ADM[Admin/Signer Console<br/>Next.js + wagmi]
    VER[In-browser Verifier<br/>snarkjs + hash]
  end
  subgraph Offchain["Off-chain (Backend)"]
    API[Fastify API<br/>public + admin]
    IDX[Indexer<br/>viem logs → Postgres]
    PRV[Prover Worker<br/>snarkjs, isolated]
    AN[Anomaly Engine]
    AUD[Audit-log Anchorer]
    DB[(PostgreSQL<br/>PII encrypted)]
    S3[(MinIO/IPFS<br/>evidence)]
    KMS[(KEK / KMS sim)]
  end
  subgraph Chain["On-chain (EVM)"]
    VAULT[ReliefVault<br/>multi-sig, proposals, timelock]
    REG[BeneficiaryRegistry<br/>Merkle roots]
    VF[Groth16 Verifier]
    TOK[MockVND ERC20]
  end
  PUB --> API
  ADM --> API
  ADM -- EIP-712 sign / tx --> VAULT
  VER --> VAULT
  API --> DB
  API --> S3
  API --> PRV
  PRV --> DB
  PRV --> KMS
  IDX -- events --> VAULT
  IDX --> DB
  IDX --> AN
  AN -->|alerts| ADM
  AUD -- anchor root --> VAULT
  VAULT --> REG
  VAULT --> VF
  VAULT --> TOK
```

## 2. Phân tách trách nhiệm (trust boundary)

| Lớp             | Tin cậy cho                                            | KHÔNG được tin cho                                                                       |
| --------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Smart contracts | Quy tắc chi tiền, quorum, timelock, nullifier, hạn mức | Tính đúng của dữ liệu đời thực                                                           |
| Backend         | Lưu/phục vụ dữ liệu, tạo proof, cảnh báo               | Quyền chi tiền (không giữ khoá signer); tính toàn vẹn dashboard (verify được bằng chain) |
| Frontend        | Hiển thị, ký                                           | Quyết định cuối (người ký phải verify typed-data + hash độc lập)                         |
| Indexer/DB      | Tốc độ đọc                                             | Nguồn sự thật: luôn có nút "Verify on-chain"                                             |

**Nguyên tắc vàng:** _Chain = nguồn sự thật về tiền & phê duyệt. DB = cache + dữ liệu nhạy cảm. Khi lệch, chain thắng._

## 3. Luồng chính

### 3.1 Donate

`Donor → (approve+) vault.donate(campaignId, amount, donorCommitment?)` → event `Donated` → indexer → dashboard. Nếu có `donorCommitment`, donor lưu `donorSecret` để sau đó reveal nhận biên nhận (F-19).

### 3.2 Chuẩn bị danh sách người nhận (Registry)

Operator import CSV → backend mã hoá PII, sinh `idSecret = Poseidon(cccdField, salt)` và `leaf = Poseidon(idSecret, entitlementCap, regionCode)` → dựng cây Poseidon (depth 16) → đề xuất proposal `SET_REGISTRY_ROOT` (quorum cao, delay dài) → sau execute, `rootVersion` mới có hiệu lực.

### 3.3 Chi (Disbursement)

```mermaid
sequenceDiagram
  participant OP as Operator
  participant API as Backend
  participant PRV as Prover
  participant V as Vault
  participant S as Signers(M/N)
  participant G as Guardian/Auditor
  OP->>API: upload chứng từ → hash từng file → evidenceRoot
  OP->>API: yêu cầu proof (beneficiaryRef, amount, payout, campaign, round)
  API->>PRV: witness (giải mã trong worker cô lập)
  PRV-->>API: proof + publicSignals
  OP->>V: createProposal(DISBURSE, payload, evidenceRoot, metadataURI) [verify proof on-chain]
  S->>V: approve / approveBySig (EIP-712)
  V-->>V: đủ quorum (theo tầng) → queue → eta
  G->>V: (tuỳ chọn) flag / veto trong cửa sổ phản đối
  S->>V: execute (sau eta) → transfer + emit Executed(receiptHash)
  V-->>API: events → indexer → dashboard
```

### 3.4 Kiểm chứng công khai

Dashboard → "Verify": (a) kéo-thả file → SHA-256/keccak → so với leaf trong `evidenceRoot` (Merkle proof từ API, root từ chain); (b) verify ZK proof bằng `vkey` công khai; (c) recompute `receiptHash`.

## 4. Quyết định thiết kế chính (ADR tóm tắt)

| ADR | Quyết định                                                                    | Lý do                                                                                                                                                                         | Đánh đổi                                                                     |
| --- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| A1  | **Vault tự viết** (AccessControlEnumerable + EIP-712), không dùng OZ Governor | Governor là token-voting; bài toán là M-of-N tổ chức có timelock/tier/ZK. Vẫn dùng OZ cho AccessControl, EIP712, SignatureChecker, SafeERC20, Pausable, ReentrancyGuard, Math | Phải tự audit logic quorum (→ test/property/fuzz nặng)                       |
| A2  | **Không upgradeable**                                                         | Giảm bề mặt tấn công & niềm tin vào admin; đổi tham số qua proposal; migrate = vault mới + sweep bằng proposal                                                                | Sửa lỗi cần migrate                                                          |
| A3  | **Groth16/BN254**                                                             | Proof nhỏ, verify rẻ (~200–250k gas)                                                                                                                                          | Cần trusted setup (đa người đóng góp, ghi transcript); phương án thay: PLONK |
| A4  | **Poseidon** cho cây & nullifier                                              | Rẻ trong circuit                                                                                                                                                              | Dùng hash khác (keccak) cho evidence để browser/ngoài hệ thống dễ kiểm       |
| A5  | **ERC20 MockVND, decimals 0**                                                 | VND không có đơn vị nhỏ hơn                                                                                                                                                   | Một số UI lib giả định 18 decimals → format riêng                            |
| A6  | **Relayer chỉ trả gas**                                                       | Signer không cần ETH; key relayer bị lộ ≠ mất quỹ                                                                                                                             | Phải rate-limit, chống spam                                                  |
| A7  | **Chain = nguồn sự thật, indexer idempotent + reorg-safe**                    | Dashboard luôn kiểm chứng được                                                                                                                                                | Phức tạp hơn đọc thẳng DB                                                    |
| A8  | **Prover server-side (MVP) → client-side (F-23)**                             | Đơn giản trước                                                                                                                                                                | MVP: operator/prover thấy witness (ghi trong threat model)                   |
| A9  | **Chain mục tiêu: Hardhat local → Sepolia**                                   | Miễn phí, đủ cho demo                                                                                                                                                         | Không phải môi trường production                                             |

## 5. Cấu trúc monorepo

```
contracts/        Hardhat: contracts/{core,zk,mocks}, test/, scripts/, deploy profiles
circuits/         circom/, build/, ptau/, zkey/, scripts/, test/, CEREMONY.md
backend/          src/{modules/*,lib/*,jobs/*}, prisma/, test/
web/              app/, components/, lib/, messages/{vi,en}.json, e2e/
packages/shared/  ABI typed, zod schemas, hashing/canonical JSON, constants
scripts/          seed-demo.ts, attack-lab.ts
docs/             00..09, adr/
```

## 6. Yêu cầu phi chức năng

- **Bảo mật:** theo `04-threat-model.md`; secrets chỉ qua env/KMS; CSP chặt; dependency pinning + `npm audit`.
- **Hiệu năng:** dashboard SSR/ISR + cache; truy vấn đã index; ảnh/chứng từ lazy.
- **Khả dụng vùng thiên tai:** trang nhẹ, hoạt động mạng yếu, đọc được không cần ví.
- **Quan sát:** pino log có redaction PII; metrics (prom-client); healthcheck cho indexer lag.
- **Tuân thủ dữ liệu:** minimize, consent, retention, crypto-shredding (xem `03`).
