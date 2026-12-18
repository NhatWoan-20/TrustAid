# ADR 0008: Indexer tự viết (viem) so với The Graph Subgraph

**Status:** Accepted  
**Date:** 2026-12-18  
**Phase:** P3 (Backend indexer, audit-log, prover worker)

## 1. Vấn đề

`backend/src/jobs/indexer.ts` tự viết indexer: viem PublicClient poll blocks, reorg guard qua `lastHash`, idempotent upsert `chainCursor`, ghi sự kiện Vault vào PostgreSQL qua Prisma. docs/05 không nêu lý do chọn tự viết thay vì The Graph subgraph (dịch vụ indexing chuẩn của Ethereum ecosystem).

## 2. Các lựa chọn so sánh

| Tiêu chí                           | Indexer tự viết viem (đã chọn)        | The Graph Subgraph                                    |
| ---------------------------------- | ------------------------------------- | ----------------------------------------------------- |
| **License**                        | MIT (viem, Prisma, pino)              | The Graph (protocol), Graph Node (GPLv3/AGPL tùy bản) |
| **Reorg-safe**                     | ✅ lastHash check + rollback cursor   | ✅ Có reorg handling (theGraph handles)               |
| **Idempotent**                     | ✅ chainCursor upsert                 | ✅ Subgraph store idempotent                          |
| **Kiểm soát schema**               | ✅ Toàn bộ (Prisma)                   | ⚠️ Giao hạn schema subgraph manifest                  |
| **Phụ thuộc dịch vụ ngoài**        | ❌ Không (chạy hoàn toàn local/dev)   | ⚠️ Cần Graph Node hoặc hosted service                 |
| **Query灵活**                      | ✅ SQL full qua Prisma                | ⚠️ GraphQL chỉ, phức tạp cho aggregation alert        |
| **Integrate audit-log hash-chain** | ✅ Dễ nối vào cùng Prisma transaction | ⚠️ Cần bridge từ subgraph event vào DB                |
| **Độ phức tạp vận hành**           | Một Node process, poll blocks         | Graph Node + Postgres + IPFS (nặng hơn)               |

## 3. Quyết định

**Giữ indexer tự viết (viem → PostgreSQL qua Prisma)**, không adopt The Graph.

**Lý do chính:**

1. Spec yêu cầu indexer **idempotent, chịu reorg** và dashboard dựng hoàn toàn từ event — tự viết kiểm soát trực tiếp chainCursor + lastHash, dễ verify bằng unit test (`backend/test/indexer.test.ts`).
2. Cần ghi audit-log hash-chain cùng transaction với sự kiện — tự viết Prisma dễ điều khiển transaction boundary hơn bridging từ subgraph.
3. Dev/testnet local (Hardhat node + local PostgreSQL) — The Graph Graph Node là dodat 하나의 stack nặng, không cần thiết cho giai đoạn mô phỏng.
4. viem đã là dependency của backend (indexer spec), không thêm dependency nặng mới ⇒ khớp quy tắc CLAUDE.md về không thêm dependency không rõ nguồn.

## 4. Trade-offs

- **Lợi ích:** Toàn quyền schema, không phụ thuộc dịch vụ ngoài, chạy nhẹ local, dễ test reorg/idempotent.
- **Chi phí:** Không nhận được GraphQL explorer của The Graph, cần tự maintain poll loop (đã có reorg guard).
- **License:** viem MIT, Prisma Apache 2.0 — khớp stack hiện tại.

## 5. Tham chiếu

- docs/05-backend-and-data.md (indexer spec: viem, idempotent, reorg guard)
- backend/src/jobs/indexer.ts
- backend/test/indexer.test.ts
- The Graph Subgraph — tham khảo indexing pattern, không adopt do lý do trên
