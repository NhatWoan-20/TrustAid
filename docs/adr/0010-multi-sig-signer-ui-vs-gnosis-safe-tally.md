# ADR 0010: Tham khảo Gnosis Safe UI / Tally cho UX wizard ký multi-sig

**Status:** Accepted  
**Date:** 2026-12-18  
**Phase:** P5 (Admin console / dashboard admin)

## 1. Vấn đề

Admin console cần UX wizard cho người dùng tạo proposal, xem danh sách signer đã ký, thực hiện multi-sig approve/revoke, và execute sau timelock. docs/06 triển khai theo spec nhưng không ghi nguồn tham khảo UX cho multi-sig signer flow.

## 2. Các lựa chọn tham khảo

| Dự án tham khảo | License | Đặc điểm liên quan                                                                           |
| --------------- | ------- | -------------------------------------------------------------------------------------------- |
| Gnosis Safe UI  | GPLv3   | Wizard tạo tx, danh sách signer đã ký/chưa ký, threshold hiển thị, execute sau khi đủ quorum |
| Tally           | AGPLv3  | DAO proposal UI, delegate voting, timeline status (pending/queued/executed)                  |
| Snapshot        | MIT     | Off-chain voting, không liên quan trực tiếp multi-sig on-chain                               |

## 3. Quyết định

**Tham khảo Gnosis Safe UI và Tally cho UX wizard ký multi-sig** (không adopt code, chỉ tham khảo thiết kế giao diện):

- Hiển thị danh sách signer, trạng thái đã ký/chưa ký của từng proposal.
- Hiển thị threshold yêu cầu (3/5, 4/5, 5/5 theo tier) và số đã ký hiện tại.
- Timeline trạng thái proposal: Pending → Queued → Executed (hoặc Cancelled/Vetoed/Expired).
- Nút "Ký" (sign) hiện rõ nội dung EIP-712 đầy đủ trước khi ký (chống blind-signing).
- Hiển thị ETA/timelock countdown trước khi execute.

**Không adopt code Gnosis Safe/Tally** do license GPLv3/AGPLv3 và kiến trúc không khớp spec (không upgradeable proxy, quorum phân tầng theo tier).

## 4. Trade-offs

- **Lợi ích:** UX quen thuộc với người dùng đã từng dùng Safe/Tally, giảm摩擦 khi ký multi-sig.
- **Chi phí:** Phải tự triển khai giao diện theo shadcn/ui + next-intl (tiếng Việt), không copy trực tiếp.

## 5. Tham chiếu

- docs/06-frontend-and-ux.md (routes admin, EIP-712 UX)
- docs/11-design-system.md (thuật ngữ tiếng Việt, danh sách CÁM kiểu AI mặc định)
- Gnosis Safe UI (GPLv3) — tham khảo UX, không adopt code
- Tally (AGPLv3) — tham khảo timeline status, không adopt code
