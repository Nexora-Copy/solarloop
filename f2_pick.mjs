// F2 case picker (SPEC v1.9 section 10.2). Picks 10 records with a fixed seed from the cases ChatGPT already sealed,
// so the cases aren't chosen by the person who wrote the rules card. Writes tests/f2_cases.json (with the expected
// answers) and prints the blind list (neutral ids C01..C10, records only) for the outside reader.
// Run: node tests/f2_pick.mjs [seed]   Written by Claude Code, 15 Dec 2026.
import { readFileSync, writeFileSync } from "node:fs";

const SEED = Number(process.argv[2] ?? 20261215);
const v1 = JSON.parse(readFileSync(new URL("./sealed/chatgpt_sealed_v1.json", import.meta.url), "utf8")).triage_cases;
const wt = JSON.parse(readFileSync(new URL("./sealed/chatgpt_sealed_walkthrough_v1.json", import.meta.url), "utf8")).seal.explain_cases;
const OUTCOME = { R1: "not_suitable", R2: "not_suitable", R3: "insufficient_evidence", R4: "not_suitable", R5: "not_suitable", R6: "insufficient_evidence", R7: "potential_reuse" };

const pool = [
  ...v1.filter((c) => c.expected_outcome !== "error").map((c) => ({ source: `chatgpt_sealed_v1:${c.id}`, record: c.record, expected_outcome: c.expected_outcome, expected_rule: c.expected_rule })),
  ...wt.map((c) => ({ source: `chatgpt_sealed_walkthrough_v1:${c.id}`, record: c.record, expected_outcome: OUTCOME[c.expected_rule], expected_rule: c.expected_rule })),
];
// "hard" = several rules would match, a boundary value, or missing/conflicting evidence (named by ChatGPT in the ids).
const hard = (c) => /first-match|exactly|just-|negative|future|unknown|null|disagree|above-105|below-80/.test(c.source);

// mulberry32: a small, well-known seeded generator, so anyone can re-run the same pick.
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rnd = mulberry32(SEED);
const order = pool.map((c) => [rnd(), c]).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
let picked = order.slice(0, 10);
if (picked.filter(hard).length < 3) throw new Error(`seed ${SEED}: fewer than 3 hard cases; use another seed and log it`);
picked = picked.map((c, i) => ({ id: `C${String(i + 1).padStart(2, "0")}`, ...c }));

writeFileSync(new URL("./f2_cases.json", import.meta.url), JSON.stringify({ seed: SEED, pool_size: pool.length, hard_cases: picked.filter(hard).length, picked }, null, 1) + "\n");
console.log(JSON.stringify(picked.map((c) => ({ id: c.id, record: c.record }))));
console.error(`seed ${SEED}: picked ${picked.length} of ${pool.length}; hard ${picked.filter(hard).length}; rules ${picked.map((c) => c.expected_rule).join(",")}`);
