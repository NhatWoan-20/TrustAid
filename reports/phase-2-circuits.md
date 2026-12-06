# Báo cáo Phase 2 — Mạch ZK, Tham chiếu JS, Trusted Setup & Tích hợp On-chain

> **Ngày lập báo cáo:** 06/12/2026  
> **Phạm vi:** Xây dựng mạch Circom `eligible_disbursement.circom`, thư viện tham chiếu JS `@relief/shared`, kịch bản Trusted Setup (Powers of Tau + Groth16 zkey), bộ 10 test âm tính khắt khe, và tích hợp bộ xác thực on-chain (`EligibilityVerifier.sol` trong `ReliefVault.sol`).

---

## 1. Nội dung đã thực hiện

- **Thư viện tham chiếu JS (`packages/shared/src/zk.ts`):** Tích hợp hàm băm Poseidon qua `circomlibjs`, xây dựng cây Merkle thưa (sparse Merkle tree) độ sâu $D = 16$ ($2^{16} = 65,536$ lá), tính toán `idSecret`, `leaf`, `nullifierHash` và sinh witness inputs chuẩn xác cho Circom.
- **Mạch Circom (`circuits/circom/eligible_disbursement.circom`):**
  - Xác thực Merkle inclusion proof với độ sâu 16.
  - Ràng buộc nullifier chống chi trùng: `nullifierHash = Poseidon(idSecret, campaignId, roundId)`.
  - Kiểm tra hạn mức 64-bit (`Num2Bits`, `LessEqThan` đảm bảo `amount <= entitlementCap`).
  - Ràng buộc tín hiệu công khai (signal binding) chống tấn công thay đổi thông tin payout hoặc evidenceRoot sau khi sinh proof.
- **Quy trình Trusted Setup tự động (`circuits/scripts/build-circuit.sh`):** Mô phỏng tải/khởi tạo Powers of Tau (`pot14`), biên dịch mạch, thiết lập Groth16, đa bên đóng góp (contributions), beacon, xuất verifier hợp đồng thông minh (`EligibilityVerifier.sol`) và file WASM/zkey cho phía client/web.
- **Kiểm thử khắt khe (Test Suites):**
  - Đã chạy 12 test cases trên mạch thành công (bao gồm test chính xác và **10 test âm tính** kiểm tra toàn bộ các điều kiện từ chối như: sai root, sai nullifier, vượt hạn mức cap, sai chỉ số nhánh Merkle, lá không thuộc cây, giả mạo salt/CCCD, lệch campaign/round, và tràn số 64-bit).
  - Tích hợp thành công `EligibilityVerifier` vào `ReliefVault.sol`, đảm bảo on-chain từ chối proof không hợp lệ hoặc nullifier đã sử dụng (`NullifierAlreadyUsed`).

## 2. Giải thích chức năng dễ hiểu

- **Mạch ZK (Zero-Knowledge Circuit):** Cho phép người nhận cứu trợ chứng minh họ thuộc danh sách phân bổ hợp lệ và khoản chi nằm trong hạn mức cho phép mà **không cần tiết lộ** căn cước công dân (CCCD), salt hay danh tính cá nhân lên blockchain.
- **10 Test âm tính (Negative Tests):** Là chiếc "khiên bảo vệ" kiểm tra rằng bất kỳ nỗ lực gian lận nào (như đổi số tiền nhận, dùng lại chứng từ cũ, thay đổi địa chỉ ví nhận sau khi tạo proof, hoặc vượt quá hạn mức được duyệt) đều bị mạch phát hiện và từ chối ngay lập tức.
- **On-chain Verifier:** Hợp đồng thông minh kiểm tra bằng chứng toán học Groth16 với độ chính xác tuyệt đối, đồng thời ghi nhận nullifier để không một khoản trợ cấp nào có thể bị trục lợi nhận hai lần.

## 3. Kết quả kiểm thử

- Toàn bộ lệnh kiểm thử Monorepo (`npm test` gồm contracts, circuits, backend, web) đều vượt qua thành công (100% Pass).
- Không phát hiện lỗi bảo mật hay cảnh báo vi phạm quy tắc cấu trúc.
