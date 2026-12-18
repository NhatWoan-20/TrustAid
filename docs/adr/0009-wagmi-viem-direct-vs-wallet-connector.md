# ADR 0009: Dùng wagmi/viem trực tiếp thay RainbowKit/ConnectKit/Web3Modal

**Status:** Accepted  
**Date:** 2026-12-18  
**Phase:** P4 (Frontend dashboard & web)

## 1. Vấn đề

Frontend web (Next.js 14 App Router) cần kết nối ví, ký EIP-712 typed data (`Approve` trong ReliefVault) và giao tiếp với contract qua viem. docs/06 không nêu lý do chọn wagmi/viem trực tiếp thay các wallet connector phổ biến (RainbowKit, ConnectKit, Web3Modal).

## 2. Các lựa chọn so sánh

| Tiêu chí                     | wagmi + viem trực tiếp (đã chọn)        | RainbowKit                                | ConnectKit                     | Web3Modal                      |
| ---------------------------- | --------------------------------------- | ----------------------------------------- | ------------------------------ | ------------------------------ |
| **License**                  | MIT                                     | MIT                                       | MIT (by Sequence)              | MIT                            |
| **EIP-712 typed data**       | ✅ `viem.signTypedData` đầy đủ nội dung | ✅ (dùng viem bên trong)                  | ✅                             | ✅                             |
| **Anti-blind-signing**       | ✅ Kiểm soát toàn bộ payload hiển thị   | ✅                                        | ✅                             | ✅                             |
| **Custom UI (shadcn/ui)**    | ✅ Dễ tuỳ biến hoàn toàn                | ⚠️ Đính kèm UI modal riêng                | ⚠️ UI modal riêng              | ⚠️ UI modal riêng              |
| **Bundle size**              | Nhỏ (chỉ cần wagmi hooks + viem)        | Vừa (đã bao modal + wagmi)                | Vừa                            | Vừa                            |
| **Multi-chain**              | ✅ qua viem chains                      | ✅                                        | ✅                             | ✅                             |
| **Dependence dịch vụ ngoài** | ❌ Không                                | ⚠️ RainbowKit kết nối WalletConnect cloud | ⚠️ ConnectKit cloud            | ⚠️ Web3Modal cloud             |
| **Tích hợp next-intl (vi)**  | ✅ Komponen tự owns, dịch dễ            | ⚠️ UI modal mặc định tiếng Anh            | ⚠️ UI modal mặc định tiếng Anh | ⚠️ UI modal mặc định tiếng Anh |

## 3. Quyết định

**Dùng wagmi + viem trực tiếp**, không dùng RainbowKit/ConnectKit/Web3Modal.

**Lý do chính:**

1. Spec yêu cầu **mọi chữ ký người dùng dùng EIP-712 typed data hiển thị đầy đủ nội dung** (chống blind-signing), không `personal_sign` — wagmi/viem cho kiểm soát hoàn toàn payload hiển thị trước khi ký.
2. UI toàn bộ tiếng Việt (`<html lang="vi">`, next-intl, shadcn/ui) — dùng connector tự viết giúp không bị gêן bởi modal tiếng Anh cứng nhắc của RainbowKit/ConnectKit/Web3Modal.
3. Dự án mô phỏng/testnet, không cần multi-chain phức tạp hay tích hợp ví custodial ⇒ connector trực tiếp nhẹ hơn, ít dependency cloud.
4. viem đã là dependency của backend (indexer) ⇒ reuse đồng nhất across monorepo, không thêm dependency mới.

## 4. Trade-offs

- **Lợi ích:** Bundle nhỏ, kiểm soát UX tiếng Việt, không phụ thuộc dịch vụ ngoài, khớp quy tắc CLAUDE.md (không thêm dependency nặng không rõ nguồn).
- **Chi phí:** Phải tự xây dựng UI kết nối ví (connect button, account display) thay vì dùng modal sẵn có của connector — nhưng shadcn/ui đã hỗ trợ tốt.

## 5. Tham chiếu

- docs/06-frontend-and-ux.md (EIP-712 anti-blind-signing UX)
- docs/11-design-system.md (UI tiếng Việt, shadcn/ui)
- wagmi + viem — đã sử dụng trong `web/src/lib/wagmi.tsx`
