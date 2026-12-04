# Phase 5 — Admin / Signer console

**Đọc:** docs/06 mục 1 (admin), **mục 2 (UX chống blind-signing)**, docs/02 mục 5, docs/04 (IC-9, KC-8).
**Nhiệm vụ**

1. SIWE login (wagmi) + hiển thị role đọc từ contract.
2. Wizard `/admin/proposals/new`: loại → dữ liệu → upload chứng từ → tạo proof (tiến trình) → **TypedDataReview** → gửi tx `createProposal`.
3. `/admin/signing`: hàng chờ; màn hình xác nhận EIP-712 đủ 8 yêu cầu ở docs/06 mục 2 (tự tính lại `payloadHash` từ chain, chặn nếu lệch; checklist; khoá nút 3s); lưu chữ ký → relay `approveBySig`; hỗ trợ approve on-chain trực tiếp.
4. Guardian: Pause/Veto; Auditor: Flag + yêu cầu reveal (selective disclosure) có ghi log.
5. `/admin/beneficiaries`: import CSV (mask PII, không hiển thị lại đầy đủ), dựng registry, tạo proposal SET_REGISTRY_ROOT.
6. `scripts/verify-proposal.ts` (CLI độc lập UI).
   **Acceptance:** e2e kịch bản S1 (3/5, 100tr) chạy tự động từ UI; test `typed_data_review_shows_all_fields`; payload bị API sửa ⇒ UI chặn ký; `/security-review web`.

**Giao diện & ngôn ngữ (bắt buộc):** dùng skill `frontend-design` + `vi-ui-design`, đọc `docs/11-design-system.md`; toàn bộ chuỗi tiếng Việt qua next-intl (`messages/vi.json` trước); chốt token/font/component mẫu (`/dev/typography`, `/dev/components`) _trước_ khi làm trang; mỗi trang xong chạy `/ui-review <route>` và `npm -w web run i18n:check`.
