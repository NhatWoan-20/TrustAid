# 10 — Playbook vibecoding trên Claude Code (từng bước, từng lệnh)

> Quy ước: dòng bắt đầu bằng `$` chạy ở terminal thường; dòng bắt đầu bằng `>` gõ **bên trong** Claude Code; khối `PROMPT` là nội dung dán vào Claude Code.
> Cú pháp plugin/skill thay đổi theo thời gian: nếu lệnh báo lỗi, gõ `/plugin` (mở menu) hoặc xem docs.claude.com.

## A. Cài đặt môi trường

```bash
# 1) Công cụ nền
node -v            # cần >= 20
docker --version
git --version
# circom (bắt buộc cho Phase 2): https://docs.circom.io/getting-started/installation/
circom --version   # >= 2.1.6
pip install slither-analyzer   # tuỳ chọn (Phase 1, 6)

# 2) Claude Code
npm install -g @anthropic-ai/claude-code
claude --version
claude doctor      # kiểm tra cài đặt

# 3) Giải nén & khởi tạo repo
unzip relief-fund.zip && cd relief-fund
git init && git add -A && git commit -m "chore: init spec"
claude             # mở Claude Code tại thư mục gốc (lần đầu sẽ đăng nhập)
```

## B. Cài skill/plugin cho giao diện (chống UI "AI mặc định") + tiếng Việt

### B1. Skill chính thức `frontend-design` (khuyến nghị bắt buộc)

```
> /plugin marketplace add anthropics/claude-plugins-official
> /plugin install frontend-design@claude-plugins-official
> /plugin                      # mở menu để kiểm tra đã Enabled
```

Khởi động lại phiên nếu skill chưa nhận (`/exit` rồi `claude --continue`).

### B2. Skill riêng của dự án (đã có sẵn, không cần cài)

`.claude/skills/vi-ui-design/SKILL.md` tự nạp khi Claude Code mở trong repo. Kiểm tra:

```
> /skills            # (hoặc hỏi: "liệt kê các skill đang có") → phải thấy vi-ui-design
> Đọc docs/11-design-system.md và tóm tắt 5 điều cấm của skill vi-ui-design
```

Skill này ép: **UI tiếng Việt qua next-intl**, font có subset `vietnamese`, định dạng `1.000.000 ₫`, bảng thuật ngữ, danh sách "CẤM" kiểu AI mặc định.

### B3. (Tuỳ chọn) Bộ công cụ thiết kế bên thứ ba

Chỉ cài nếu bạn đã **đọc mã nguồn** và chấp nhận rủi ro supply-chain (đúng tinh thần threat model KC-8). Ví dụ:

```
> /plugin marketplace add pbakaus/impeccable
> /plugin install impeccable@impeccable
# dùng sau khi có trang: > /impeccable audit   ·  > /impeccable critique   ·  > /impeccable polish
```

Đừng cài chồng nhiều bộ design skill cùng lúc — chúng cho chỉ dẫn mâu thuẫn và làm giao diện trở lại "trung bình". Với dự án này: **`frontend-design` + `vi-ui-design`** là đủ.

### B4. Playwright MCP — để Claude _nhìn thấy_ giao diện thật (rất nên có từ Phase 4)

```bash
$ claude mcp add playwright -- npx @playwright/mcp@latest
$ claude mcp list
```

Trong Claude Code: `> /mcp` để xem trạng thái. Sau đó có thể yêu cầu "mở http://localhost:3000, chụp ảnh 375px/1280px và nhận xét dấu tiếng Việt".

### B5. Kiểm tra cấu hình sẵn có

```
> /agents        # thấy solidity-engineer, zk-engineer, security-reviewer
> /help          # thấy /phase /spec-check /security-review /gen-tests /ui-review /i18n-vi
> /permissions   # đối chiếu allow/deny trong .claude/settings.json
> /memory        # xem CLAUDE.md đã nạp
```

## C. Nhịp làm việc chuẩn cho mỗi phase

```
(1) Shift+Tab hai lần → Plan mode          # nhấn Shift+Tab để xoay: normal → auto-accept → plan
(2) > /phase N                              # nạp nhiệm vụ + acceptance
(3) Đọc kế hoạch → sửa → "Đồng ý, bắt đầu"  # thoát Plan mode, cho code
(4) Theo dõi test; nếu lệch: "Dừng. Spec docs/02 mục X nói …, hãy sửa"
(5) > /spec-check
(6) > /security-review contracts            # hoặc circuits|backend|web
(7) > /clear                                # dọn context trước phase sau
$ git add -A && git commit -m "feat(phase-N): …"
```

Mẹo giữ context sạch: một phase = một phiên; dùng `/clear` giữa phase; `/compact` khi dài; `claude --continue` / `claude --resume` để quay lại phiên cũ. Mỗi phiên bắt đầu bằng đúng 1 prompt `/phase N` (không dán cả docs vào — Claude tự đọc file).

## D. Prompt cụ thể theo phase (dán nguyên văn, sửa nếu cần)

### Phase 0 — Scaffold

```
> /phase 0
```

PROMPT bổ sung nếu cần:

```
Dùng Plan mode. Khởi tạo monorepo đúng docs/01 mục 5 và prompts/phase-0-scaffold.md.
Ràng buộc: pin version, không thêm thư viện ngoài danh sách trong CLAUDE.md, TS strict.
Cuối cùng chạy: npm ci --ignore-scripts && npm run lint && npm run typecheck && npm test và báo kết quả.
```

### Phase 1 — Contracts (rủi ro cao: làm từng lớp a→i)

```
> /phase 1
```

```
Dùng subagent solidity-engineer. Làm DUY NHẤT lớp (a) trong prompts/phase-1-contracts.md:
viết test trước, chạy cho đỏ, rồi implement cho xanh. Dừng lại báo cáo; chưa làm lớp (b).
```

Lặp lại cho (b), (c)… Sau lớp (g):

```
Chạy slither và /security-review contracts. Tạo test attack-path cho IC-1, IC-5, KC-2 theo docs/04.
```

### Phase 2 — Circuit + ZK

```
> /phase 2
```

```
Dùng subagent zk-engineer. Trước hết CHỈ viết reference JS (Poseidon, Merkle D=16, nullifier) + test,
chưa viết circom. Sau đó viết circuit và differential test. Liệt kê 10 test âm tính trước khi code.
```

### Phase 3 — Backend

```
> /phase 3
```

```
Làm theo thứ tự 1→11 trong prompts/phase-3-backend.md, mỗi mục một commit.
Bắt đầu bằng lib/crypto (envelope + sealed box) với test vector & test tamper.
Bất cứ chỗ nào chạm PII: thêm canary test ngay trong cùng commit.
```

### Phase 4 — Giao diện công khai (TIẾNG VIỆT + chống UI AI mặc định)

Bước 1 — chốt bản sắc trước khi code (không bỏ qua):

```
> /phase 4
```

```
Đừng viết trang nào vội. Dùng skill frontend-design và vi-ui-design. Đọc docs/11-design-system.md.
1) Tạo web/styles/tokens.css (light + dark) và cấu hình Tailwind theme từ token.
2) Nạp font bằng next/font với subsets ['latin','vietnamese'] (Newsreader / Be Vietnam Pro / JetBrains Mono).
3) Tạo trang /dev/typography kiểm tra dấu tiếng Việt, và /dev/components (LedgerTable, QuorumMeter,
   TimelockCountdown, HashChip, StampBadge, ProposalTimeline) với dữ liệu giả.
4) Dựng messages/vi.json (khoá theo miền) và script i18n:check.
Chụp ảnh 375/768/1280 (Playwright MCP) và tự phê bình theo danh sách CẤM trước khi báo xong.
```

Bước 2 — từng trang:

```
Làm trang /proposals/[id] theo docs/06. Trình bày nó như một "trang sổ cái": cột chính + cột bằng chứng.
Mọi chuỗi qua next-intl, đúng thuật ngữ docs/11 mục 5. Mô tả điểm khác biệt thiết kế của trang này
(1–2 câu) và chỉ ra bạn đã tránh những mẫu "AI mặc định" nào. Sau đó chạy /ui-review /proposals/[id].
```

```
Làm trang trang chủ "/" — KHÔNG dùng hero "Chào mừng…" + 3 thẻ icon. Mở đầu bằng số liệu thật
(tổng ủng hộ, đã giải ngân, số dư, số đề xuất đang chờ) và sơ đồ dòng tiền; hiển thị mã băm/tx nguồn cho mỗi số.
```

### Phase 5 — Console người ký

```
> /phase 5
```

```
Trang ký ưu tiên an toàn hơn thẩm mỹ (vi-ui-design mục 4). Hiển thị đủ 8 yêu cầu docs/06 mục 2 bằng tiếng Việt.
Viết e2e: nếu API trả payload bị sửa thì UI chặn ký. Dùng /ui-review /admin/signing.
```

### Phase 6 — Threat lab

```
> /phase 6
```

```
Dựng Attack Lab L1–L10. Với mỗi kịch bản xuất báo cáo tiếng Việt: "Control nào chặn — ở bước nào — lỗi/event gì".
Rồi chạy scripts/check-threat-map.ts và /security-review all.
```

### Phase 7 — Hoàn thiện

```
> /phase 7
```

```
Rà soát tiếng Việt toàn bộ: > /i18n-vi, rồi scripts/check-vi-strings.ts. Chạy e2e S1–S6. Đo KPI vào docs/10-results.md.
```

## E. Prompt "vá lỗi" thường dùng

| Tình huống                         | Prompt                                                                                                                                                                        |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI trông "giống mọi AI app"        | `Trang X đang dùng bố cục/hero/gradient mặc định. Đọc lại skill vi-ui-design mục 3. Thiết kế lại theo "Sổ cái công khai" (docs/11), giữ nguyên logic. Nêu 3 thay đổi cụ thể.` |
| Dấu tiếng Việt lỗi/chồng           | `Kiểm tra font subset vietnamese, line-height và truncate (vi-ui-design mục 2). Sửa và chụp lại ảnh với chuỗi "Ấ Ế Ổ Ữ Ự ặ ầ ễ ở ứ ợ ỵ Đ đ".`                                 |
| Còn chữ tiếng Anh                  | `> /i18n-vi` rồi `Liệt kê mọi chuỗi chưa dịch còn sót, đối chiếu thuật ngữ docs/11 mục 5.`                                                                                    |
| Claude tự đổi spec                 | `Dừng. Đây là lệch spec ở docs/0X. Hoàn tác phần đó; nếu bạn thấy spec sai hãy viết ADR đề xuất, đừng tự sửa.`                                                                |
| Code tiền/khoá có vẻ sai           | `Dùng security-reviewer review file này theo docs/04; viết test tấn công làm FAIL code hiện tại trước, rồi mới sửa.`                                                          |
| Test fail liên tục                 | `Dừng sửa mò. Đọc lỗi, nêu 3 giả thuyết, chọn cách kiểm chứng rẻ nhất, rồi mới sửa.`                                                                                          |
| Context dài, Claude "quên" quy tắc | `/compact` hoặc `/clear` rồi `Đọc lại CLAUDE.md và prompts/phase-N-*.md, tóm tắt các quy tắc bắt buộc.`                                                                       |

## F. Chạy không giao diện (tự động hoá, tuỳ chọn)

```bash
$ claude -p "Chạy /spec-check và xuất bảng lệch spec ra docs/spec-drift.md" --permission-mode plan
$ claude -p "Chạy security-reviewer cho thay đổi hiện tại, chỉ in finding mức High trở lên"
```

Không dùng `--dangerously-skip-permissions` trong repo có khoá/PII; giữ deny-list ở `.claude/settings.json`.

## G. Xử lý sự cố nhanh

| Triệu chứng                       | Cách xử lý                                                                                                      |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `/plugin marketplace add` báo lỗi | Kiểm tra mạng/Git; thử `/plugin` (menu) để thêm marketplace; cập nhật `npm update -g @anthropic-ai/claude-code` |
| Không thấy skill sau khi cài      | `/exit` → `claude --continue`; kiểm tra `/plugin` đã Enabled; skill dự án nằm ở `.claude/skills/<tên>/SKILL.md` |
| Không thấy slash command dự án    | File phải ở `.claude/commands/*.md`; mở Claude Code **tại thư mục gốc repo**                                    |
| Claude đòi quyền liên tục         | Bổ sung lệnh an toàn vào `permissions.allow`; đừng nới `deny`                                                   |
| Hardhat/circom lỗi phiên bản      | Ghi phiên bản vào `docs/adr/`, pin trong `package.json`; chạy `circom --version`                                |
| Skill bên thứ ba làm UI lệch      | `/plugin` → Disable; giữ `frontend-design` + `vi-ui-design`                                                     |
