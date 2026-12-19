// Runs ChatGPT's sealed F3 v2 answer key (SPEC section 12) against site/f3.js. Written by Claude Code, 15 Dec 2026.
// The key's hash is checked first: a changed key fails before any case runs.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { parseNumbers, checkShown, checkPieces } from "../site/f3.js";

const SEALED = new URL("./sealed/chatgpt_sealed_f3v2_v1.json", import.meta.url);
const HASH = "2e47457dfaca8c31b09580e0b2d61117f6992bed55c8d6fffbfca10df1390ea9";
const raw = readFileSync(SEALED, "utf8");
const h = createHash("sha256").update(raw).digest("hex");
const fails = [];
let pass = 0, total = 1;
if (h === HASH) pass++; else fails.push(`hash ${h} != sealed ${HASH}`);
const key = JSON.parse(raw);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const run = (id, got, want) => { total++; if (same(got, want)) pass++; else fails.push(`${id}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); };
const safe = (f) => { try { return f(); } catch (e) { return `THREW ${e.message}`; } };
// Disputed cases (tests/sealed/f3v2_disputes.json): a third family judged them blind against the spec text. The
// sealed key is never edited; for these ids the decided answer is required instead, and the count is printed apart.
// Pinned (fresh reviewer, finding 5): the disputes file can't grow or change without editing this line on purpose.
const DISPUTES_HASH = "50fbd47f62f5508080ec61e044e094beda06a1789edf06c678648431901dac69";
const dispRaw = readFileSync(new URL("./sealed/f3v2_disputes.json", import.meta.url), "utf8");
total++; if (createHash("sha256").update(dispRaw).digest("hex") === DISPUTES_HASH) pass++; else fails.push("the disputes file changed (its sha256 is pinned)");
const disputes = JSON.parse(dispRaw).cases;
total++; if (disputes.length === 5) pass++; else fails.push(`expected 5 disputed cases, found ${disputes.length}`);
const decided = new Map(disputes.map((d) => [d.case, d]));
const all = [...key.parseNumbers, ...key.checkShown, ...key.checkPieces];
for (const d of disputes) {  // the dispute file must quote the sealed answer exactly, or it is refused
  const c = all.find((x) => x.id === d.case);
  total++; if (c && same(c.expect, d.sealed)) pass++; else fails.push(`dispute ${d.case} does not quote the sealed answer`);
}
let agree = 0, disputed = 0;
const want = (c) => { if (decided.has(c.id)) { disputed++; return decided.get(c.id).decided; } agree++; return c.expect; };
for (const c of key.parseNumbers) run(c.id, safe(() => parseNumbers(c.text)), want(c));
for (const c of key.checkShown) run(c.id, safe(() => checkShown(c.shown)), want(c));
for (const c of key.checkPieces) run(c.id, safe(() => checkPieces(c.pieces, c.data)), want(c));
for (const f of fails) console.log("FAIL " + f);
console.log(`F3 v2 sealed: ${pass}/${total} (${agree} cases = ChatGPT's key; ${disputed} disputed, decided by a blind DeepSeek referee / SPEC v1.14)`);
process.exit(pass === total ? 0 : 1);
