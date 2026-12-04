# Relief Fund Transparency (RFT)

Minh bạch quyên góp cứu trợ thiên tai với **Multi-sig + Privacy tùy chọn (ZKP / Selective Disclosure)**.

> Dự án mô phỏng. Ví dụ demo: 3/5 thành viên duyệt chi **100.000.000 VND (MockVND)**; dashboard hiển thị proposal, approvals, hash hóa đơn, **không lộ CCCD** người nhận.

## Bộ tài liệu

| #   | File                                | Nội dung                                                               |
| --- | ----------------------------------- | ---------------------------------------------------------------------- |
| 00  | `docs/00-product-and-features.md`   | Vấn đề, persona, **danh mục tính năng + đề xuất cải tiến**, KPI        |
| 01  | `docs/01-architecture.md`           | Kiến trúc tổng thể, luồng, quyết định thiết kế (ADR tóm tắt)           |
| 02  | `docs/02-smart-contracts.md`        | Đặc tả contract: state machine, quorum phân tầng, timelock, invariants |
| 03  | `docs/03-privacy-and-zkp.md`        | Phân loại dữ liệu, commitment, circuit Circom, selective disclosure    |
| 04  | `docs/04-threat-model.md`           | **Threat model**: insider collusion, key compromise, STRIDE, runbook   |
| 05  | `docs/05-backend-and-data.md`       | API, schema DB, indexer, audit-log neo on-chain, anomaly engine        |
| 06  | `docs/06-frontend-and-ux.md`        | Trang, component, UX chống blind-signing, verifier trong trình duyệt   |
| 07  | `docs/07-testing-and-assurance.md`  | Chiến lược test, ánh xạ threat→test, CI                                |
| 08  | `docs/08-devops-and-demo.md`        | Môi trường, deploy, kịch bản demo + attack demo                        |
| 09  | `docs/09-roadmap.md`                | Phase, checklist, backlog                                              |
| 10  | `docs/10-claude-code-playbook.md`   | **Lệnh cài đặt, skill, prompt theo phase, xử lý sự cố**                |
| 11  | `docs/11-design-system.md`          | Design system "Sổ cái công khai", font/thuật ngữ **tiếng Việt**        |
| –   | `CLAUDE.md`, `.claude/`, `prompts/` | Cấu hình & prompt cho vibecoding bằng Claude Code                      |

## Bắt đầu với Claude Code

```bash
cd relief-fund && git init && git add -A && git commit -m "chore: init spec"
claude                     # mở Claude Code tại thư mục gốc
```

Sau đó trong Claude Code:

```
> /phase 0        # scaffold monorepo
> /phase 1        # smart contracts core ... (xem prompts/)
```

Mỗi phase kết thúc: `/spec-check` → `/security-review` → commit.

## Yêu cầu môi trường

Node ≥ 20, Docker, `circom` ≥ 2.1.6 (https://docs.circom.io/getting-started/installation/), Python3 + `slither-analyzer` (tuỳ chọn), Chrome/Chromium cho Playwright.
