import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const vi = JSON.parse(readFileSync(new URL("../messages/vi.json", import.meta.url), "utf8"));
const en = JSON.parse(readFileSync(new URL("../messages/en.json", import.meta.url), "utf8"));

let missing = 0;
let extra = 0;

function walk(viNode, enNode, path) {
  for (const [key, viValue] of Object.entries(viNode)) {
    const p = path ? `${path}.${key}` : key;
    if (!(key in enNode)) {
      console.error(`[MISSING] ${p}`);
      missing++;
    } else if (typeof viValue === "object" && viValue !== null && !Array.isArray(viValue)) {
      walk(viValue, enNode[key], p);
    }
  }
  for (const key of Object.keys(enNode)) {
    const p = path ? `${path}.${key}` : key;
    if (!(key in viNode)) {
      console.error(`[EXTRA in en] ${p}`);
      extra++;
    }
  }
}

walk(vi, en, "");

if (missing === 0 && extra === 0) {
  console.log("i18n:check OK — vi.json và en.json đồng bộ khoá.");
  process.exit(0);
}

console.error(`\ni18n:check FAILED — ${missing} thiếu trong en, ${extra} thừa trong en.`);
process.exit(1);
