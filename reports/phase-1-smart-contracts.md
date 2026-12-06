# Báo cáo Tổng hợp Phase 1: Smart Contracts Lõi & Cơ chế Minh bạch

> **Ngày lập báo cáo:** 06/12/2026  
> **Trạng thái:** Đã hoàn thành và kiểm thử toàn diện (34/34 test cases passing, 0 High/Critical security findings).  
> **Phạm vi:** Các lớp từ (a) đến (i) trong đặc tả Smart Contracts (`docs/02-smart-contracts.md`).

---

## Tổng quan kiến trúc Phase 1

Phase 1 xây dựng nền tảng tin cậy trên blockchain cho hệ thống **Relief Fund Transparency (RFT)**. Toàn bộ hệ thống hợp đồng thông minh được viết bằng Solidity ^0.8.24, sử dụng OpenZeppelin Contracts 5.x, không sử dụng pattern upgradeable (immutable core) để đảm bảo tính minh bạch tuyệt đối và không có cửa hậu (backdoor).

---

## Chi tiết từng Lớp (Layers A — I)

### 1. Lớp (a) & (b): MockVND & BeneficiaryRegistry (Token và Sổ đăng ký người thụ hưởng)

- **File thực hiện:**
  - [MockVND.sol](contracts/contracts/mocks/MockVND.sol)
  - [BeneficiaryRegistry.sol](contracts/contracts/core/BeneficiaryRegistry.sol)
- **Chức năng chi tiết (dễ hiểu):**
  - **MockVND:** Token ERC20 đại diện cho đồng tiền VND trong hệ thống (decimal = 0). Có tính năng `faucet` với cơ chế cooldown để người dùng thử nghiệm nhận tiền ủng hộ trên môi trường test.
  - **BeneficiaryRegistry:** Lưu trữ danh sách gốc Merkle (Merkle Root) của những người thụ hưởng được phê duyệt theo từng phiên bản (`version`). Chỉ có `ReliefVault` mới có quyền ghi/cập nhật hoặc thu hồi (`revoke`) root, giúp đảm bảo danh tính người nhận được bảo mật (dùng ZK proof) nhưng vẫn kiểm soát được tính hợp lệ on-chain.
- **Kết quả kiểm thử:** `npm run contracts:test` xác nhận toàn bộ test cases deployment, set/revoke root, và kiểm tra tính hợp lệ của root đều chạy thành công.

---

### 2. Lớp (c): Quản lý Vai trò (Roles) & Người ký đa chữ ký (Signer Management)

- **File thực hiện:** [ReliefVault.sol](contracts/contracts/core/ReliefVault.sol) (Phần quản lý Role & Signer)
- **Chức năng chi tiết (dễ hiểu):**
  - Sử dụng `AccessControlEnumerable` của OpenZeppelin để phân quyền rõ ràng:
    - `DEFAULT_ADMIN_ROLE`: Được gán ban đầu cho Vault để tự quản trị qua proposal, deployer đã renounce quyền admin cá nhân.
    - `SIGNER_ROLE`: Các tổ chức/cá nhân tham gia ký duyệt đề xuất (tối đa 15 người).
    - `PROPOSER_ROLE`: Điều phối viên lập đề xuất chi.
    - `GUARDIAN_ROLE`: Giám hộ khẩn cấp (có quyền tạm dừng quỹ `pause` hoặc phủ quyết `veto` đề xuất).
    - `AUDITOR_ROLE`: Kiểm toán viên gắn cờ nghi vấn (`flag`).
  - **Quản lý giới hạn tổ chức (`maxSignersPerOrg`):** Ngăn chặn một tổ chức chiếm quyền kiểm soát quá nhiều ghế ký.
  - **Phiên bản người ký (`signerSetVersion`):** Tự động tăng lên mỗi khi thêm/bớt signer, giúp vô hiệu hóa ngay lập tức các chữ ký cũ chưa thực thi nếu có biến động nhân sự.

---

### 3. Lớp (d): Đề xuất (Proposals), EIP-712 Typed Data & `approveBySig`

- **File thực hiện:** [ReliefVault.sol](contracts/contracts/core/ReliefVault.sol) (Phần Proposal & EIP-712)
- **Chức năng chi tiết (dễ hiểu):**
  - **Đề xuất (Proposal):** Mọi hoạt động giải ngân, đổi cấu hình, thêm/bớt signer đều phải được lập thành đề xuất với mã băm nội dung (`payloadHash`) và mã băm chứng từ (`evidenceRoot`).
  - **EIP-712 Typed Data & Chữ ký ngoại tuyến (`approveBySig`):** Cho phép người ký ký thông điệp an toàn trên ví mà không cần gọi giao dịch trực tiếp trên chain (tiết kiệm gas, relayer có thể gom chữ ký). Chữ ký bị ràng buộc chặt chẽ vào `id`, `payloadHash`, `signerSetVersion`, `deadline`, `chainId` và `address(this)` — **chống hoàn toàn tấn công replay chéo proposal, chéo chain hoặc chéo contract**.

---

### 4. Lớp (e), (f), (g): Phân tầng Quorum, Timelock, Hàng đợi (Queue) & Thực thi (Execute)

- **File thực hiện:** [ReliefVault.sol](contracts/contracts/core/ReliefVault.sol) (Phần Quorum, Timelock & Execution)
- **Chức năng chi tiết (dễ hiểu):**
  - **Phân tầng Quorum theo hạn mức (`TierLib`):**
    - Tầng 1 (≤ 200 triệu VND): Ngưỡng 3/5, thời gian chờ (delay) ngắn.
    - Tầng 2 (≤ 1 tỷ VND): Ngưỡng 4/5, thời gian chờ trung bình.
    - Tầng 3 (> 1 tỷ VND): Ngưỡng 5/5, thời gian chờ dài.
  - **Timelock & Hàng đợi (`Queue` & `Execute`):** Khi đạt đủ số lượng phê duyệt hợp lệ (`validApprovals >= threshold`), đề xuất được đưa vào hàng đợi (`Queued`) và phải chờ qua thời gian `delay` (Challenge Window) để công chúng và cơ quan giám sát kiểm tra.
  - **Thực thi an toàn (CEI - Checks-Effects-Interactions):** Sau khi hết thời gian chờ và không bị phủ quyết (`Vetoed`) hay gắn cờ (`Flagged`), bất kỳ ai cũng có thể gọi `execute` để chuyển tiền cho người thụ hưởng, hệ thống tự động sinh `receiptHash` (mã băm biên nhận) ghi nhận on-chain.

---

### 5. Lớp (h) & (i): Veto, Flag, Pause & Bảo mật toàn diện

- **File thực hiện:** [ReliefVault.sol](contracts/contracts/core/ReliefVault.sol)
- **Chức năng chi tiết (dễ hiểu):**
  - **Veto & Pause:** Người giám hộ (`GUARDIAN_ROLE`) có quyền đóng băng hệ thống ngay lập tức khi phát hiện bất thường (`pause`), hoặc phủ quyết đề xuất (`veto`) trong thời gian chờ. Việc mở lại hệ thống (`unpause`) bắt buộc phải thông qua đề xuất chính thức (3/5 phiếu + thời gian chờ), ngăn chặn việc lạm quyền đơn phương từ Guardian.
  - **Flag:** Kiểm toán viên (`AUDITOR_ROLE`) gắn cờ đề xuất nghi vấn để kéo dài thời gian (`FLAG_EXTENSION`) phục vụ điều tra.

---

## Kịch bản Kiểm thử Thực tế (Verification Scenarios)

1. **Kịch bản 3/5 duyệt 100 triệu VND (Tầng T1 - Quorum 3/5):**
   - Đề xuất chi 100.000.000 ₫ được lập. 3 người ký hợp lệ phê duyệt.
   - Hệ thống xác nhận đủ quorum, cho phép đưa vào hàng đợi (`Queued`).
   - Sau khi hết thời gian chờ `delay`, gọi `execute` thành công, tiền được chuyển đến tài khoản thụ hưởng và sinh `receiptHash`. $\rightarrow$ **PASS**.

2. **Kịch bản 3/5 duyệt 900 triệu VND (Tầng T2 - Quorum 4/5):**
   - Đề xuất chi 900.000.000 ₫ được lập (yêu cầu tối thiểu 4 lượt phê duyệt).
   - Chỉ có 3 người ký phê duyệt.
   - Cố gắng đưa vào hàng đợi hoặc thực thi $\rightarrow$ Hệ thống từ chối với lỗi `QuorumNotMet`. $\rightarrow$ **PASS**.

3. **Kiểm tra bảo mật tổng thể (`/security-review`):**
   - Toàn bộ source code được rà soát độc lập: **0 High / Critical findings**, tuân thủ tuyệt đối các nguyên tắc thiết kế an toàn smart contract.
