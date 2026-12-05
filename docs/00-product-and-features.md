# 00 — Sản phẩm, phạm vi & danh mục tính năng

## 1. Vấn đề

Quyên góp cứu trợ thiên tai thường thiếu niềm tin: người ủng hộ không biết tiền đi đâu; quỹ khó chứng minh mình không chi sai; nhưng công khai danh tính người nhận (CCCD, địa chỉ, hoàn cảnh) lại xâm phạm riêng tư và có thể gây hại.

**Mục tiêu:** _công khai dòng tiền và chứng từ (dưới dạng hash), bảo vệ danh tính, chống thông đồng nội bộ và lộ khoá._

## 2. Nguyên tắc thiết kế

1. **Minh bạch dòng tiền – riêng tư danh tính**: on-chain chỉ có số tiền, địa chỉ ví, hash/commitment; PII off-chain, mã hoá.
2. **Không tin một cá nhân đơn lẻ**: mọi khoản chi cần quorum M/N từ các tổ chức khác nhau (separation of duties).
3. **Chậm có chủ đích**: timelock + cửa sổ phản đối để phát hiện và chặn sớm.
4. **Trung thực về giới hạn**: hash chứng từ chứng minh _tồn tại & không bị sửa_, không chứng minh _thật_. Hệ thống giảm rủi ro, không loại bỏ (xem `04-threat-model.md`, mục Residual risks).
5. **Mọi người đều tự kiểm chứng được**: verifier hash/proof/receipt chạy ngay trong trình duyệt.

## 3. Persona

| Persona                                     | Vai trò hệ thống                                                | Nhu cầu chính                                                   |
| ------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------- |
| Nhà tài trợ (Donor)                         | Donate, nhận biên nhận                                          | Thấy tiền đi đâu; (tuỳ chọn) ẩn danh; biên nhận/chứng nhận thuế |
| Người dân/quan sát                          | Chỉ đọc dashboard                                               | Kiểm chứng độc lập, không cần ví                                |
| Operator/Proposer                           | Lập proposal chi, upload chứng từ, quản lý danh sách người nhận | Quy trình rõ, công cụ import/hash/proof                         |
| Signer (thành viên ví đa chữ ký, 5 tổ chức) | Duyệt/từ chối proposal                                          | Thấy rõ _chính xác_ mình ký gì                                  |
| Guardian                                    | Pause / veto trong cửa sổ phản đối (không động được tiền)       | Phanh khẩn cấp                                                  |
| Auditor                                     | Flag, giải mã có kiểm soát (selective disclosure)               | Kiểm toán mẫu không cần lộ toàn bộ dữ liệu                      |
| Người nhận (Beneficiary)                    | Tự kiểm tra mình có trong danh sách & đã được chi               | Quyền riêng tư, khiếu nại                                       |

## 4. Phạm vi

**In-scope (MVP):** MockVND, ví quỹ multi-sig, proposal + quorum phân tầng + timelock, receipt hash, public dashboard, registry người nhận (Merkle) + ZKP "khoản chi thuộc danh sách được duyệt", threat model + attack demos.
**Out-of-scope:** tiền thật/ngân hàng thật, KYC thật, mainnet, thanh toán fiat on-chain thật (chỉ mô phỏng đối soát), mobile app native.
**Lưu ý pháp lý (cần xác minh nếu triển khai thật):** bảo vệ dữ liệu cá nhân (Nghị định 13/2023/NĐ-CP), quy định vận động/tiếp nhận/phân phối nguồn đóng góp tự nguyện (Nghị định 93/2021/NĐ-CP). Dự án này chỉ là mô phỏng học thuật, chưa phải tư vấn pháp lý.

## 5. Danh mục tính năng (MoSCoW)

**M = Must (yêu cầu đề tài) · S = Should (cải tiến giá trị cao) · C = Could · W = Won't now**

### 5.1 Lõi theo yêu cầu đề tài

| ID   | Tính năng                                                                                                          | Ưu tiên |
| ---- | ------------------------------------------------------------------------------------------------------------------ | ------- |
| F-01 | Ví quỹ multi-sig (M/N), role-based (OZ AccessControl)                                                              | M       |
| F-02 | Proposal chi: tạo → phê duyệt → queue → execute, trạng thái đầy đủ                                                 | M       |
| F-03 | Phê duyệt theo quorum (on-chain `approve` + off-chain EIP-712 `approveBySig`)                                      | M       |
| F-04 | Donate (MockVND) + sự kiện công khai; faucet cho demo                                                              | M       |
| F-05 | Public dashboard: số dư, dòng tiền, proposal, approvals, hash chứng từ                                             | M       |
| F-06 | Receipt hash: băm hoá đơn/chứng từ, neo `evidenceRoot`, `receiptHash` sau execute                                  | M       |
| F-07 | PII off-chain mã hoá, chỉ commitment on-chain                                                                      | M       |
| F-08 | ZKP: chứng minh khoản chi thuộc danh sách người nhận được duyệt (Merkle membership + nullifier + amount ≤ hạn mức) | M       |
| F-09 | **Threat model**: insider collusion + key compromise + test/attack demo                                            | M       |

### 5.2 Đề xuất cải tiến (senior dev recommendation)

| ID   | Cải tiến                                                                                                                                                        | Giá trị / Lý do                                                                              | Ưu tiên |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------- |
| F-10 | **Quorum phân tầng theo số tiền** (vd ≤200tr: 3/5; ≤1 tỷ: 4/5; >1 tỷ: 5/5 + delay dài; khớp ví dụ đề tài 100tr = 3/5)                                           | Giảm thiệt hại khi M khoá bị lộ/thông đồng; chuẩn kiểm soát nội bộ tài chính                 | M       |
| F-11 | **Timelock + cửa sổ phản đối** (guardian veto, auditor flag, public challenge)                                                                                  | Phát hiện–chặn trước khi tiền rời quỹ; thứ duy nhất cứu được khi ≥M khoá bị lộ               | M       |
| F-12 | **Hạn mức theo danh mục & theo thời gian** (budget cap per category, daily limit)                                                                               | Chặn chi nhỏ giọt/drain nhanh; ràng buộc theo kế hoạch đã công bố                            | M       |
| F-13 | **Phân tách vai trò & đa dạng tổ chức signer** (chính quyền, NGO, đại diện cộng đồng, nhà tài trợ, kiểm toán) + proposer không được tự duyệt                    | Chống thông đồng nội bộ về mặt tổ chức                                                       | M       |
| F-14 | **Giải ngân theo mốc (tranche/milestone)**: mỗi đợt cần bằng chứng đợt trước                                                                                    | Ngăn chi một cục, gắn tiền với kết quả                                                       | S       |
| F-15 | **Verifier công khai trong trình duyệt**: kéo-thả hoá đơn → tính hash → so với on-chain; verify ZK proof bằng snarkjs; verify Merkle inclusion của khoản donate | Minh bạch "tự kiểm chứng", không cần tin server                                              | S       |
| F-16 | **Audit log hash-chain neo định kỳ lên chain** (Merkle root log admin)                                                                                          | Chống insider sửa log/DB off-chain                                                           | S       |
| F-17 | **Anomaly detection engine** (rule-based) + cảnh báo Telegram/email                                                                                             | Phát hiện sớm: payee lặp, số tiền sát ngưỡng, ký bất thường giờ/địa chỉ mới, burst proposals | S       |
| F-18 | **Selective disclosure cho Auditor** (sealed box + Merkle reveal từng bản ghi)                                                                                  | Kiểm toán mẫu mà không lộ toàn bộ PII; có log mỗi lần giải mã                                | S       |
| F-19 | **Donor ẩn danh + biên nhận riêng** (`donorCommitment`, reveal sau để nhận chứng nhận)                                                                          | Riêng tư cho nhà tài trợ mà vẫn xuất được biên nhận                                          | S       |
| F-20 | **Recovery & rotation an toàn** (rotate signer có delay, emergency-remove bởi guardian, social recovery khi mất quorum)                                         | Xử lý key compromise/mất khoá; cân bằng safety–liveness                                      | S       |
| F-21 | **Attack Lab / Red-team demo** (kịch bản thông đồng, khoá lộ, replay, double-pay chạy tự động, hiển thị control chặn thế nào)                                   | Điểm nhấn học thuật; chứng minh threat model bằng thực nghiệm                                | S       |
| F-22 | **Beneficiary self-check & claim code**: người nhận nhập mã → xác nhận mình nằm trong registry/đã được chi (không lộ cho người khác)                            | Quyền khiếu nại, tăng niềm tin                                                               | C       |
| F-23 | **Pull-payment bằng ZK claim** (người nhận tự tạo proof trong browser → nhận tiền, nullifier chống nhận 2 lần)                                                  | Server không bao giờ thấy witness; hướng nâng cao                                            | C       |
| F-24 | **Đối soát sao kê ngân hàng (mô phỏng)**: import CSV/webhook (kiểu VietQR) → neo hash sao kê, đối chiếu tổng tiền tệ ↔ on-chain                                 | Gần thực tế, "proof of reserves" đơn giản                                                    | C       |
| F-25 | **Báo cáo minh bạch định kỳ (PDF + hash neo chain)**                                                                                                            | Sản phẩm bàn giao cho nhà tài trợ/cơ quan                                                    | C       |
| F-26 | **Hỗ trợ smart-wallet signer (EIP-1271) & hardware wallet**                                                                                                     | Tăng an toàn khoá signer                                                                     | C       |
| F-27 | **Batch disbursement** (≤10 proof/proposal)                                                                                                                     | Giảm số proposal khi chi hàng loạt                                                           | C       |
| F-28 | **Kênh tố giác ẩn danh** (gửi bằng chứng mã hoá tới auditor, neo hash)                                                                                          | Phát hiện gian lận nội bộ ngoài hệ thống                                                     | C       |
| F-29 | **i18n vi/en, accessibility (WCAG AA), chế độ low-bandwidth**                                                                                                   | Dùng được ở vùng thiên tai                                                                   | S       |
| F-30 | Cross-chain/L2, mainnet, DAO token voting                                                                                                                       | Won't now                                                                                    | W       |

## 6. KPI/đo lường thành công (cho báo cáo đề tài)

- 100% proposal executed có ≥M approval hợp lệ & `receiptHash` kiểm chứng được trong browser.
- 0 trường PII xuất hiện trong response API công khai / log / on-chain (kiểm bằng test tự động, regex + canary data).
- Mọi threat ID High+ có ≥1 attack-path test và 1 control demo trong Attack Lab.
- Thời gian tạo ZK proof < 5s (server), < 15s (browser, depth 16); gas `createProposal` có proof < ~450k.
- Độ trễ dashboard cập nhật sau event < 10s (local/testnet).

## 7. Kịch bản demo chuẩn

> 3/5 signer duyệt chi **100.000.000 VND (mô phỏng)** cho đợt cứu trợ "Bão Yagi – Lào Cai": proposer tạo proposal kèm `evidenceRoot` (hoá đơn gạo, mì, nước) + ZK proof "người nhận thuộc danh sách" → 3 signer ký EIP-712 → quorum đạt → queue (delay demo 60s) → execute → dashboard hiển thị: proposal, 3 approvals (địa chỉ/tổ chức), hash hoá đơn, nullifier, `receiptHash`; **không** có CCCD/họ tên. Người xem kéo-thả hoá đơn gốc → hash khớp. Chi tiết: `08-devops-and-demo.md`.
