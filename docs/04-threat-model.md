# 04 — Threat Model (bắt buộc): Insider Collusion & Key Compromise

Phương pháp: **STRIDE** trên DFD + **attack trees** cho 2 trọng tâm; đánh giá rủi ro Likelihood×Impact (1–5); ánh xạ control → test.

## 1. Phạm vi, tài sản, giả định

### 1.1 Tài sản (Assets)

| ID  | Tài sản                                       | Mối quan tâm           |
| --- | --------------------------------------------- | ---------------------- |
| A1  | Tiền trong vault (MockVND)                    | Integrity/Availability |
| A2  | Khoá signer/guardian/auditor/relayer/deployer | Confidentiality        |
| A3  | Registry root & danh sách người nhận          | Integrity              |
| A4  | PII người nhận/donor (CCCD…), salt, witness   | Confidentiality        |
| A5  | Chứng từ & `evidenceRoot`                     | Integrity              |
| A6  | Audit-log, dashboard data                     | Integrity              |
| A7  | Trusted setup (toxic waste)                   | Confidentiality        |
| A8  | KEK/DEK, auditor private key                  | Confidentiality        |
| A9  | Uy tín/niềm tin công chúng                    | —                      |

### 1.2 Tác nhân đe doạ (Threat actors)

TA1 outsider (hacker, phishing) · TA2 **1 insider** (signer/operator/admin DB/dev) · TA3 **nhóm insider thông đồng (≥ M signer, hoặc proposer+signer, hoặc operator+DB admin)** · TA4 nhà cung cấp hoá đơn gian lận · TA5 nhà tài trợ/quan sát độc hại (dò danh tính) · TA6 supply-chain (npm, CDN, DNS) · TA7 nhà nước/kẻ có nguồn lực lớn (nằm ngoài phạm vi, ghi nhận).

### 1.3 Giả định tin cậy (Trust assumptions)

- AS-1: chuỗi EVM an toàn (không tấn công 51%/reorg sâu); finality sau `CONFIRMATIONS` block.
- AS-2: mật mã chuẩn (BN254 pairing, Poseidon, Keccak, AES-GCM) an toàn; _Groth16 an toàn nếu ≥1 người đóng góp setup trung thực_.
- AS-3: **< M signer bị thông đồng/lộ khoá VÀ ≥ M signer sẵn sàng (liveness)**; ≥1 guardian & ≥1 auditor trung thực và online trong cửa sổ phản đối.
- AS-4: signer thuộc **các tổ chức độc lập** (không cùng người kiểm soát); thiết bị ký riêng/hardware wallet.
- **Ngoài phạm vi:** đe doạ vật lý/cưỡng ép, lỗi pháp lý, gian lận ngoài chuỗi hoàn toàn không để lại dấu vết số.

## 2. DFD & ranh giới tin cậy

`[Browser Signer] →(EIP-712)→ [Vault]` · `[Operator UI] → [API] → [DB/S3/KMS]` · `[API] → [Prover]` · `[Indexer] ← [Vault events]` · `[Public] → [Dashboard]`.
Ranh giới: (TB1) Internet↔Frontend, (TB2) Frontend↔API, (TB3) API↔DB/KMS/Prover, (TB4) Off-chain↔Chain, (TB5) Signer device↔Mạng.

## 3. TRỌNG TÂM A — INSIDER COLLUSION

**Mô hình năng lực:** insider có quyền hợp lệ; chỉ có động cơ xấu. Crypto không ngăn được _M người hợp lệ cùng ký_; chỉ có thể: tăng chi phí thông đồng, **làm chậm – làm lộ – giới hạn thiệt hại – cho phép chặn**.

### 3.1 Attack tree (tóm tắt)

```
Goal: rút tiền quỹ trái phép / chi cho người không đủ điều kiện
├─ A. Dùng đường chi hợp lệ
│   ├─ A1. M signer thông đồng duyệt proposal sai (IC-1)
│   ├─ A2. Proposer + 1..M-1 signer, duyệt "mềm" (IC-2)
│   ├─ A3. Chia nhỏ khoản chi để né tầng quorum (IC-3)
│   └─ A4. Chi cho "người ma" bằng cách nhồi registry (IC-4)
├─ B. Đổi luật chơi
│   ├─ B1. Thông đồng đổi signer set/threshold/tier (IC-5)
│   └─ B2. Hạ delay/limit rồi chi (IC-5)
├─ C. Gian lận dữ liệu
│   ├─ C1. Hoá đơn giả/thổi giá, hash vẫn hợp lệ (IC-6)
│   ├─ C2. Operator+DB admin sửa/lộ PII, sửa audit-log (IC-7)
│   └─ C3. Prover operator suy luận danh tính từ witness (IC-8)
└─ D. Con người
    ├─ D1. Blind-signing/ký vì áp lực (IC-9)
    └─ D2. Signer bị mua chuộc/đe doạ (IC-1) → ngoài kỹ thuật
```

### 3.2 Bảng kịch bản & kiểm soát

| ID       | Kịch bản                                       | L   | I   | Điều kiện                  | **Controls (phòng–phát hiện–ứng phó)**                                                                                                                                                                                                                                                                  | Residual                                                                                                                                       |
| -------- | ---------------------------------------------- | --- | --- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **IC-1** | ≥M signer thông đồng duyệt chi sai             | 2   | 5   | ≥M khoá                    | **Tier quorum** (khoản lớn cần 4/5, 5/5) · **Org-diversity** (mỗi tổ chức ≤1 signer) · **Timelock + challenge window** · **Guardian veto** · **Auditor flag** · **Hạn mức category/ngày/campaign** (trần thiệt hại) · **Dashboard công khai realtime + cảnh báo** · Ngưỡng thấp nhất 3/5 chỉ cho ≤200tr | M bên thông đồng _và_ guardian/auditor đều im lặng/offline ⇒ mất tối đa `min(dailyLimit, categoryCap)`; không xoá được hoàn toàn bằng kỹ thuật |
| **IC-2** | Proposer tạo proposal gian + 1 signer đồng loã | 3   | 3   | proposer + <M              | `proposerCannotApprove` · quorum ≥3 tổ chức · evidence bắt buộc (`evidenceRoot≠0`) · anomaly rule R1–R6                                                                                                                                                                                                 | Thấp                                                                                                                                           |
| **IC-3** | Chia nhỏ (structuring) để vào tầng T1 3/5      | 4   | 3   | tầng thấp                  | **Tích luỹ theo (payout, ngày) & theo campaign/category** (dailyLimit) · anomaly **R2** "gần ngưỡng/lặp payee" · `nullifier` chống chi trùng cùng người/đợt                                                                                                                                             | Trung bình thấp                                                                                                                                |
| **IC-4** | Nhồi "người ma" vào registry                   | 3   | 4   | operator + quorum registry | `SET_REGISTRY_ROOT` 4/5 + 48h · công bố số lá/vùng & file lá (không PII) · **kiểm toán mẫu bằng selective disclosure** · đối chiếu danh sách chính quyền · **entitlementCap** trần/đợt · `RegistryRootRevoked`                                                                                          | **Cao nhất còn lại** (oracle problem) — cần quy trình đời thực                                                                                 |
| **IC-5** | Thông đồng đổi signer/threshold/delay rồi chi  | 2   | 5   | ≥4/5                       | Các loại SET_* cần **4/5 + 48h** (cao hơn disburse) · ràng buộc cứng `MIN_DELAY`, `MIN_CONFIG_THRESHOLD_BPS`, `threshold≥2` · tăng `signerSetVersion` (vô hiệu phiếu cũ) · guardian veto · pause                                                                                                        | Cần ≥4/5 + im lặng suốt 48h                                                                                                                    |
| **IC-6** | Hoá đơn giả / thổi giá                         | 4   | 3   | operator + nhà cung cấp    | Hash chỉ chống _sửa sau_, không chống _giả ban đầu_: nhiều chứng từ/đợt, ảnh hiện trường, kiểm toán mẫu, so giá tham chiếu (anomaly R5), giải ngân **theo mốc (F-14)**, nhà cung cấp ký (v2)                                                                                                            | **Cao** — ghi rõ giới hạn                                                                                                                      |
| **IC-7** | Insider DB/dev sửa log, lộ PII                 | 3   | 4   | admin DB                   | PII mã hoá phong bì (KEK tách) · **audit-log hash-chain + neo on-chain** (F-16) · log redaction · quyền tối thiểu · truy cập PII luôn sinh log · canary tests                                                                                                                                           | Thấp–TB                                                                                                                                        |
| **IC-8** | Prover/Operator suy luận danh tính             | 4   | 3   | quyền prover               | Worker cô lập, witness chỉ trong RAM · không log · tách quyền (prover ≠ proposer ≠ signer) · client-side proving (F-23)                                                                                                                                                                                 | MVP: operator vẫn thấy (ghi trong báo cáo)                                                                                                     |
| **IC-9** | Blind-signing / ký vì mệt mỏi                  | 4   | 4   | UI yếu                     | **EIP-712 hiển thị đầy đủ**, decode amount/payout/evidence/tier/ETA · checklist xác nhận · mô phỏng "sau khi ký sẽ xảy ra gì" · giới hạn số proposal đồng thời · so `payloadHash` qua kênh độc lập                                                                                                      | Trung bình                                                                                                                                     |

**Công thức kiểm tra an toàn (safety/liveness):** an toàn nếu `colluding < M`; **mất liveness** nếu `unavailable ≥ N−M+1` (5 signer, M=3 ⇒ 3 offline là kẹt; M=5 ⇒ 1 offline là kẹt!). ⇒ tầng T3 (5/5) cần _recovery path_ (F-20). Đây là đánh đổi có chủ đích, ghi trong ADR.

## 4. TRỌNG TÂM B — KEY COMPROMISE

### 4.1 Kịch bản

| ID        | Khoá bị lộ                           | L   | I   | Tác động & **Controls**                                                                                                                                                                                                                                                               |
| --------- | ------------------------------------ | --- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **KC-1**  | 1 signer (< M)                       | 4   | 2   | Một mình không chi được. Controls: M-of-N, hardware wallet, phiên ký ngắn, **revoke/rotate** (4/5+48h), **emergencyRemoveSigner** (guardian), alert "signer ký bất thường" (R4). Phiếu đã ký bị vô hiệu khi gỡ signer.                                                                |
| **KC-2**  | ≥ M signer (đồng thời)               | 1–2 | 5   | Kẻ tấn công tạo + duyệt proposal. Controls: **proposerCannotApprove** (cần thêm khoá PROPOSER), **timelock + guardian veto + pause**, trần hạn mức, tier, cảnh báo realtime; **runbook IR-1**. Nếu cả guardian+proposer cũng lộ ⇒ mất tối đa trần/ngày.                               |
| **KC-3**  | Guardian                             | 3   | 3   | Guardian chỉ pause/veto ⇒ tác hại tối đa **DoS** (chặn chi). Controls: ≥2 guardian độc lập, unpause **bằng proposal** (không bởi guardian), `emergencyRemoveSigner` có rate-limit & chỉ gỡ, rotate guardian qua `SET_GUARDIAN`.                                                       |
| **KC-4**  | Relayer key                          | 4   | 1   | Chỉ trả gas (không role). Tối đa: cạn gas/spam. Controls: rate-limit, ngân sách gas, xoay khoá.                                                                                                                                                                                       |
| **KC-5**  | Deployer/Admin                       | 2   | 5   | Sau setup deployer **renounce toàn bộ**, admin = Vault. Test: `hasRole(ADMIN, deployer)==false`. Script deploy kiểm tra post-condition & fail nếu không đạt.                                                                                                                          |
| **KC-6**  | KEK/DEK/auditor private key          | 2   | 4   | Lộ PII (không lộ tiền). Controls: KMS/HSM, tách KEK theo môi trường, xoay KEK (re-wrap DEK), auditor key trong thiết bị riêng, crypto-shredding cho dữ liệu hết hạn, thông báo vi phạm theo quy trình.                                                                                |
| **KC-7**  | Toxic waste trusted setup            | 2   | 4   | Giả proof "thuộc danh sách". Controls: nhiều contributor độc lập + beacon + transcript; **proof không đủ để chi** vì vẫn cần quorum + timelock + registry root on-chain ⇒ lỗ hổng ZK không đồng nghĩa mất tiền ngay (defense in depth).                                               |
| **KC-8**  | Frontend/DNS/CDN bị chiếm (TA6)      | 2   | 5   | UI giả khiến signer ký nội dung khác. Controls: **EIP-712 hiển thị trên ví/hardware**, `payloadHash` hiển thị & tự tính lại, CSP + SRI, deploy bất biến (hash bundle công bố), kiểm payload qua CLI độc lập (`scripts/verify-proposal.ts`), pin phụ thuộc, `npm ci --ignore-scripts`. |
| **KC-9**  | Phishing / malware thiết bị signer   | 4   | 4   | Như KC-1 nhưng có thể nhiều người cùng lúc. Controls: thiết bị chuyên dụng, hardware wallet, huấn luyện, **tách thiết bị theo tổ chức**, cảnh báo ký giờ bất thường.                                                                                                                  |
| **KC-10** | Seed/backup lộ (lưu cloud, ảnh chụp) | 3   | 4   | Quy trình lưu khoá (Shamir/offline), kiểm kê định kỳ, checklist onboarding signer.                                                                                                                                                                                                    |

### 4.2 Nguyên tắc phòng thủ nhiều lớp (defense in depth)

1. **Không có khoá nào đủ để mất toàn bộ quỹ** (trừ ≥M + proposer + guardian offline).
2. **Mọi thay đổi quyền lực đều chậm & công khai** (timelock + event + alert).
3. **Thiệt hại có trần** (limits) — "assume breach".
4. **Khoá ít quyền nhất có thể làm DoS thay vì mất tiền** (guardian/relayer).
5. **Phát hiện nhanh hơn kẻ tấn công thực thi**: delay ≥ thời gian phản ứng (SLA: người trực nhận alert ≤ 15 phút, delay T1 ≥ 1h).

## 5. STRIDE theo thành phần

| Thành phần       | S                                         | T                                                  | R                              | I                                        | D                                                                 | E                                                 |
| ---------------- | ----------------------------------------- | -------------------------------------------------- | ------------------------------ | ---------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------- |
| Vault            | Giả chữ ký (EIP-712 domain/replay) → _I6_ | Sửa state → chỉ qua hàm có quyền                   | Event đầy đủ → non-repudiation | Không lưu PII                            | Vòng lặp unbounded, nullifier griefing → N≤15, release khi cancel | Role escalation: admin=vault, test hasRole        |
| Verifier/Circuit | Proof reuse → binding payout/evidence     | Malleability → public input binding                | –                              | Witness leak → worker cô lập             | Proof lớn/nặng → giới hạn size                                    | Under-constrained circuit → test âm tính + review |
| API              | SIWE phiên giả → domain/nonce/expiry      | Mass-assignment → zod strict                       | Audit-log hash-chain           | PII leak qua lỗi/log → redaction, canary | Rate-limit, body-size, timeouts                                   | RBAC theo role on-chain + DB                      |
| Upload chứng từ  | –                                         | File độc/zip-bomb → whitelist MIME, giới hạn, scan | Hash lưu ngay khi nhận         | Metadata EXIF lộ vị trí → strip          | Dung lượng                                                        | SSRF qua URL → chỉ nhận file, không fetch URL     |
| Frontend         | Phishing UI                               | XSS → CSP, escape                                  | –                              | PII trong analytics → không dùng         | –                                                                 | –                                                 |
| Indexer/DB       | –                                         | DB bị sửa → chain-verify nút "Verify"              | –                              | Backup lộ → mã hoá                       | Reorg → xử lý reorg, idempotent                                   | –                                                 |

## 6. Ma trận rủi ro

```
Impact 5 |  .    IC-5  KC-2/5/8   .      .
       4 |  .    IC-7  KC-6/7   IC-4/9  KC-9
       3 |  .    IC-2  KC-3     IC-6/8  IC-3
       2 |  .     .    .         .      KC-1
       1 |  .     .    .         .      KC-4
           L=1   L=2   L=3      L=4    (L=4/5)
```

Ưu tiên triển khai control: IC-4, IC-6 (oracle problem – cao nhất), IC-1/IC-5/KC-2 (impact 5), KC-8, IC-9, KC-9.

## 7. Residual risks (nói thẳng trong báo cáo)

1. **Oracle problem**: Blockchain/ZK không biết sự thật ngoài đời; chống giả mạo hoá đơn/người nhận phụ thuộc quy trình & kiểm toán.
2. **Thông đồng ≥M + guardian/auditor im lặng**: mất tối đa trần giới hạn; chỉ giảm bằng đa dạng tổ chức & minh bạch/chú ý của công chúng. Dữ liệu đo từ tabletop IR-1 (2026-12-17): `dailyLimit` mặc định 500.000.000 ₫, ngưỡng R9 80% = 400.000.000 ₫/ngày; guardian pause+veto thực hiện ~2s (1 tx) sau alert,<Target ≤15 phút>; REMOVE_SIGNER (4/5 + timelock T2 120s) ≈ 122s. Nếu guardian phản hồi sau khi hết timelock (120s), proposal vào `execute` ⇒ thiệt hại tối đa `min(dailyLimit, categoryCap)`.
3. **Operator thấy PII/witness (MVP)**.
4. **Liveness của tầng cao (5/5)**.
5. **Trusted setup** (phụ thuộc người đóng góp).
6. **Phụ thuộc chuỗi/RPC/indexer** (dashboard có thể sai lệch → nút verify on-chain).

**Dữ liệu đo từ tabletop IR-1** (môi trường local Hardhat, profile demo 5 signer, guardian, auditor):

| Chỉ số                                      | Giá trị đo được | Target (docs/04 §8) | Đạt |
| ------------------------------------------- | --------------- | ------------------- | --- |
| Alert sinh → Telegram High                  | ~1s             | ≤15'                | ✓   |
| Guardian pause + veto                       | ~2s (1 tx)      | ≤15'                | ✓   |
| REMOVE_SIGNER 4/5 + timelock 120s + execute | ~122s           | ≤24h                | ✓   |

## 8. Runbook ứng phó sự cố (Incident Response)

| Mã                                                                  | Tình huống                                | Bước (SLA)                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **IR-1**                                                            | Nghi ≥M khoá lộ / proposal lạ đang queued | (≤15') Guardian **pause** + **veto** proposal → (≤1h) họp signer qua kênh ngoài băng tần xác minh danh tính → (≤24h) `REMOVE_SIGNER`/`ADD_SIGNER` (hoặc emergencyRemove) → rotate khoá → công bố báo cáo sự cố + hash neo chain → unpause bằng proposal |
| **IR-2**                                                            | 1 signer báo mất/ nghi lộ                 | Emergency-remove (guardian) → proposal thay signer → quét lịch sử approvals của khoá đó                                                                                                                                                                 |
| **IR-3**                                                            | Lộ KEK/DB PII                             | Cô lập → rotate KEK/re-wrap DEK → thông báo theo quy định → đánh giá phạm vi bằng audit-log → crypto-shred phần không cần giữ                                                                                                                           |
| **IR-4**                                                            | Registry nghi bị nhồi                     | Pause chi theo campaign → `RegistryRootRevoked` (proposal) → kiểm toán mẫu → công bố kết luận                                                                                                                                                           |
| **IR-5**                                                            | Frontend bị chiếm                         | Dừng ký qua UI, ký bằng CLI verify; thông báo kênh công khai; deploy lại từ hash bundle đã công bố                                                                                                                                                      |
| Diễn tập (tabletop) ≥1 lần/phase demo; kết quả ghi vào `docs/adr/`. |

## 9. Security requirements (SR) — dùng cho test

SR-01 Executed ⇒ quorum hợp lệ & eta · SR-02 chữ ký gắn payload/chain/contract · SR-03 proposer không tự duyệt · SR-04 nullifier 1 lần, release khi cancel/veto/expire · SR-05 veto/flag/pause hoạt động; unpause chỉ bằng proposal · SR-06 hạn mức category/daily/campaign · SR-07 SET_* cần 4/5 + 48h & ràng buộc cứng · SR-08 deployer không còn quyền · SR-09 emergencyRemove: chỉ gỡ, rate-limit, không dưới threshold · SR-10 PII không rò (API/log/chain) · SR-11 audit-log hash-chain phát hiện sửa · SR-12 relayer không có role · SR-13 circuit từ chối witness sai (≥10 case) · SR-14 verifier on-chain từ chối proof cũ/đổi payout/đổi evidence · SR-15 signer bị gỡ ⇒ phiếu mất hiệu lực · SR-16 reorg-safe indexer · SR-17 upload an toàn · SR-18 EIP-712 UI hiển thị đủ trường.
