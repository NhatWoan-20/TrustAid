# 11 — Design System & Tiếng Việt

> Mục tiêu: giao diện **có bản sắc riêng**, không giống mẫu "AI mặc định"; **toàn bộ tiếng Việt chuẩn**. Dùng cùng skill `.claude/skills/vi-ui-design` và plugin `frontend-design`.

## 1. Định hướng thẩm mỹ: "Sổ cái công khai"

Cảm giác: _sổ sách minh bạch, đáng tin, ấm áp_ — không phải fintech neon, không phải crypto tím. Gợi ý: giấy in ấm + mực đậm, đường kẻ mảnh như sổ kế toán, con dấu/tem xác minh, chữ mono cho hash. Màu nhấn đất nung (gợi phù sa, mái ngói) và xanh rêu (an toàn/đã xác minh); đỏ gạch cho cảnh báo/phủ quyết.

## 2. Token (đặt trong `web/styles/tokens.css`, ánh xạ vào Tailwind theme)

| Token                                                                                                           | Sáng    | Tối     | Dùng cho              |
| --------------------------------------------------------------------------------------------------------------- | ------- | ------- | --------------------- |
| `--paper`                                                                                                       | #FAF7F2 | #14130F | nền trang             |
| `--surface`                                                                                                     | #FFFFFF | #1C1A15 | bảng/thẻ              |
| `--ink`                                                                                                         | #1B1A17 | #EDE8DD | chữ chính             |
| `--ink-muted`                                                                                                   | #5E5A50 | #A39D8E | chữ phụ (đạt AA)      |
| `--rule`                                                                                                        | #D9D2C3 | #36322A | đường kẻ              |
| `--accent` (đất nung)                                                                                           | #B4532A | #E07B4F | hành động chính       |
| `--verified` (xanh rêu)                                                                                         | #2F6B4F | #5DB48A | đã xác minh/đủ quorum |
| `--warn`                                                                                                        | #9A6B00 | #E0B04A | đang chờ/cảnh báo nhẹ |
| `--danger` (đỏ gạch)                                                                                            | #A32D2D | #E5736F | phủ quyết/lỗi         |
| Tỷ lệ tương phản chữ/nền ≥ 4.5:1 (kiểm bằng script). Mặc định theo `prefers-color-scheme`, có nút chuyển.       |
| _(Đây là gợi ý khởi điểm; Claude Code được phép tinh chỉnh nhưng phải giữ tinh thần và ghi ADR nếu đổi hướng.)_ |

## 3. Typography (phải có subset `vietnamese`)

- Tiêu đề: một font serif có chữ Việt đầy đủ (vd **Newsreader** hoặc **Source Serif 4**) — tạo chất "sổ sách".
- Thân bài/UI: **Be Vietnam Pro** (thiết kế cho tiếng Việt) hoặc **Noto Sans**.
- Hash/địa chỉ/số liệu kỹ thuật: **JetBrains Mono** hoặc **IBM Plex Mono**; rút gọn `0x12ab…9fE0`, luôn có nút sao chép.
- Tải qua `next/font` (self-host, `subsets: ['latin','vietnamese']`, `display: swap`) — **không** nạp từ CDN (CSP, riêng tư).
- Thang cỡ: 12/14/16/18/22/28/36; thân bài 16px, line-height 1.6; số dùng `font-variant-numeric: tabular-nums`.
- Bài kiểm font: trang `/dev/typography` hiển thị "Ấ Ế Ổ Ữ Ự ặ ầ ễ ở ứ ợ ỵ Đ đ" ở mọi cỡ/độ đậm (ẩn ở production).

## 4. Layout & thành phần đặc trưng

- Khung 12 cột bất đối xứng (cột chính + cột "bằng chứng" bên phải ở desktop; xếp dọc ở mobile). Tránh lưới 3 thẻ đều nhau.
- **LedgerTable**: dòng kẻ mảnh, cột số căn phải, hàng hover đánh dấu, hàng có chip trạng thái.
- **QuorumMeter**: thanh phân đoạn 3/5 với avatar tổ chức; phân đoạn đã ký tô `--verified`.
- **TimelockCountdown**: đồng hồ lớn dạng mono + dòng "Còn X phút để phản đối".
- **HashChip**: mono, sao chép, "Xác minh" mở `/verify` với tham số.
- **StampBadge**: tem tròn "ĐÃ XÁC MINH TRÊN CHUỖI" (SVG), chỉ hiện khi đã verify thật.
- **ProposalTimeline**: dọc, mốc trạng thái, thời gian tương đối + tuyệt đối.
- Bo góc nhỏ (4–6px), bóng đổ gần như không (dùng đường kẻ), icon nét đơn (lucide) cỡ nhất quán.
- Chuyển động: đếm ngược, đổi trạng thái; tôn trọng `prefers-reduced-motion`.

## 5. Thuật ngữ chuẩn (dùng nhất quán trong UI/tài liệu)

| Anh                         | Tiếng Việt trong UI                     | Ghi chú                                 |
| --------------------------- | --------------------------------------- | --------------------------------------- |
| Multi-sig vault             | Ví quỹ đa chữ ký                        |                                         |
| Proposal                    | Đề xuất chi / Đề xuất                   | loại: chi, đổi danh sách, đổi người ký… |
| Approve / Approval          | Phê duyệt / Lượt phê duyệt              |                                         |
| Quorum / Threshold          | Ngưỡng phê duyệt (vd 3/5)               |                                         |
| Signer                      | Người ký                                | thuộc "tổ chức"                         |
| Proposer / Operator         | Người lập đề xuất / Điều phối viên      |                                         |
| Guardian                    | Người giám hộ khẩn cấp                  | chỉ tạm dừng/phủ quyết                  |
| Auditor                     | Kiểm toán viên                          |                                         |
| Veto                        | Phủ quyết                               |                                         |
| Flag                        | Gắn cờ nghi vấn                         |                                         |
| Pause                       | Tạm dừng quỹ                            |                                         |
| Timelock / Challenge window | Thời gian chờ / Cửa sổ phản đối         |                                         |
| Queue / Queued              | Đưa vào hàng đợi / Đang chờ thực thi    |                                         |
| Execute / Executed          | Thực thi / Đã giải ngân                 |                                         |
| Cancelled / Expired         | Đã huỷ / Đã hết hạn                     |                                         |
| Campaign                    | Đợt vận động / Chiến dịch cứu trợ       |                                         |
| Donor / Donation            | Nhà tài trợ / Khoản ủng hộ              |                                         |
| Beneficiary                 | Người thụ hưởng                         | không dùng "nạn nhân"                   |
| Registry                    | Danh sách người thụ hưởng được duyệt    |                                         |
| Evidence / Receipt hash     | Chứng từ / Mã băm biên nhận             |                                         |
| Evidence root               | Mã băm gốc của bộ chứng từ              |                                         |
| Nullifier                   | Mã chống chi trùng                      |                                         |
| Zero-knowledge proof        | Bằng chứng không tiết lộ thông tin (ZK) | giải thích 1 câu ở lần đầu              |
| Selective disclosure        | Tiết lộ có chọn lọc                     |                                         |
| Audit log                   | Nhật ký kiểm toán                       |                                         |
| Anchor                      | Neo lên chuỗi                           |                                         |
| Verify on-chain             | Xác minh trên chuỗi                     |                                         |
| Relayer                     | Bộ chuyển tiếp giao dịch                | chỉ trả phí gas                         |
| Gas                         | Phí giao dịch (gas)                     |                                         |
| Simulated / MockVND         | (Mô phỏng) VND                          | luôn hiện nhãn "MÔ PHỎNG"               |

## 6. Mẫu chuỗi (vi) — dùng làm chuẩn giọng văn

- Trạng thái: `Chờ phê duyệt` · `Đang chờ thực thi (còn 00:42)` · `Đã giải ngân` · `Bị phủ quyết` · `Đã hết hạn`.
- Banner mô phỏng: "Hệ thống chạy chế độ **mô phỏng** — không có tiền thật."
- Ký: "Bạn sắp phê duyệt chi **100.000.000 ₫** tới `0x12ab…9fE0`. Hành động này chưa chuyển tiền; khoản chi chỉ được thực thi sau khi đủ 3/5 phê duyệt và hết thời gian chờ."
- Riêng tư: "Danh tính người thụ hưởng **không** được công khai. Hệ thống chỉ công bố mã băm và bằng chứng ZK."
- Lỗi quorum: "Chưa đủ phê duyệt: cần thêm {n} lượt trước khi đưa vào hàng đợi."
- Xác minh: "Mã băm tệp **khớp** với chứng từ #{i} đã neo trong đề xuất #{id}." / "Mã băm **không khớp** — tệp có thể đã bị chỉnh sửa."
- Rỗng: "Chưa có đề xuất nào. Khi điều phối viên lập đề xuất chi, nó sẽ hiện ở đây."

## 7. Kiểm thử giao diện

Playwright chụp ảnh 375/768/1280 cho các trang chính (visual regression), kiểm: không tràn chữ, dấu không chồng, không còn chuỗi tiếng Anh ngoài danh sách cho phép (`scripts/check-vi-strings.ts`), axe a11y, `lang="vi"`.
