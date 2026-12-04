---
description: Nạp và thực hiện một phase theo prompts/phase-N-*.md
argument-hint: <số phase 0-7>
---

Bạn đang thực hiện **Phase $ARGUMENTS** của dự án RFT.

1. Đọc `CLAUDE.md`, `docs/09-roadmap.md`, và file `prompts/phase-$ARGUMENTS-*.md`; đọc các docs mà phase đó tham chiếu.
2. Nếu phase đụng contracts/crypto/PII/auth: đọc thêm `docs/04-threat-model.md`.
3. **Vào chế độ lập kế hoạch**: liệt kê file sẽ tạo/sửa, thứ tự TDD, rủi ro, câu hỏi còn mở. Chờ tôi xác nhận.
4. Sau khi xác nhận: viết test theo acceptance criteria trước, rồi implement. Chạy `npm run lint && npm run typecheck` và test liên quan sau mỗi bước nhỏ.
5. Cuối phase: tick checklist trong `docs/09-roadmap.md`, tóm tắt thay đổi, nêu các điểm lệch spec (nếu có → tạo `docs/adr/NNNN-*.md`).
