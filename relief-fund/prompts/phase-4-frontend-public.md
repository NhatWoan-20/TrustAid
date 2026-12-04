# Phase 4 — Frontend công khai

**Đọc:** docs/06 (mục 1 phần công khai, 3, 5), docs/05 mục 2 (public API).
**Nhiệm vụ**

1. Layout, theme, next-intl (vi/en), `AmountVND`, `AddressChip`, `ChainStatus`, skeleton/empty/error.
2. Trang `/`, `/campaigns/[id]`, `/proposals`, `/proposals/[id]` (timeline state machine, approvals theo tổ chức, evidence, ZK, receipt) — số liệu quan trọng có nút "Verify on-chain" (viem `readContract`).
3. `/donate` (faucet demo → approve → donate; tuỳ chọn ẩn danh + tải file `donorSecret`) và `/receipt`.
4. `/verify`: HashDropzone (sha256/keccak trong browser), ProofVerifier (snarkjs vkey), ReceiptRecompute.
5. `/registry`, `/transparency`, `/security` (đọc tham số tier/delay/limits trực tiếp từ contract).
6. CSP chặt, SRI, a11y (axe) cho các trang chính.
   **Acceptance:** Playwright: xem proposal executed, verify hash (đúng/sai 1 byte), verify proof; không có PII trên mọi trang (canary); Lighthouse a11y ≥ 90; hoạt động ở viewport mobile.

**Giao diện & ngôn ngữ (bắt buộc):** dùng skill `frontend-design` + `vi-ui-design`, đọc `docs/11-design-system.md`; toàn bộ chuỗi tiếng Việt qua next-intl (`messages/vi.json` trước); chốt token/font/component mẫu (`/dev/typography`, `/dev/components`) _trước_ khi làm trang; mỗi trang xong chạy `/ui-review <route>` và `npm -w web run i18n:check`.
