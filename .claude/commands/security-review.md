---
description: Review bảo mật theo threat model cho thay đổi hiện tại
argument-hint: [phạm vi: contracts|circuits|backend|web|all]
---

Dùng subagent `security-reviewer` để review phạm vi `$ARGUMENTS` (mặc định: các file thay đổi theo `git diff main...HEAD` hoặc working tree).
Yêu cầu báo cáo: finding theo mức Critical/High/Medium/Low/Info, mỗi finding có: mô tả, threat ID liên quan (IC-_/KC-_/…), PoC hoặc test đề xuất, cách sửa. Kiểm tra checklist ở `docs/07-testing-and-assurance.md#security-checklist`. Nếu có Critical/High: đề xuất patch + test, chờ tôi duyệt.
