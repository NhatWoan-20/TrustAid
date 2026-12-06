# Báo cáo Phase 1 — Lớp (c): Quản lý Vai trò (Roles) & Người ký đa chữ ký (Signer Management)

> **Ngày lập báo cáo:** 06/12/2026  
> **Phạm vi:** Triển khai và kiểm thử AccessControlEnumerable, phân quyền và giới hạn tổ chức trong `ReliefVault.sol`.

---

## 1. Nội dung đã thực hiện

- Cấu hình hệ thống phân quyền chi tiết dựa trên OpenZeppelin `AccessControlEnumerable`:
  - `DEFAULT_ADMIN_ROLE`: Quyền quản trị tối cao, được gán ban đầu cho Vault để tự quản trị thông qua cơ chế đề xuất (proposal), deployer đã renounce quyền cá nhân.
  - `SIGNER_ROLE`: Các thành viên ban điều hành tham gia ký duyệt đề xuất (tối đa 15 người).
  - `PROPOSER_ROLE`: Điều phối viên lập đề xuất chi.
  - `GUARDIAN_ROLE`: Giám hộ khẩn cấp (có quyền tạm dừng quỹ `pause` hoặc phủ quyết `veto`).
  - `AUDITOR_ROLE`: Kiểm toán viên gắn cờ nghi vấn (`flag`).
- Thiết lập giới hạn tổ chức (`maxSignersPerOrg`) để tránh tình trạng một tổ chức độc quyền chiếm đa số ghế ký.
- Cơ chế `signerSetVersion` tự động tăng lên mỗi khi thêm/bớt signer để vô hiệu hóa ngay lập tức các chữ ký cũ chưa thực thi.

## 2. Giải thích chức năng dễ hiểu

- **Hệ thống đa chữ ký (Multi-sig):** Không một cá nhân nào có thể tự ý rút tiền từ quỹ. Mọi hành động nhạy cảm đều cần sự đồng thuận của nhiều người ký thuộc các tổ chức khác nhau.
- **Bảo mật nhân sự:** Khi có thành viên rời đi hoặc thay đổi, việc tăng `signerSetVersion` đảm bảo mọi chữ ký được cấp trước đó của họ bị mất hiệu lực hoàn toàn, ngăn chặn việc tái sử dụng chữ ký cũ.

## 3. Kết quả kiểm thử

- Chạy lệnh `npm run contracts:test` (TestSuite: `LayerA_roles.test.ts`) xác nhận việc gán vai trò, kiểm tra giới hạn tổ chức, thêm/bớt signer và kiểm tra số lượng signer tối thiểu đều hoạt động chính xác.
