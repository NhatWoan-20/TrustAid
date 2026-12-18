# ADR 0006: Thiết kế multi-sig Vault tự viết so với Gnosis Safe

**Status:** Accepted  
**Date:** 2026-12-18  
**Phase:** P1 (Vault & Registry contracts)

## 1. Vấn đề

`ReliefVault` (contracts/contracts/core/ReliefVault.sol) tự triển khai multi-sig: quorum phân tầng (T1/T2/T3), timelock (ETA), guardian veto, signerSetVersion, CEI + ReentrancyGuard, EIP-712 typed data.docs/02 §1 liệt kê các lib hỗ trợ nhưng không nêu lý do chọn thiết kế tự viết thay vì reuse multi-sig battle-tested có sẵn (Gnosis Safe / Zodiac / OpenZeppelin TimelockController).

## 2. Các lựa chọn so sánh

| Tiêu chí                                | ReliefVault (tự viết, đã chọn)                  | Gnosis Safe (GPLv3)               | OpenZeppelin TimelockController | Zodiac (GPLv3)          |
| --------------------------------------- | ----------------------------------------------- | --------------------------------- | ------------------------------- | ----------------------- |
| **License**                             | MIT (OZ 5.x dependencies)                       | GPLv3                             | MIT (OZ)                        | GPLv3                   |
| **Quorum phân tầng theo tier**          | ✅ Tích hợp sẵn (DISBURSE tiering T1/T2/T3)     | ❌ M/N đơn lẫn                    | ❌ Không có                     | ❌ Không có             |
| **Timelock + ETA/queue**                | ✅ Tích hợp trong proposal lifecycle            | ⚠️ Có qua Safe modules (phức tạp) | ✅ Có                           | ✅ Có                   |
| **Guardian veto + emergency remove**    | ✅ GUARDIAN_ROLE + emergencyRemove              | ❌ Không có native                | ❌ Không có                     | ❌ Không có             |
| **SignerSetVersion**                    | ✅ Theo dõi phiên bản tập signer                | ⚠️ Có qua ownership               | ❌ Không có                     | ❌ Không có             |
| **ZK proof tích hợp (eligibility)**     | ✅ Groth16 verifier gọi trực tiếp trong execute | ❌ Không có                       | ❌ Không có                     | ❌ Không có             |
| **Không upgradeable proxy**             | ✅ Khớp spec                                    | ⚠️ Safe thường dùng proxy         | ✅ Không                        | ⚠️ Modules thường proxy |
| **Relayer key chỉ trả gas, không role** | ✅ Đã thiết kế                                  | ⚠️ Relayer có thể mang role       | ✅ Không role                   | ⚠️ Tuỳ module           |
| **Kích thước code review / audit**      | Lớn hơn (tự viết core)                          | Nhỏ hơn (reuse battle-tested)     | Nhỏ hơn                         | Trung bình              |

## 3. Quyết định

**Giữ ReliefVault tự viết**, không migrate sang Gnosis Safe.

**Lý do chính:**

1. Spec chốt **không dùng upgradeable proxy**, trong khi Gnosis Safe/Snapshot/Zodiac kiến trúc mặc định hướng tới proxy + modules — vi phạm spirit spec.
2. Quorum phân tầng theo tier (T1 3/5 1h, T2 4/5 12h, T3 5/5 48h) là yêu cầu cốt lõi của Relief Fund, Gnosis Safe chỉ hỗ trợ M/N đơn lẫn, cần viết custom module phức tạp không bé hơn tự viết Vault.
3. Guardian veto, emergencyRemove, signerSetVersion và Groth16 ZK verify trong execute là logic domain-specific không có trong Safe.
4. Reuse OZ 5.x (AccessControlEnumerable, ReentrancyGuard, Pausable, EIP712, SafeERC20) đã đảm bảo các bản thạch thoại security chuẩn; chỉ core multi-sig là mới viết.

## 4. Trade-offs

- **Lợi ích:** Hoàn toàn khớp spec (không proxy, quorum phân tầng, ZK integrated, guardian veto), kiểm soát hoàn toàn code, không phụ thuộc GPLv3 dependency (tránh viral license ảnh hưởng thương mại hóa sau này).
- **Chi phí:** Core multi-sig tự viết cần audit kỹ hơn, Slither + test coverage ≥90%/85% (đang theo dõi qua ADR 0005 findings), không nhận được bảo mật "battle-tested" của Safe trên mainnet có tiền thật (dự án mô phỏng/testnet, MockVND decimals=0, nên rủi ro thấp).
- **License:** Vault và libs tự viết dùng MIT, khớp với OZ 5.x dependencies; tránh GPLv3 của Safe/Zodiac.

## 5. Tham chiếu

- contracts/contracts/core/ReliefVault.sol (ProposalType enum, execute CEI)
- docs/02-smart-contracts.md §1 (phạm vi contracts)
- OpenZeppelin Contracts 5.x (AccessControlEnumerable, ReentrancyGuard, Pausable, EIP712, SafeERC20)
- Gnosis Safe (GPLv3) — tham khảo thiết kế multi-sig, không adopt do lý do trên
