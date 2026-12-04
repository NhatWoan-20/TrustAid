# Phase 6 — Threat model thực nghiệm & hardening

**Đọc:** docs/04 (toàn bộ), docs/07 mục 2–3, docs/06 mục 4, docs/05 mục 7.
**Nhiệm vụ**

1. Anomaly engine R1–R9 (cấu hình YAML) + kênh Telegram/webhook + trang `/admin/alerts` (ack).
2. Attack Lab: `scripts/attack-lab.ts` + `/lab` chạy L1–L10; mỗi kịch bản xuất báo cáo "control nào chặn, ở bước nào, event/error gì".
3. `scripts/check-threat-map.ts`: đọc bảng docs/07 mục 2, xác nhận mọi test tên tồn tại & pass; đưa vào CI.
4. Hardening: rà soát toàn bộ checklist docs/07 mục 3; CSP/headers; rate-limit; dependency audit; sửa mọi High+.
5. Tabletop IR-1 (ghi kết quả `docs/adr/0004-ir1-tabletop.md`): mô phỏng ≥M khoá lộ — đo thời gian từ alert → veto → rotate.
6. Cập nhật `docs/04` mục Residual risks bằng số liệu thực (thiệt hại tối đa đo được theo limit).
   **Acceptance:** L1–L10 xanh; threat-map script xanh; báo cáo security-review không còn High+; ADR tabletop hoàn tất.
