/* global URL */

import { readFileSync } from "node:fs";
import process from "node:process";

const vi = JSON.parse(readFileSync(new URL("../messages/vi.json", import.meta.url), "utf8"));
const en = JSON.parse(readFileSync(new URL("../messages/en.json", import.meta.url), "utf8"));

let missing = 0;
let extra = 0;

function walk(viNode, enNode, path) {
  for (const [key, viValue] of Object.entries(viNode)) {
    const p = path ? `${path}.${key}` : key;
    if (!(key in enNode)) {
      process.stderr.write(`[MISSING] ${p}\n`);
      missing++;
    } else if (typeof viValue === "object" && viValue !== null && !Array.isArray(viValue)) {
      walk(viValue, enNode[key], p);
    }
  }
  for (const key of Object.keys(enNode)) {
    const p = path ? `${path}.${key}` : key;
    if (!(key in viNode)) {
      process.stderr.write(`[EXTRA in en] ${p}\n`);
      extra++;
    }
  }
}

walk(vi, en, "");

if (missing === 0 && extra === 0) {
  process.stdout.write("i18n:check OK — vi.json và en.json đồng bộ khoá.\n");
  process.exit(0);
}

process.stderr.write(`\ni18n:check FAILED — ${missing} thiếu trong en, ${extra} thừa trong en.\n`);
process.exit(1);
