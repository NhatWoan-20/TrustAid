# Báo cáo Phase 0 — Khởi tạo Monorepo, Công cụ & Khung CI/CD

> **Ngày lập báo cáo:** 06/12/2026  
> **Phạm vi:** Scaffold monorepo, thiết lập workspace npm, TypeScript strict, ESLint/Prettier, Husky git hooks và Docker infrastructure.

---

## 1. Nội dung đã thực hiện

- Thiết lập cấu trúc **npm Workspaces** đa tầng bao gồm: `contracts/`, `circuits/`, `backend/`, `web/` và `packages/`.
- Cấu hình TypeScript strict mode, ESLint (`@eslint/js`, `typescript-eslint`) và Prettier dùng chung toàn monorepo để đảm bảo chất lượng code đồng nhất.
- Cấu hình **Husky** kết hợp `lint-staged` để tự động chạy kiểm tra linting trước mỗi lần commit (`pre-commit` hook).
- Khởi tạo môi trường Docker (`docker-compose.yml`) cho các dịch vụ phụ trợ cục bộ (PostgreSQL, LocalStack, Redis/pg-boss).

## 2. Giải thích chức năng dễ hiểu

- **Monorepo Workspaces:** Gom toàn bộ các thành phần của dự án (Hợp đồng thông minh, Mạch ZK, Máy chủ Backend, Giao diện Web) vào một kho lưu trữ duy nhất, giúp việc quản lý phụ thuộc (dependencies) và chia sẻ mã nguồn chung (`packages/shared`) trở nên liền mạch, không bị lệch phiên bản.
- **Husky & Lint-staged:** Đóng vai trò như "người gác cổng" tự động kiểm tra lỗi cú pháp và định dạng code ngay trước khi git cho phép lưu lại, ngăn chặn code lỗi hoặc lộn xộn lọt lên kho lưu trữ.
- **Docker Infrastructure:** Chuẩn bị sẵn sàng hạ tầng cơ sở dữ liệu và các dịch vụ giả lập trên Docker để backend và các dịch vụ có thể chạy ổn định ngay trên máy phát triển.

## 3. Kết quả kiểm thử

- Các tập lệnh kiểm tra toàn cục (`npm run lint`, `npm run typecheck`) chạy thành công, không phát hiện lỗi cấu hình workspace.
