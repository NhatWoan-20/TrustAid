# Báo cáo Phase 1 — Lớp (d): Đề xuất (Proposals), EIP-712 Typed Data & Chữ ký ngoại tuyến

> **Ngày lập báo cáo:** 06/12/2026  
> **Phạm vi:** Triển khai cơ chế tạo proposal, xác thực EIP-712 và `approveBySig` trong `ReliefVault.sol`.

---

## 1. Nội dung đã thực hiện

- Xây dựng luồng tạo đề xuất (`createProposal`) với mã băm payload (`payloadHash`) và mã băm chứng từ (`evidenceRoot`).
- Tích hợp chuẩn EIP-712 Typed Data cho việc ký thông điệp an toàn trên ví (`approveBySig`).
- Đảm bảo chữ ký gắn chặt vào ngữ cảnh: ID đề xuất, `payloadHash`, `evidenceRoot`, `signerSetVersion`, `deadline`, `chainId` và `address(this)`.

## 2. Giải thích chức năng dễ hiểu

- **Đề xuất (Proposal):** Trước khi bất kỳ khoản tiền nào được chi ra, một đề xuất chi tiết phải được lập ra để mọi người có thể xem xét minh bạch.
- **Chống tấn công Replay (Ký chéo):**
  - Chữ ký phê duyệt cho proposal A **không thể** dùng lại cho proposal B (chống replay chéo proposal).
  - Chữ ký ở mạng testnet **không thể** dùng lại ở mạng mainnet (chống replay chéo chain).
  - Chữ ký ở quỹ từ thiện X **không thể** dùng lại ở quỹ từ thiện Y (chống replay chéo contract).

## 3. Kết quả kiểm thử

- Chạy lệnh `npm run contracts:test` (TestSuite: `LayerB_proposals.test.ts`) kiểm chứng thành công các kịch bản EIP-712 `approveBySig` và ngăn chặn tuyệt đối các trường hợp replay chữ ký.
