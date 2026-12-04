---
description: Quét chuỗi hard-code và đồng bộ messages/vi.json
---

Quét `web/` tìm chuỗi hiển thị hard-code (JSX text, `placeholder`, `aria-label`, `title`, toast, lỗi). Chuyển sang `next-intl` với khoá theo miền, viết `messages/vi.json` trước (đúng thuật ngữ `docs/11` mục 5), rồi tạo `en.json` tương ứng (nếu cần). Chạy `npm -w web run i18n:check`. Báo cáo số chuỗi đã chuyển và các chuỗi cần tôi xác nhận nghĩa.
