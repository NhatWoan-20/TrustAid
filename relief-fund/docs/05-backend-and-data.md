# 05 — Backend, Dữ liệu & Dịch vụ nền

Node 20 · Fastify · TypeScript strict · Prisma/PostgreSQL · viem · zod · pino (redaction) · SIWE.

## 1. Module

```
backend/src/
  modules/
    auth/          SIWE login (EIP-4361) → JWT ngắn hạn; role = đọc on-chain (SIGNER/PROPOSER/GUARDIAN/AUDITOR) + bảng staff
    public/        endpoint chỉ đọc, dữ liệu P0/P1 (có cache)
    campaigns/     CRUD metadata P0
    beneficiaries/ import CSV, mã hoá PII, sinh leaf, dựng cây, publish registry-v{n}.json (không PII)
    evidence/      upload, strip EXIF, hash (sha256+keccak), dựng evidenceRoot, Merkle proof
    proposals/     soạn proposal (payload, metadata), tính payloadHash, EIP-712 typed data cho UI
    prover/        hàng đợi job proof; worker cô lập (process riêng, không log witness)
    audit/         audit-log hash-chain + anchorer (job định kỳ → AuditAnchor/Vault.anchor)
    alerts/        anomaly engine + kênh Telegram/email/webhook
    auditor/       selective disclosure: yêu cầu mở bản ghi (log) → sealed box
    donors/        biên nhận, reveal donorSecret
  lib/ crypto (envelope, sealed box), merkle (poseidon+keccak), canonicalJson, chain (viem), redact, rbac
  jobs/ indexer, reorgGuard, anchorer, retention
```

## 2. API (REST, JSON, zod-validated, OpenAPI sinh tự động)

### Public (không auth, rate-limit 60 req/phút/IP, cache 5–15s)

```
GET  /v1/stats                              tổng donate, tổng chi, số dư, #proposal theo trạng thái
GET  /v1/campaigns, /v1/campaigns/:id
GET  /v1/donations?campaignId&cursor        (donor = địa chỉ hoặc "anonymous")
GET  /v1/proposals?status&type&cursor
GET  /v1/proposals/:id                      approvals, tier, eta, evidenceRoot, receiptHash, nullifier, trạng thái verify on-chain
GET  /v1/proposals/:id/evidence             danh sách leaf (docType, fileHash, mô tả đã che) — KHÔNG PII
GET  /v1/proposals/:id/evidence/:leaf/proof Merkle proof
GET  /v1/registry/versions, /v1/registry/:v   root, #lá, file lá không PII
GET  /v1/flows                              dữ liệu Sankey (nguồn → campaign → category → payout)
GET  /v1/alerts/public                      cảnh báo đã công khai
GET  /v1/anchors                            audit-log/báo cáo đã neo
GET  /v1/zk/vkey                            verification key + hash artifacts
```

### Admin (SIWE + role)

```
POST /v1/auth/nonce | /v1/auth/verify | /v1/auth/logout
POST /v1/beneficiaries/import      [OPERATOR]  CSV → validate → mã hoá → tính leaf (trả số liệu, không PII)
POST /v1/registry/build            [OPERATOR]  dựng cây, trả root + payload cho proposal SET_REGISTRY_ROOT
POST /v1/evidence                  [OPERATOR]  multipart (≤10MB, MIME whitelist) → hash, EXIF strip, lưu S3
POST /v1/proposals/draft           [OPERATOR]  trả {payload, payloadHash, typedData EIP-712, evidenceRoot}
POST /v1/proofs                    [OPERATOR]  {beneficiaryRef, amount, payout, campaignId, roundId, evidenceRoot} → jobId
GET  /v1/proofs/:jobId             [OPERATOR]  {status, proof, publicSignals}
POST /v1/signatures                [SIGNER]    lưu chữ ký EIP-712 off-chain (thu thập tới khi đủ rồi relay)
POST /v1/relay/approveBySig        [any]       relayer gọi approveBySig (rate-limit) — relayer không có role
POST /v1/auditor/reveal            [AUDITOR]   {beneficiaryLeaf|evidenceLeaf, reason} → ghi audit-log → trả sealed box
GET  /v1/audit-log                 [AUDITOR|SIGNER] hash-chain, xác minh chuỗi
POST /v1/alerts/:id/ack            [SIGNER|GUARDIAN]
```

Chuẩn lỗi: `{error:{code,message,requestId}}`; không bao giờ echo input chứa PII.

## 3. Schema (Prisma — rút gọn, Claude Code hoàn thiện)

```prisma
model ChainCursor { id Int @id @default(1) lastBlock BigInt lastHash String }   // reorg guard
model Campaign { id Int @id  name String  region String  token String  budget Decimal  metadataHash String  active Boolean }
model Donation { id String @id /*txHash-logIndex*/ campaignId Int amount Decimal donor String? donorCommitment String? block BigInt txHash String ts DateTime
                 @@index([campaignId, block]) }
model Proposal { id Int @id  type String  status String  proposer String  tier Int  payloadHash String  evidenceRoot String
                 metadataURI String  eta DateTime?  flagged Boolean  receiptHash String?  nullifierHash String?
                 amount Decimal?  payout String?  campaignId Int?  categoryId Int?  createdBlock BigInt  updatedBlock BigInt
                 approvals Approval[] }
model Approval { proposalId Int  signer String  via String  block BigInt  revokedAt DateTime?  @@id([proposalId, signer]) }
model Signer { address String @id  orgId Int  orgName String  active Boolean }
model RegistryVersion { version Int @id  root String  leafCount Int  revoked Boolean  publishedFileHash String }
model Beneficiary {                    // P2 — toàn bộ nhạy cảm đều mã hoá
  id String @id @default(uuid())  registryVersion Int?  leafIndex Int?  leaf String   // leaf hash = P0
  piiEnc Bytes  piiNonce Bytes  piiTag Bytes  dekWrapped Bytes  kekId String           // CCCD, tên, SĐT, địa chỉ
  secretEnc Bytes  secretNonce Bytes  secretTag Bytes                                  // salt, idSecret
  entitlementCap BigInt  regionCode Int  claimCodeHash String?  createdAt DateTime  deletedAt DateTime? }
model EvidenceFile { id String @id  proposalDraftId String?  proposalId Int?  docType String  fileHash String  leafHash String
                     storageKey String  redacted Boolean  createdBy String }
model AuditLog { seq BigInt @id  ts DateTime  actor String  action String  subjectRef String  metaJson Json  prevHash String  hash String }
model Anchor { id Int @id @default(autoincrement())  kind String  root String  fromSeq BigInt  toSeq BigInt  txHash String  ts DateTime }
model Alert { id String @id @default(uuid())  rule String  severity String  proposalId Int?  detailJson Json  ts DateTime  ackBy String? }
model OffchainSignature { proposalId Int  signer String  sig String  deadline BigInt  relayed Boolean  @@id([proposalId, signer]) }
model DonorReceipt { id String @id  commitment String  receiptSigEnc Bytes  issuedAt DateTime }
```

**Ràng buộc:** chỉ P0 được `SELECT` bởi module `public/` (dùng view/DTO riêng, không dùng `Beneficiary`). Test tĩnh: quét import để chặn `public/` tham chiếu bảng P2.

## 4. Indexer (viem)

- Theo dõi event của Vault/Registry/Token từ `lastBlock+1`; xử lý theo batch; **idempotent** (khoá tự nhiên `txHash-logIndex`).
- **Reorg guard:** lưu hash block gần nhất `CONFIRMATIONS` (mặc định local=1, Sepolia=6); nếu `parentHash` lệch ⇒ rollback tới tổ tiên chung & replay.
- Từ event dựng `Proposal/Approval/...`; đối chiếu định kỳ `getProposal` on-chain ⇒ nếu lệch, cờ `chainMismatch` + cảnh báo.
- Health: `/healthz` báo `indexerLagBlocks`.

## 5. Prover worker

Process riêng (child process/worker), nhận job từ hàng đợi (pg-boss hoặc BullMQ+Redis; ưu tiên pg-boss cho ít hạ tầng). Giải mã witness trong RAM → `snarkjs.groth16.fullProve` → trả `proof/publicSignals` → xoá RAM. **Không log input**. Timeout 60s, giới hạn song song, kiểm `payout`/`amount ≤ cap` trước khi chạy. Sau khi có proof: tự `verify` bằng vkey rồi mới trả.

## 6. Audit-log hash-chain (F-16)

`hash_n = SHA256(hash_{n-1} ‖ canonicalJSON(entry_n))`. Mọi hành động nhạy cảm (đăng nhập admin, import, xem/giải mã PII, tạo proof, đổi role) ghi 1 dòng. Job `anchorer` mỗi `ANCHOR_INTERVAL` (vd 1h/demo 1 phút) tính Merkle root các dòng mới → `anchor(root,"auditlog")`. Endpoint `/v1/audit-log/verify` & script CLI xác minh chuỗi + root đã neo.

## 7. Anomaly engine (F-17) — rule-based, cấu hình YAML

| Rule                                                                                                | Mô tả                                                                                           | Severity        |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | --------------- |
| R1                                                                                                  | Proposal tạo ngoài giờ làm việc/đột biến số lượng (burst > k/giờ)                               | Med             |
| R2                                                                                                  | Nhiều khoản **sát dưới ngưỡng tầng** hoặc cùng `payout` lặp trong cửa sổ                        | High            |
| R3                                                                                                  | `payout` chưa từng thấy + amount lớn                                                            | Med             |
| R4                                                                                                  | Signer ký bất thường (giờ lạ, tốc độ < x giây sau khi tạo, thiết bị/ASN mới nếu có từ SIWE log) | Med             |
| R5                                                                                                  | Số tiền/đơn giá lệch xa so với benchmark danh mục (cấu hình)                                    | Med             |
| R6                                                                                                  | Proposal thay đổi quyền lực (`SET_*`, `ADD/REMOVE_SIGNER`)                                      | High (luôn báo) |
| R7                                                                                                  | Nullifier xung đột/proof bị reject lặp                                                          | Med             |
| R8                                                                                                  | `chainMismatch` hoặc indexer lag > ngưỡng                                                       | High            |
| R9                                                                                                  | Rút gần trần `dailyLimit` (> 80%)                                                               | Med             |
| Kênh: Telegram/email/webhook + hiển thị ở Admin console; High ⇒ yêu cầu ack của guardian trong SLA. |

## 8. Bảo mật backend

SIWE: nonce một lần, `domain/uri/chainId/expiry` kiểm chặt; JWT 15 phút + refresh xoay. CORS whitelist; helmet; rate-limit theo IP + theo user; body limit; zod `.strict()`. Upload: MIME sniffing, ≤10MB, strip EXIF, đặt tên ngẫu nhiên, không thực thi, bucket private + presigned URL ngắn hạn. Secrets chỉ từ env/KMS; `pino` redaction (`req.body.pii*`, `authorization`, `*.salt`, `*.secret*`). Phụ thuộc: `npm ci --ignore-scripts`, lockfile commit, `npm audit` trong CI.
