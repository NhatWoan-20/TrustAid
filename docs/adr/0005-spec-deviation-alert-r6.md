# ADR 0005: Lệch spec — R6 alert chỉ bắt một phần các loại SET_* (tên không khớp ProposalType)

**Status:** Accepted  
**Date:** 2026-12-17  
**Phase:** P6 (Threat model thực nghiệm & hardening)

## 1. Vấn đề

docs/04 §3.2 (IC-5) yêu cầu mọi loại thay đổi quyền lực (`SET_*`) phải cần 4/5 + 48h và được guardian veto. docs/07 §2 (SR-07) có test gợi ý `set_config_needs_4of5_and_delay`. Backend alerts R6 (`alert.service.ts:363-381`) theo dõi các loại `SET_*` và bắn alert severity **High** khi xuất hiện.

Tuy nhiên, `defaultAlertConfig.setTypes` (alert.service.ts:83-92) và `/v1/alerts/evaluate` (alert.routes.ts:162-171) dùng danh sách tên:

```
SET_REGISTRY_ROOT, SET_SIGNER, SET_THRESHOLD, SET_DELAY, SET_LIMIT,
ADD_SIGNER, REMOVE_SIGNER, SET_GUARDIAN
```

Trong khi contract `ReliefVault.sol:49` định nghĩa `ProposalType`:

```
DISBURSE, SET_REGISTRY_ROOT, ADD_SIGNER, REMOVE_SIGNER,
SET_THRESHOLD_TABLE, SET_LIMITS, SET_GUARDIAN, UNPAUSE, SWEEP
```

**Không khớp:**

| Tên dùng trong alert | Có trong contract? | Tên contract đúng                                |
| -------------------- | ------------------ | ------------------------------------------------ |
| `SET_REGISTRY_ROOT`  | ✅                 | `SET_REGISTRY_ROOT`                              |
| `SET_SIGNER`         | ❌                 | `ADD_SIGNER` / `REMOVE_SIGNER`                   |
| `SET_THRESHOLD`      | ❌                 | `SET_THRESHOLD_TABLE`                            |
| `SET_DELAY`          | ❌                 | không có (delay đi kèm tier/SET_THRESHOLD_TABLE) |
| `SET_LIMIT`          | ❌                 | `SET_LIMITS`                                     |
| `ADD_SIGNER`         | ✅                 | `ADD_SIGNER`                                     |
| `REMOVE_SIGNER`      | ✅                 | `REMOVE_SIGNER`                                  |
| `SET_GUARDIAN`       | ✅                 | `SET_GUARDIAN`                                   |
| `SWEEP`              | ✅ (contract)      | ❌ thiếu trong alert                             |
| `UNPAUSE`            | ✅ (contract)      | ❌ thiếu trong alert                             |

## 2. Tác động

R6 chỉ bắn alert đúng khi proposal là `SET_REGISTRY_ROOT` / `ADD_SIGNER` / `REMOVE_SIGNER` / `SET_GUARDIAN` **và** indexer/API truyền đúng tên chuỗi đó. Các proposal thay đổi quyền lực khác — đặc biệt là `SET_THRESHOLD_TABLE`, `SET_LIMITS`, `SWEEP`, `UNPAUSE` — **không được R6 đánh dấu High**, dù docs/04 IC-5 yêu cầu chúng nằm trong nhóm cần監 sát chặt.

Ngoài ra, `proposals(id)` trên chuỗi trả `pType` làm `uint8` (enum Solidity mã hoá như uint8). Nếu indexer/API truyền giá trị số thay vì tên chuỗi, `setTypes.includes(p.type)` luôn `false` (string vs number) ⇒ R6 không bao giờ bắn.

## 3. Quyết định

**Giữ nguyên cách thiết kế R6 (alert severity High cho mọi SET\_*), nhưng sửa danh sách `setTypes` để khớp chính xác với `ProposalType` của contract**, đồng thời bổ sung `SWEEP` và `UNPAUSE`. Nên truyền cả tên chuỗi và/hoặc giá trị enum số để indexer/API khớp được dù serialization thay đổi.

### Hành động sửa (TODO, chưa áp dụng)

1. Thay `setTypes` trong `alert.service.ts` + `alert.routes.ts` bằng:

```ts
setTypes: [
  "SET_REGISTRY_ROOT",
  "ADD_SIGNER",
  "REMOVE_SIGNER",
  "SET_THRESHOLD_TABLE",
  "SET_LIMITS",
  "SET_GUARDIAN",
  "SWEEP",
  "UNPAUSE",
],
```

2. Thêm unit test: proposal `SET_THRESHOLD_TABLE` / `SET_LIMITS` / `SWEEP` / `UNPAUSE` ⇒ R6 High; tên sai (ví dụ `SET_SIGNER`) ⇒ không bắn R6.
3. Thêm kiểm tra trong `/v1/alerts/evaluate`: nếu `p.type` là số (enum uint8) thì map sang tên qua `ProposalType` trước khi so sánh, hoặc dokument rằng caller phải truyền tên chuỗi.
4. Cập nhật docs/07 §2 ánh xạ IC-5/SR-07 nếu cần ghi rõ tên enum dùng.

## 4. Tham chiếu

- docs/04 §3.2 IC-5, §8 IR-1
- docs/07 §2 threat→test mapping (SR-07), §3 security checklist (replay/domain EIP-712)
- contracts/contracts/core/ReliefVault.sol:49 (enum ProposalType)
- backend/src/modules/alerts/alert.service.ts:83-92, 363-381
- backend/src/modules/alerts/alert.routes.ts:162-171
