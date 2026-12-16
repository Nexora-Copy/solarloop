// Run ChatGPT's sealed triage + route cases against site/triage.js. Exit 1 on any failure.
import { readFileSync } from "node:fs";
import { triage, route, InputError } from "../site/triage.js";

const sealed = JSON.parse(readFileSync(new URL("./sealed/chatgpt_sealed_v1.json", import.meta.url), "utf8"));
let fails = 0;
const report = (ok, id, msg) => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"} ${id} ${msg}`); };

for (const c of sealed.triage_cases) {
  let got;
  try { const r = triage(c.record, 2026); got = { outcome: r.outcome, rule: r.rule }; }
  catch (e) { got = { outcome: e instanceof InputError ? "error" : `CRASH:${e.message}`, rule: "INPUT_VALIDATION" }; }
  const ok = got.outcome === c.expected_outcome && got.rule === c.expected_rule;
  report(ok, c.id, `got=${got.outcome}/${got.rule} expected=${c.expected_outcome}/${c.expected_rule}`);
}
for (const c of sealed.route_cases) {
  const text = route(c.outcome, c.panels).steps.join(" | ");
  const missing = c.expected_route_contains.filter((s) => !text.includes(s));
  report(missing.length === 0, c.id, missing.length ? `missing: ${missing.join(", ")} in "${text}"` : "");
}
const total = sealed.triage_cases.length + sealed.route_cases.length;
console.log(`triage+route sealed: ${total - fails}/${total}`);
process.exit(fails ? 1 : 0);
