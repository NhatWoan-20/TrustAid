# 06 — Frontend & UX

Next.js 14 (App Router) · TypeScript · Tailwind · shadcn/ui · wagmi + viem (+ RainbowKit) · TanStack Query · Recharts + d3-sankey · next-intl (vi mặc định, en) · snarkjs (browser, WASM).

## 1. Sơ đồ trang

| Route                           | Đối tượng                        | Nội dung                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                             | Công chúng                       | Hero số liệu (tổng donate/chi/số dư), Sankey dòng tiền, proposal gần đây, cảnh báo công khai, trạng thái "đồng bộ chain" (block, lag)                                                                                                                                                                                                                                       |
| `/campaigns/[id]`               | Công chúng                       | Mục tiêu, ngân sách theo category (đã chi/cap), timeline giải ngân, biểu đồ                                                                                                                                                                                                                                                                                                 |
| `/proposals`                    | Công chúng                       | Bảng lọc theo trạng thái/loại/tier; trạng thái màu                                                                                                                                                                                                                                                                                                                          |
| `/proposals/[id]`               | Công chúng/Signer                | **Trang trung tâm**: (1) tóm tắt (amount, payout, tier, quorum yêu cầu); (2) **timeline state machine**; (3) approvals: avatar tổ chức + địa chỉ + tx/sig; (4) **evidence**: danh sách leaf + nút verify; (5) **ZK**: nullifier, root version, nút "Verify proof"; (6) `receiptHash` + nút recompute; (7) khu vực Signer: nút Approve/Revoke; Guardian: Veto; Auditor: Flag |
| `/donate`                       | Donor                            | Kết nối ví → faucet (demo) → approve → donate; tuỳ chọn ẩn danh (sinh `donorSecret`, tải file backup)                                                                                                                                                                                                                                                                       |
| `/receipt`                      | Donor                            | Reveal secret → tải biên nhận (PDF/JSON ký EIP-712)                                                                                                                                                                                                                                                                                                                         |
| `/verify`                       | Mọi người                        | 3 tab: **Hash chứng từ** (kéo-thả → hash → so với Merkle leaf & root on-chain) · **ZK proof** (dán proof/chọn proposal → verify bằng vkey) · **Receipt** (nhập id → tính lại `receiptHash`)                                                                                                                                                                                 |
| `/registry`                     | Công chúng                       | Các version root, #lá, file lá, proposal liên quan, kiểm chứng root khớp on-chain                                                                                                                                                                                                                                                                                           |
| `/transparency`                 | Công chúng                       | Audit-log anchors, báo cáo định kỳ + hash, danh sách signer/guardian/auditor (tổ chức)                                                                                                                                                                                                                                                                                      |
| `/security`                     | Công chúng                       | Tóm tắt threat model, các control đang bật (đọc trực tiếp từ contract: tier, delay, limits)                                                                                                                                                                                                                                                                                 |
| `/admin`                        | Operator/Signer/Guardian/Auditor | Đăng nhập SIWE; hộp thư "cần xử lý"                                                                                                                                                                                                                                                                                                                                         |
| `/admin/proposals/new`          | Operator                         | Wizard: chọn loại → nhập → upload chứng từ → tạo proof → xem trước typed-data → gửi tx                                                                                                                                                                                                                                                                                      |
| `/admin/beneficiaries`          | Operator                         | Import CSV (kiểm lỗi, **không hiển thị lại PII đầy đủ**), mask `079****123`, dựng registry                                                                                                                                                                                                                                                                                  |
| `/admin/signing`                | Signer                           | Hàng đợi chờ ký, **màn hình xác nhận EIP-712**                                                                                                                                                                                                                                                                                                                              |
| `/admin/alerts`, `/admin/audit` | Signer/Guardian/Auditor          | Cảnh báo + ack; xem/verify audit-log; yêu cầu selective disclosure                                                                                                                                                                                                                                                                                                          |
| `/lab`                          | Demo                             | **Attack Lab** (xem mục 4) — chỉ bật ở profile demo                                                                                                                                                                                                                                                                                                                         |

## 2. UX chống blind-signing (IC-9, KC-8) — yêu cầu cứng

Màn hình ký phải hiển thị **trước khi mở ví**:

1. Chuỗi, địa chỉ contract (so với whitelist trong build), phiên bản `signerSetVersion`.
2. Loại proposal; **amount định dạng VND** + giá trị thô; **payout** (địa chỉ đầy đủ, có checksum + nhãn nếu biết); tier & quorum yêu cầu; ETA.
3. `evidenceRoot` + danh sách chứng từ (loại/hash rút gọn) + link verify.
4. `payloadHash` **tự tính lại ở client** từ dữ liệu on-chain (không tin API) và so sánh; nếu khác ⇒ chặn nút ký, hiện cảnh báo đỏ.
5. Checklist 3 ô bắt buộc tick ("đã đối chiếu số tiền", "đã mở & kiểm tra chứng từ", "payout đúng"); nút ký bị khoá `3s` đầu (chống click phản xạ).
6. Hiển thị typed-data JSON thô (có thể mở rộng) — đúng bằng cái ví sẽ ký.
7. Với `SET_*`: banner **"THAY ĐỔI QUYỀN LỰC"** + diff trước/sau (signer, threshold, delay).
8. Sau ký: hiển thị "điều gì sẽ xảy ra tiếp" (cần thêm k phiếu → ETA → ai có thể veto).
   `scripts/verify-proposal.ts` (CLI) tính payloadHash từ chain độc lập với UI.

## 3. Component chính

`StatCard, FlowSankey, ProposalTable, ProposalTimeline, ApprovalList(org badges), EvidenceList, HashDropzone, ProofVerifier, ReceiptRecompute, TypedDataReview, ConnectGate(role-aware), AmountVND, AddressChip(copy, explorer), AlertBanner, ChainStatus, I18nSwitch, EmptyState/ErrorState/Skeleton`.
Quy ước: dữ liệu từ API qua TanStack Query (stale 5s); các số liệu quan trọng có nút **"Verify on-chain"** gọi `publicClient.readContract`.

## 4. Attack Lab (F-21)

Trang `/lab` + `scripts/attack-lab.ts` chạy kịch bản trên chain local và hiển thị _control nào chặn, ở bước nào_:

| Kịch bản                                               | Mong đợi                                    |
| ------------------------------------------------------ | ------------------------------------------- |
| L1 3/5 thông đồng chi 900tr (cần 4/5)                  | `QuorumNotMet` ở queue                      |
| L2 4/5 thông đồng, guardian veto trong window          | `Vetoed`, tiền nguyên vẹn                   |
| L3 Signer bị lộ ký proposal rác; bị gỡ ⇒ phiếu vô hiệu | quorum rớt, execute revert                  |
| L4 Replay chữ ký sang proposal/chain khác              | `BadSignature`                              |
| L5 Chi trùng cùng nullifier                            | `NullifierUsed`                             |
| L6 Đổi payout sau khi có proof                         | `InvalidProof`                              |
| L7 Chia nhỏ né tầng                                    | `OverDailyLimit` / anomaly R2               |
| L8 Hoá đơn bị sửa 1 byte                               | hash lệch trong `/verify`                   |
| L9 Deployer cố gọi hàm admin                           | `AccessControlUnauthorizedAccount`          |
| L10 Sửa 1 dòng audit-log trong DB                      | `/audit-log/verify` báo gãy chuỗi tại seq k |

## 5. Phi chức năng

- **a11y:** WCAG 2.1 AA, điều hướng bàn phím, không chỉ dựa vào màu; **i18n** đủ vi/en (không hard-code chuỗi); định dạng `1.000.000 ₫`, múi giờ `Asia/Ho_Chi_Minh`.
- **Hiệu năng:** SSR/ISR cho trang công khai; lazy-load snarkjs & zkey (≈ vài MB) chỉ khi vào `/verify`/prover; ảnh tối ưu.
- **Bảo mật:** CSP chặt (script-src 'self'; connect-src whitelist API/RPC), SRI, không inline script, không analytics bên thứ ba; `rel=noopener`; escape mọi nội dung người dùng.
- **Mobile-first**, hoạt động tốt mạng yếu; trạng thái offline cho trang đọc.
