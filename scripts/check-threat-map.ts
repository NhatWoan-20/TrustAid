// scripts/check-threat-map.ts — P6: Kiểm tra bảng ánh xạ Threat → Test (docs/07 §2).
// Đọc bảng mục 2, trích tên test (gợi ý), chuẩn hóa, rồi tìm trong contracts/test +
// backend/test xem có it()/describe() khớp. In báo cáo, exit 1 nếu có threat thiếu test.
// Chạy: npx tsx scripts/check-threat-map.ts

import { readFileSync } from "fs";
import { readdirSync } from "fs";
import { statSync } from "fs";
import { join } from "path";

const DOC_PATH = join(__dirname, "..", "docs", "07-testing-and-assurance.md");
const TEST_DIRS = [
  join(__dirname, "..", "contracts", "test"),
  join(__dirname, "..", "backend", "test"),
];

function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[_\s\-/\(\)\.,“”"'’]/g, "")
    .trim();
}

// ── Đọc bảng mục 2 ──
const doc = readFileSync(DOC_PATH, "utf8");
const section2 = doc.split("## 2.")[1]?.split("## 3.")[0] ?? "";

const rows: Array<{ threat: string; tests: string[] }> = [];
for (const line of section2.split("\n")) {
  const m = line.match(/^\s*\|([^|]+?)\|([^|]*?)\|/);
  if (!m) continue;
  const threat = m[1].trim();
  const testsCell = m[2].trim();
  if (!threat || threat === "Threat/SR" || /^[-:\s]+$/.test(threat)) continue;

  const tests = testsCell
    .split(",")
    .map((t) => t.replace(/[*/`]/g, "").trim())
    .filter(Boolean);
  rows.push({ threat, tests });
}

// ── Thu thập tất cả tên it()/describe() trong tất cả test dir ──
const itNames: string[] = [];
function walkDir(dir: string) {
  try {
    for (const f of readdirSync(dir)) {
      const full = join(dir, f);
      try {
        if (statSync(full).isDirectory()) {
          walkDir(full);
        } else if (f.endsWith(".ts")) {
          try {
            let src = readFileSync(full, "utf8");
            // Loại bỏ comment // và /*...*/
            src = src.replace(/\/\/[^\n]*/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ");
            const BT = String.fromCharCode(96);
            for (const m of src.matchAll(/it\s*\((["'])(.*?)\1\s*,/g)) {
              itNames.push(m[2]);
            }
            for (const m of src.matchAll(/describe\s*\((["'])(.*?)\1\s*,/g)) {
              itNames.push(m[2]);
            }
            for (const m of src.matchAll(new RegExp(`it\\s*\\(${BT}(.*?)${BT}\\s*,`, "g"))) {
              itNames.push(m[1]);
            }
            for (const m of src.matchAll(new RegExp(`describe\\s*\\(${BT}(.*?)${BT}\\s*,`, "g"))) {
              itNames.push(m[1]);
            }
          } catch {}
        }
      } catch {}
    }
  } catch {}
}
for (const TEST_DIR of TEST_DIRS) walkDir(TEST_DIR);

// ── Từ khóa ánh xạ từ tên gợi ý (snake_case) → các từ khóa xuất hiện trong tên test thực ──
// Các tên gợi ý trong docs/07 §2 dùng snake_case tiếng Anh, còn tên test thực dùng
// tiếng Việt / tiếng Anh mô tả. Mapping này nối hai bên.
const KEYWORD_MAP: Record<string, string[]> = {
  collusion_3of5_cannot_exceed_T1: ["3/5", "tier1", "t1", "100tr", "duyệt", "quorum"],
  tiered_quorum_requires_4of5_for_T2: ["4/5", "tier2", "t2", "900tr", "quorumnotmet"],
  guardian_veto_blocks_execute: ["veto", "guardian"],
  auditor_flag_extends_eta: ["flag", "auditor"],
  proposer_cannot_approve_own: ["proposer", "approveown", "proposercannotapprove"],
  structuring_blocked_by_daily_limit: ["dailylimit", "sameday", "overdailylimit"],
  category_cap_enforced: ["categorycap", "overcategorycap", "cap"],
  registry_update_needs_4of5_48h: ["registryroot", "setregistryroot"],
  revoked_root_blocks_execute: ["revokedroot", "isrootvalid", "root"],
  set_config_needs_4of5_and_delay: ["4/5", "4of5", "setmaxsigners", "config"],
  cannot_lower_below_min_threshold: ["minsignersrequired", "minsigners", "threshold"],
  auditlog_tamper_detected: ["tamper", "auditlog", "verifyauditchain"],
  anchor_matches_chain: ["auditchain", "verifyauditchain", "hashchain"],
  no_pii_in_logs_api_chain: ["pii", "canary", "redact"],
  typed_data_review_shows_all_fields: ["eip-712", "approvebysig", "typeddata"],
  removed_signer_approval_invalid: ["removedsigner", "approvalnolongercounts", "validapprovals"],
  attacker_with_M_keys_still_blocked_by_timelock_and_veto: ["veto", "guardian", "timelock"],
  loss_capped_by_limits: ["dailylimit", "overdailylimit", "overbudget", "overcategorycap"],
  guardian_cannot_move_funds: ["notguardian", "emergencyremovenotguardian", "notaguardian"],
  unpause_only_by_proposal: ["unpause", "proposal"],
  relayer_has_no_roles: ["relayer", "hasrole", "noroled"],
  deployer_renounced_all: ["renouncer", "renounced", "defaultadmin"],
  signature_not_replayable_across_proposal_chain_contract: [
    "eip-712",
    "approvebysig",
    "badsignature",
  ],
  nullifier_single_use: ["nullifier", "singleuse"],
  nullifier_released_on_cancel: ["cancel", "nullifier", "cancelled"],
  emergency_remove_only_remove_rate_limited_not_below_threshold: [
    "emergencyremove",
    "ratelimited",
    "belowthreshold",
  ],
  circuit_rejects_: ["circuit", "reject"],
  verifier_rejects_modified_payout_evidence_root_amount: ["invalidproof", "verifier", "proof"],
  indexer_reorg_rollback_replay: ["indexer", "reorg"],
  upload_rejects_bad_mime_oversize_zipbomb: ["mime", "rejects", "evidence", "upload"],
};

// Nếu một tên gợi ý có ký tự đại diện (*), tách phần cố định để tra KEYWORD_MAP.
function suggestToKeywords(suggest: string): string[] {
  // Loại bỏ (e2e), (canary), (≥10)…
  const base = suggest.replace(/\s*\([^)]*\)\s*$/, "").trim();
  const mapped = KEYWORD_MAP[base];
  if (mapped) return mapped;

  // Fallback: tách snake_case thành các từ, lọc stop words
  const stopWords = new Set([
    "and",
    "or",
    "for",
    "to",
    "by",
    "in",
    "of",
    "needs",
    "only",
    "not",
    "on",
  ]);
  return base
    .split("_")
    .filter((w) => w.length > 0 && !stopWords.has(w))
    .map((w) => w.toLowerCase());
}

// Kiểm tra một tên test thực có chứa ít nhất một từ khóa
// Cả tên test và từ khóa đều được chuẩn hóa trước khi so sánh.
function matches(name: string, keywords: string[]): boolean {
  const n = norm(name);
  return keywords.some((k) => n.includes(norm(k)));
}

// ── Kiểm tra từng threat ──
let missing = 0;
console.log("=== Kiểm tra ánh xạ Threat → Test (docs/07 §2) ===\n");
for (const row of rows) {
  const notFound: string[] = [];
  const found: string[] = [];
  for (const suggest of row.tests) {
    const keywords = suggestToKeywords(suggest);
    const ok = itNames.some((name) => matches(name, keywords));
    (ok ? found : notFound).push(suggest);
  }
  if (notFound.length > 0) {
    missing++;
    console.log(`✗ ${row.threat}`);
    for (const t of notFound) console.log(`     thiếu test: "${t}"`);
    for (const t of found) console.log(`     ✓ "${t}"`);
  } else {
    console.log(`✓ ${row.threat} (${found.length}/${row.tests.length} test có sẵn)`);
  }
}

console.log(`\nTổng: ${rows.length} threat, ${missing} threat thiếu test.`);
process.exit(missing > 0 ? 1 : 0);
