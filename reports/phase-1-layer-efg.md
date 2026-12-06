# Báo cáo Phase 1 — Lớp (e), (f), (g): Phân tầng Quorum, Timelock, Hàng đợi & Thực thi

> **Ngày lập báo cáo:** 06/12/2026  
> **Phạm vi:** Kiểm soát hạn mức tầng, thời gian chờ (timelock), đưa vào hàng đợi (`queue`) và thực thi (`execute`).

---

## 1. Nội dung đã thực hiện

- Lập bảng phân tầng hạn mức (`TierLib`):
  - Tầng 1 (≤ 200 triệu VND): Ngưỡng 3/5, thời gian chờ (delay) ngắn.
  - Tầng 2 (≤ 1 tỷ VND): Ngưỡng 4/5, thời gian chờ trung bình.
  - Tầng 3 (> 1 tỷ VND): Ngưỡng 5/5, thời gian chờ dài.
- Xây dựng cơ chế đưa đề xuất đủ điều kiện vào hàng đợi (`queue`) để mở cửa sổ thách thức (Challenge Window).
- Xây dựng hàm thực thi (`execute`) tuân thủ mô hình CEI (Checks-Effects-Interactions) và sinh mã băm biên nhận (`receiptHash`).

## 2. Giải thích chức năng dễ hiểu

- **Phân tầng hạn mức (Quorum):** Khoản tiền càng lớn thì càng đòi hỏi nhiều chữ ký đồng thuận hơn (ví dụ: chi nhỏ 100 triệu chỉ cần 3 người, chi lớn trên 1 tỷ bắt buộc phải có sự đồng thuận tuyệt đối 5/5).
- **Thời gian chờ (Timelock):** Khi đủ chữ ký, tiền chưa được chuyển ngay mà phải nằm trong hàng đợi một khoảng thời gian (delay) nhất định. Đây là "khoảng lặng vàng" để cộng đồng, kiểm toán viên và người giám hộ phát hiện bất thường và kịp thời can thiệp.
- **Thực thi (Execute):** Sau khi hết thời gian chờ và không có tranh chấp, bất kỳ ai cũng có thể gọi thực thi để chuyển tiền đến người nhận, đồng thời ghi lại mã băm biên nhận (`receiptHash`) không thể chối cãi lên blockchain.

## 3. Kết quả kiểm thử

- Chạy lệnh `npm run contracts:test` xác nhận toàn bộ các kịch bản đưa vào hàng đợi, kiểm tra thời gian chờ (`TimelockNotExpired`) và thực thi thành công đều vượt qua kiểm tra.
