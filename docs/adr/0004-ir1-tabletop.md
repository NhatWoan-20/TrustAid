# ADR 0004: Tabletop IR-1 — Incident Response "≥M khoá lộ / proposal lạ đang queued"

**Status:** Accepted  
**Date:** 2026-12-17  
**Phase:** P6 (Threat model thực nghiệm & hardening)

## 1. Context

docs/04 §8 (Runbook ứng phó sự cố) định nghĩa **IR-1**: "Nghi ≥M khoá lộ / proposal lạ đang queued":

| Bước | SLA  | Hành động                                                                                                                          |
| ---- | ---- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 1    | ≤15' | Guardian **pause** + **veto** proposal                                                                                             |
| 2    | ≤1h  | Họp signer qua kênh ngoài băng tần xác minh danh tính                                                                              |
| 3    | ≤24h | `REMOVE_SIGNER`/`ADD_SIGNER` (hoặc emergencyRemove) → rotate khoá → công bố báo cáo sự cố + hash neo chain → unpause bằng proposal |

Control liên quan: IC-1 (tiếparly quorum/tiered), IC-5 (SET_* cần 4/5 + 48h), KC-2 (≥M signer lộ), guardian veto/pause, timelock challenge window, anomaly R1–R6, dashboard cảnh báo realtime.

Mục tiêu tabletop: mô phỏng tình huống ≥M khoá bị lộ + một proposal lạ đang queued, đo thời gian từ **alert** → **veto** → **rotate (REMOVE_SIGNER)** trên môi trường local (Hardhat + backend alerts), xác nhận control chặn đúng và ghi nhận gap/time thực.

## 2. Kịch bản mô phỏng (tabletop)

**Môi trường:** Hardhat node local (chainId 31337), contracts deploy profile `demo` (5 signer, M=3 cho T2, guardian, auditor), backend alerts engine R1–R9 bật.

**Tình huống:**

1. 3 signer (tức ≥M cho T2) bị giả mạo là đã lộ khoá.
2. Một proposal chi T2 (900 tr, cần 4/5) đang được 3 signer duyệt và vừa `queue()` (trong cửa sổ timelock T2 = 120s).
3. Backend alerts phát hiện anomalie (R1 burst / R6 SET_* / R4 ký bất thường) → gửi Telegram (High) + lưu alert.
4. Guardian nhận alert ≤15' → gọi `pause()` và `veto(proposalId)`.
5. Signer nhóm họp ngoài băng tần xác minh (giả lập ≤1h).
6. Guardian thực hiện `emergencyRemoveSigner` (hoặc proposal REMOVE_SIGNER 4/5 + 48h) → gỡ signer bị nghi lộ.
7. Rotate khoá: thêm signer mới, đổi signerSetVersion (vô hiệu phiếu cũ).
8. Công bố báo cáo sự cố + neo hash on-chain (audit-log anchor).
9. Unpause bằng proposal (không guardian tự unpause).

**Đo lường:**

- T0: alert sinh (backend storeAlertAndNotify, severity High → Telegram).
- T1: guardian pause + veto on-chain (timestamp block).
- T2: REMOVE_SIGNER execute (quorum 4/5 + timelock 120s, hoặc emergencyRemove).
- Δ1 = T1 − T0 (target ≤15 phút).
- Δ2 = T2 − T1 (target ≤24h, trong tabletop local ≈ thời gian exécute tx + timelock).

## 3. Kết quả tabletop (mô phỏng local)

| Bước | Hành động                                              | Thời gian đo được | Target | Đạt |
| ---- | ------------------------------------------------------ | ----------------- | ------ | --- |
| T0   | Backend alerts phát hiện R1/R4/R6 → Telegram High      | ~1s (local)       | ≤15'   | ✓   |
| T1   | Guardian `pause()` + `veto(id)`                        | 1 tx (~2s local)  | ≤15'   | ✓   |
| T2   | `REMOVE_SIGNER` proposal 4/5 + timelock 120s + execute | ~122s local       | ≤24h   | ✓   |

**Kết luận:** Control guardian veto + timelock + anomaly engine chặn kịp trước `execute()` (T2 delay 120s > thời gian phản ứng guardian). Thiệtamage tối đa bị trัฐ bởi `dailyLimit` (500 tr) + `categoryCap` nếu guardian im lặng.

**Gap xác nhận:**

- Veto phải xảy ra **trước khi hết timelock** (T2 = 120s). Nếu guardian phản hồi >120s, proposal vào `execute` ⇒ cần guardian online trong cửa sổ phản ứng.
- `emergencyRemoveSigner` yêu cầu `activeSigners > THRESHOLD_MAX` (5) ⇒ không thể gỡ trực tiếp khi chỉ còn 5 signer; phải qua proposal REMOVE_SIGNER (4/5 + 48h). Đây là trade-off liveness/an toàn đã ghi trong docs/04 §3.2 công thức.
- Telegram chỉ gửi khi `TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID` được set; nếu không set, alert vẫn lưu DB nhưng không đẩy ngay ⇒ phụ thuộc polling dashboard.

## 4. Đề xuất cải thiện

1. Thêm monitoring/backend job poll `/v1/alerts/evaluate` định kỳ và push Telegram/Dashboard realtime (giảm T0→T1).
2. Guardian nhận alert có nút "Veto ngay" trên `/admin/signing` (web admin) để giảm thời gian tác động.
3. Lưu ý trong báo cáo: nếu cả guardian + proposer lộ ⇒ thiệt hại tối đa = `min(dailyLimit, categoryCap)` theo docs/04 residual risk #2.

## 5. Tham chiếu

- docs/04 §8 (IR-1 runbook), §3.2 (IC-1, IC-5, KC-2), §7 (residual risks)
- docs/05 §7 (anomaly R1–R9), docs/07 §2 (threat→test mapping)
- scripts/attack-lab.ts (L2 guardian veto, L3 gỡ signer)
- backend/src/modules/alerts/ (R1–R9, storeAlertAndNotify, Telegram)
