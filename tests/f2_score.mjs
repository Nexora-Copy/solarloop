// F2 scorer (SPEC v1.9 section 10.2): compares an outside reader's answers with the sealed expected answers.
// Pass = at least 9 of 10 with the same outcome AND the same rule (threshold set in file 10 on 14 Dec, before the test).
// Run: node tests/f2_score.mjs <answers.json>     Written by Claude Code, 15 Dec 2026.
import { readFileSync } from "node:fs";
import { LABELS } from "../site/triage.js";

const picks = JSON.parse(readFileSync(new URL("./f2_cases.json", import.meta.url), "utf8")).picked;
const ans = JSON.parse(readFileSync(process.argv[2], "utf8")).answers;
const byLabel = Object.fromEntries(Object.entries(LABELS).map(([k, v]) => [v.toLowerCase(), k]));
let same = 0;
for (const c of picks) {
  const a = ans.find((x) => x.id === c.id);
  const outcome = a ? byLabel[String(a.outcome).trim().toLowerCase()] : undefined;
  const ok = a && outcome === c.expected_outcome && a.rule === c.expected_rule;
  if (ok) same++;
  console.log(`${ok ? "SAME" : "DIFF"} ${c.id} expected ${c.expected_outcome}/${c.expected_rule} got ${a ? `${outcome ?? a.outcome}/${a.rule}` : "nothing"}${a && a.unclear ? ` · unclear: ${a.unclear}` : ""}`);
}
console.log(`F2: ${same}/${picks.length} same outcome and rule → ${same >= 9 ? "PASS (card is clear enough)" : "FAIL (rewrite the card, re-run on NEW picks)"}`);
process.exit(same >= 9 ? 0 : 1);
