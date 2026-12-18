# ADR 0011: Tham khảo OWASP Threat Dragon cho documentation threat model

**Status:** Accepted  
**Date:** 2026-12-18  
**Phase:** P6 (Threat model thực nghiệm & hardening / Attack Lab)

## 1. Vấn đề

docs/04-threat-model.md đã triển khai STRIDE + attack trees, IC-1..IC-9, KC-1..KC-10, R1-R9 anomaly rules, residual risks. Tuy nhiên docs/04 không ghi nguồn tham khảo công cụ mô hình hóa đe dọa chuẩn để dokument threat model.

## 2. Các lựa chọn tham khảo

| Công cụ                        | License                 | Đặc điểm                                                |
| ------------------------------ | ----------------------- | ------------------------------------------------------- |
| OWASP Threat Dragon            | Apache 2.0              | Tạo threat model STRIDE, diagram, export, cộng đồng lớn |
| Microsoft Threat Modeling Tool | Proprietary (miễn phí)  | STRIDE, tích hợp Windows ecosystem                      |
| IriusRisk                      | Proprietary (open core) | Threat model automation, integration CI/CD              |

## 3. Quyết định

**Tham khảo OWASP Threat Dragon** cho documentation threat model (không bắt buộc dùng tool trong CI, chỉ tham khảo phương pháp STRIDE diagram + export).

**Lý do:** OWASP Threat Dragon miễn phí, Apache 2.0, hỗ trợ STRIDE (khớp với docs/04 đang dùng), có thể xuất diagram để ghi vào docs. Không bắt buộc tích hợp vào build/CI để tránh thêm dependency nặng.

## 4. Trade-offs

- **Lợi ích:** Tham khảo chuẩn mực cho STRIDE diagram, dễ hợp tác với các security auditor bên ngoài.
- **Chi phí:** Không integrate tool vào CI ⇒ threat model phải được cập nhật thủ công khi có thay đổi contracts/auth/crypto/PII (đã có quy tắc CLAUDE.md bắt buộc đọc docs/04 mỗi lần đụng vào các phần này).

## 5. Tham chiếu

- docs/04-threat-model.md (STRIDE, attack trees, IC/KC/R rules)
- OWASP Threat Dragon (Apache 2.0) — tham khảo phương pháp, không bắt buộc dùng tool
