---
name: vi-ui-design
description: Quy tắc thiết kế giao diện và nội dung TIẾNG VIỆT cho webapp RFT (minh bạch quyên góp cứu trợ). Dùng mỗi khi tạo/sửa trang, component, màu sắc, typography, chuỗi văn bản, thông báo lỗi, hoặc khi review UI. Chống giao diện "AI mặc định" và lỗi dấu tiếng Việt.
---

# vi-ui-design — dùng KẾT HỢP với skill `frontend-design`

## 0. Trước khi viết UI

1. Đọc `docs/11-design-system.md` (token, font, thuật ngữ). Mọi màu/khoảng cách/font phải lấy từ token, không tự chế.
2. Mỗi trang phải trả lời: _Ai dùng? Họ cần quyết định gì trong 5 giây đầu? Bằng chứng nào (hash, tx, chữ ký) cho thấy dữ liệu đáng tin?_

## 1. Ngôn ngữ (BẮT BUỘC)

- Ngôn ngữ mặc định `vi`. **Không hard-code chuỗi** trong JSX: dùng `next-intl` (`t('proposal.status.queued')`). Khoá theo miền: `common.*`, `proposal.*`, `verify.*`, `admin.*`, `errors.*`.
- Viết `messages/vi.json` TRƯỚC, `en.json` sau (tuỳ chọn). Thiếu khoá = fail CI (`npm -w web run i18n:check`).
- Văn phong: ngắn, rõ, trang trọng vừa phải, xưng "bạn"/không xưng ở nút bấm; động từ đứng đầu nút ("Phê duyệt", "Xác minh chứng từ"). Không dịch máy lủng củng; không trộn Anh–Việt trong cùng câu, trừ thuật ngữ trong bảng mục 6 (kèm chú giải lần đầu).
- Thông báo lỗi: nói chuyện gì xảy ra + cách xử lý ("Không đủ chữ ký: cần thêm 1 phê duyệt trước khi đưa vào hàng đợi.") — không lộ stack/mã nội bộ; hiển thị mã lỗi contract ở dạng chi tiết có thể mở rộng.
- Định dạng: tiền `1.000.000 ₫` (dấu chấm ngăn nghìn, không số thập phân); ngày `dd/MM/yyyy HH:mm` múi giờ `Asia/Ho_Chi_Minh` (kèm `title` hiển thị UTC); số lớn trong Sankey rút gọn "100 tr", "2 tỷ".
- Tìm kiếm/lọc phải chịu được **không dấu** (chuẩn hoá NFD, bỏ dấu, `đ→d`) cho ô tìm kiếm.

## 2. Tiếng Việt kỹ thuật

- Font PHẢI có subset `vietnamese` (kiểm tra bằng chuỗi thử "Ấ Ế Ổ Ữ Ự ặ ầ ễ ở ứ ợ ỵ Đ đ" — không được rơi sang font fallback, không chồng dấu).
- `line-height` thân bài ≥ 1.6 (dấu chồng trên chữ hoa), tiêu đề ≥ 1.25; không dùng `text-transform: uppercase` cho chuỗi dài; không `letter-spacing` dương lớn với chữ có dấu.
- Không cắt chuỗi theo byte/`slice` thô khi truncate: dùng `Intl.Segmenter` hoặc CSS `line-clamp`. Chuỗi so sánh dùng `normalize('NFC')`.
- Độ dài chuỗi tiếng Việt thường dài hơn tiếng Anh ~15–25%: nút/tab/bảng phải co giãn, không cố định width.
- `<html lang="vi">`; `Intl.NumberFormat('vi-VN')`, `Intl.DateTimeFormat('vi-VN')`.

## 3. Chống "giao diện AI mặc định" — CẤM

- Gradient tím–xanh/indigo→purple, nền blob mờ, glassmorphism đại trà.
- Hero "Welcome to…/Chào mừng đến với…" + 3 card icon giống nhau + nút "Bắt đầu ngay".
- Font mặc định Inter/Roboto/system-ui làm _điểm nhấn thương hiệu_; emoji thay icon; card bo tròn 2xl + bóng đổ đồng nhất ở mọi nơi; shadcn mặc định không chỉnh token.
- Số liệu giả "10K+ người dùng", testimonial giả, lorem ipsum, ảnh stock người cười.
- Lưới 3 cột đều tăm tắp cho mọi mục; mọi thứ căn giữa; tiêu đề có gradient chữ.

## 3b. BẮT BUỘC thay vào đó

- Bản sắc riêng theo `docs/11` (tông "sổ cái công khai": giấy ấm, mực đậm, màu nhấn đất nung/xanh rêu; chi tiết mono cho hash).
- **Dữ liệu là nhân vật chính**: bảng sổ cái, timeline trạng thái, thanh quorum "3/5", đồng hồ đếm ngược timelock, chip hash có nút sao chép/xác minh. Mật độ thông tin cao nhưng có phân cấp.
- Mỗi con số quan trọng đi kèm _nguồn kiểm chứng_ (tx/hash/nút "Xác minh trên chuỗi").
- Đủ trạng thái: loading (skeleton đúng hình), rỗng (nói rõ vì sao + việc nên làm), lỗi, ngoại tuyến, đang chờ xác nhận, bị phủ quyết.
- Responsive thật (mobile-first, bảng → thẻ xếp dọc có nhãn), focus ring rõ, tương phản AA, hỗ trợ `prefers-reduced-motion`.
- Chuyển động có mục đích (đếm ngược, trạng thái đổi), tối đa 1–2 điểm nhấn/trang.

## 4. Trang ký (EIP-712) — ngoại lệ về thẩm mỹ

Ưu tiên an toàn hơn đẹp: nền trung tính, không quảng cáo, không animation gây xao nhãng, hiển thị đủ 8 yêu cầu ở `docs/06` mục 2 bằng tiếng Việt rõ nghĩa ("Bạn sắp ký phê duyệt chi 100.000.000 ₫ tới 0x…").

## 5. Quy trình tự kiểm (làm trước khi báo xong một trang)

1. Chạy `npm -w web run i18n:check` và `npm -w web run lint`.
2. Chụp ảnh màn hình (Playwright) ở 375px, 768px, 1280px; xem lại bằng mắt: dấu tiếng Việt, tràn chữ, tương phản.
3. Đối chiếu danh sách CẤM mục 3; nêu ngắn gọn "điểm khác biệt thiết kế" của trang vừa làm.
4. Chạy `/ui-review <route>` nếu là trang chính.

## 6. Bảng thuật ngữ (dùng nhất quán)

Xem `docs/11-design-system.md` mục 5. Không tự đặt từ mới cho cùng một khái niệm.
