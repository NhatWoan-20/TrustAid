# Báo cáo Phase 3 — Backend & Dịch vụ Dữ liệu (Backend & Data Services)

> **Ngày lập báo cáo:** 06/12/2026  
> **Phạm vi:** Xây dựng Fastify API server, Prisma schema, Viem Indexer, SIWE Authentication, mã hóa PII chuẩn AES-256-GCM, ZK Prover worker và Audit-log hash chain.

---

## 1. Nội dung đã thực hiện

- **Cơ sở dữ liệu & Prisma (`backend/prisma/schema.prisma`):** Xây dựng schema đầy đủ quản lý Chiến dịch (Campaign), Đơn ủng hộ (Donation), Đề xuất (Proposal), Phê duyệt (Approval), Người thụ hưởng mã hóa (Beneficiary), Nhật ký kiểm toán (AuditLog) và Cảnh báo (Alert).
- **Xác thực SIWE (`backend/src/lib/auth.ts`):** Tích hợp chuẩn EIP-4361 (Sign-In with Ethereum) với kiểm tra khắt khe về nonce, domain, chainId và thời hạn hết hạn.
- **Mã hóa PII bảo mật (`backend/src/lib/crypto.ts`):** Áp dụng mô hình **Envelope Encryption** với AES-256-GCM (khóa DEK được bọc bằng KEK) để mã hóa toàn bộ thông tin cá nhân nhạy cảm (CCCD, họ tên, số điện thoại) của người thụ hưởng.
- **Merkle Tree & ZK Prover Worker (`backend/src/lib/merkle.ts`, `backend/src/modules/prover/worker.ts`):** Tích hợp thư viện `circomlibjs` (Poseidon hash) để dựng cây Merkle và tạo bằng chứng không tiết lộ thông tin (Groth16 proof) trong môi trường worker cô lập.
- **Viem Indexer & Reorg Guard (`backend/src/jobs/indexer.ts`):** Lắng nghe sự kiện từ blockchain theo thời gian thực một cách idempotent (`txHash-logIndex`) kèm theo cơ chế phòng chống reorg (Reorg Guard).
- **Audit-log Hash-chain (`backend/src/modules/audit/chain.ts`):** Xây dựng chuỗi băm SHA-256 liên kết từng sự kiện thao tác nhạy cảm, đảm bảo nhật ký kiểm toán không thể bị chỉnh sửa âm thầm.

## 2. Giải thích chức năng dễ hiểu

- **SIWE Auth:** Cho phép người quản trị đăng nhập bằng ví Ethereum cá nhân một cách an toàn mà không cần lộ mật khẩu truyền thống.
- **Envelope Encryption (Mã hóa PII):** Thông tin cá nhân của người nhận cứu trợ (như CCCD, họ tên) được mã hóa cực kỳ an toàn. Ngay cả khi cơ sở dữ liệu bị lộ, kẻ tấn công cũng không thể đọc được nếu không có khóa giải mã (KEK/DEK), bảo vệ tuyệt đối quyền riêng tư theo chuẩn GDPR/pháp luật.
- **Viem Indexer:** Đóng vai trò là "cầu nối thông minh" đọc tự động các sự kiện diễn ra trên Smart Contract và đồng bộ vào cơ sở dữ liệu PostgreSQL để website hiển thị cho công chúng với tốc độ cực nhanh.
- **Audit-log Hash-chain:** Giống như cuốn sổ nhật ký được niêm phong bằng các con dấu mật mã liên tục. Nếu một dòng nhật ký bị sửa đổi dù chỉ một ký tự, toàn bộ chuỗi băm phía sau sẽ bị lệch và bị phát hiện ngay lập tức.

## 3. Kết quả kiểm thử

- Chạy lệnh `npm -w backend run test` xác nhận toàn bộ các bài kiểm thử đơn vị và tích hợp cho mã hóa, Merkle tree và SIWE auth đều vượt qua thành công (100% Pass).
