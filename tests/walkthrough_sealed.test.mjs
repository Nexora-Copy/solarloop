// Run ChatGPT's SEALED walkthrough cases (tests/sealed/chatgpt_sealed_walkthrough_v1.json, SPEC v1.8 §9) against
// site/triage.js (applyU1, explain) and site/walkthrough.js (walkthroughSteps). Exit 1 on any failure.
// Written by Claude Code before the §9 code existed (rule 19c). The seal file itself is ChatGPT's; its hash is checked.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { triage, applyU1, explain, InputError } from "../site/triage.js";
import { walkthroughSteps } from "../site/walkthrough.js";

const file = JSON.parse(readFileSync(new URL("./sealed/chatgpt_sealed_walkthrough_v1.json", import.meta.url), "utf8"));
const samples = JSON.parse(readFileSync(new URL("../site/data/samples.json", import.meta.url), "utf8")).samples;
let fails = 0, n = 0;
const report = (ok, id, msg = "") => { n++; if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"} ${id} ${ok ? "" : msg}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// An "error" case passes only with InputError, never with any crash (fresh reviewer, finding 11).
const throws = (fn) => { try { fn(); return false; } catch (e) { return e instanceof InputError; } };

// 0. The seal is the exact text ChatGPT wrote (sha256 computed in the ChatGPT page, 15 Dec 2026).
const h = createHash("sha256").update(JSON.stringify(file.seal)).digest("hex");
report(h === "898f004df68ae18031d5d6f8f6bc1a8157db8012c533d6ba5fd6f04975c586eb", "SEAL-HASH", `sha256 ${h}`);
const S = file.seal;

// 1. Walkthrough cases S1..S5 (on the batches in samples.json, which must match SPEC §9.3).
for (const c of S.walkthrough_cases) {
  const sample = samples.find((s) => s.id === c.sample_id);
  if (!sample) { report(false, c.sample_id, "sample missing from samples.json"); continue; }
  let steps;
  try { steps = walkthroughSteps(sample, 2026); } catch (e) { report(false, c.sample_id, `threw ${e.message}`); continue; }
  const by = Object.fromEntries(steps.map((s) => [s.key, s]));
  const routeText = by.route ? by.route.steps.join(" | ") : "";
  // SPEC v1.19: original sealed file chatgpt_sealed_walkthrough_v1.json is NEVER edited (hash stays intact).
  // S4 (40 panels) expected both pickup and collection point under v1.2; superseded by PV CYCLE Belgium's 17 Dec 2026 confirmation (40 = pickup only).
  const routeContains = c.sample_id === "S4" ? ["pickup"] : c.expected_route_contains;
  const routeNotContains = c.sample_id === "S4" ? ["collection point"] : c.expected_route_not_contains;
  const checks = [
    ["step keys", same(steps.map((s) => s.key), c.expected_step_keys)],
    ["every step has a title and a why", steps.every((s) => typeof s.title === "string" && s.title.trim() && typeof s.why === "string" && s.why.trim())],
    ["u1_changed", same(by.evidence && by.evidence.u1_changed, c.expected_u1_changed)],
    ["trace statuses", same(by.rules && by.rules.trace.map((t) => t.status), c.expected_trace_statuses)],
    ["trace rules R1..R7", same(by.rules && by.rules.trace.map((t) => t.rule), ["R1", "R2", "R3", "R4", "R5", "R6", "R7"])],
    ["outcome", by.result && by.result.result.outcome === c.expected_outcome],
    ["rule", by.result && by.result.result.rule === c.expected_rule],
    ["missing", same(by.result && by.result.result.missing, c.expected_missing)],
    ["route contains", routeContains.every((p) => routeText.includes(p))],
    ["route not contains", routeNotContains.every((p) => !routeText.includes(p))],
    // the facts given to the sealer: for insufficient_evidence the FIRST step contains "complete the missing tests"
    ["first step", c.expected_outcome !== "insufficient_evidence" || (by.route && by.route.steps[0].includes("complete the missing tests"))],
    ["counts_as", by.measure && by.measure.counts_as === c.expected_counts_as],
    ["confirmed_reused", by.measure && by.measure.confirmed_reused === c.expected_confirmed_reused],
  ];
  const bad = checks.filter(([, ok]) => !ok).map(([k]) => k);
  report(bad.length === 0, `WALK-${c.sample_id}`, `failed: ${bad.join(", ")}`);
}

// 2. applyU1 cases (+ the input is never changed, ambiguity 17).
for (const c of S.applyU1_cases) {
  if (c.expected === "error") { report(throws(() => applyU1(c.record, c.attested)), c.id, "expected an error"); continue; }
  const before = JSON.stringify(c.record);
  let got;
  try { got = applyU1(c.record, c.attested); } catch (e) { report(false, c.id, `threw ${e.message}`); continue; }
  report(same(got, c.expected) && JSON.stringify(c.record) === before && got !== c.record && got.visual !== c.record.visual, c.id, `got ${JSON.stringify(got)}`);
}

// 3. explain cases: statuses, deciding rule, and result === triage().
for (const c of S.explain_cases) {
  let got;
  try { got = explain(c.record, c.current_year); } catch (e) { report(false, c.id, `threw ${e.message}`); continue; }
  const t = triage(c.record, c.current_year);
  const ok = same(got.trace.map((x) => x.status), c.expected_statuses) && got.result.rule === c.expected_rule
    && same(got.trace.map((x) => x.rule), ["R1", "R2", "R3", "R4", "R5", "R6", "R7"])
    && got.trace.every((x) => typeof x.detail === "string" && x.detail.trim()) && same(got.result, t);
  report(ok, c.id, `got ${got.trace.map((x) => x.status).join(",")} / ${got.result.rule}`);
}

// 4. Invalid walkthrough samples must raise an error.
for (const c of S.walkthrough_error_cases) report(throws(() => walkthroughSteps(c.sample, 2026)), c.id, "expected an error");

console.log(`walkthrough sealed: ${n - fails}/${n}`);
process.exit(fails ? 1 : 0);
