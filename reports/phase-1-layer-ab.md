# Báo cáo Phase 1 — Lớp (a) & (b): MockVND & BeneficiaryRegistry

> **Ngày lập báo cáo:** 06/12/2026  
> **Phạm vi:** Triển khai và kiểm thử token `MockVND.sol` và sổ đăng ký người thụ hưởng `BeneficiaryRegistry.sol`.

---

## 1. Nội dung đã thực hiện

- Xây dựng hợp đồng `MockVND.sol`: Token ERC20 chuẩn với `decimals = 0` (phù hợp với đơn vị tiền tệ VND), tích hợp cơ chế `faucet()` có cooldown chống lạm dụng và hàm `testMint()` cho phép chủ sở hữu đúc token phục vụ kiểm thử cục bộ.
- Xây dựng hợp đồng `BeneficiaryRegistry.sol`: Quản lý lưu trữ danh sách gốc Merkle (Merkle Root) theo từng phiên bản `rootVersion`. Chỉ có địa chỉ được cấp quyền (`vault`) mới được phép thiết lập (`setRegistryRoot`) hoặc thu hồi (`revokeRegistryRoot`) root.

## 2. Giải thích chức năng dễ hiểu

- **MockVND:** Đóng vai trò là "tiền tệ mô phỏng" trong hệ thống quỹ cứu trợ, giúp các nhà hảo tâm quyên góp và hệ thống giải ngân mà không cần dùng tiền thật.
- **BeneficiaryRegistry:** Giống như một cuốn sổ cái công khai chứa danh hiệu chính thức của những người đủ điều kiện nhận cứu trợ. Do tính nhạy cảm về PII (thông tin cá nhân), danh tính người nhận được mã hóa thành cây Merkle off-chain, trên chain chỉ lưu Merkle Root. `BeneficiaryRegistry` đảm bảo root này được xác thực và không bị giả mạo.

## 3. Kết quả kiểm thử

- Chạy lệnh `npm run contracts:test` xác nhận toàn bộ test cases cho `BeneficiaryRegistry` và `MockVND` đều vượt qua thành công (100% Pass).
