// Run ChatGPT's SEALED §11 cases (tests/sealed/chatgpt_sealed_outcome_v1.json) against site/outcome.js.
// Written by Claude Code BEFORE site/outcome.js existed (rule 19c). "error" passes only with InputError. Exit 1 on failure.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { InputError } from "../site/triage.js";
import { checkOutcome, summarize } from "../site/outcome.js";

const file = JSON.parse(readFileSync(new URL("./sealed/chatgpt_sealed_outcome_v1.json", import.meta.url), "utf8"));
let fails = 0, n = 0;
const report = (ok, id, msg = "") => { n++; if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"} ${id} ${ok ? "" : msg}`); };
// key order doesn't matter; values do
const canon = (x) => (Array.isArray(x) ? x.map(canon) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, canon(x[k])])) : x);
const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
const run = (fn) => { try { return { v: fn() }; } catch (e) { return { e }; } };

const h = createHash("sha256").update(JSON.stringify(file.seal)).digest("hex");
report(h === "fd0ff307957fbd4dc6ac61a299b97496bac11ba4fce04eba0542edef47000070", "SEAL-HASH", h);

for (const c of file.seal.check_cases) {
  const r = run(() => checkOutcome(c.decision, c.report));
  if (c.expected_status === "error") { report(r.e instanceof InputError, c.id, r.e ? `threw ${r.e.constructor.name}` : `returned ${JSON.stringify(r.v)}`); continue; }
  const ok = !r.e && r.v.status === c.expected_status && typeof r.v.reason === "string" && r.v.reason.trim().length > 0;
  report(ok, c.id, r.e ? `threw ${r.e.message}` : `got ${JSON.stringify(r.v)}`);
}
for (const c of file.seal.summarize_cases) {
  const r = run(() => summarize(c.batches));
  if (c.expected === "error") { report(r.e instanceof InputError, c.id, r.e ? `threw ${r.e.constructor.name}` : "returned"); continue; }
  report(!r.e && same(r.v, c.expected), c.id, r.e ? `threw ${r.e.message}` : `got ${JSON.stringify(r.v)}`);
}
console.log(`outcome sealed: ${n - fails}/${n}`);
process.exit(fails ? 1 : 0);
