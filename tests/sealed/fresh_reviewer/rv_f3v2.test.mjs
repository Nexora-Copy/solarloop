// Regressions from the fresh reviewer's attack on F3 v2 (15 Dec 2026, 15 findings), written BEFORE the fixes.
// Each case is the reviewer's own failing input; the expected answer is what SPEC v1.15 requires.
// Written by Claude Code (the fixer; weaker than an outside author: register A2). Page-level regressions:
// rv_f3v2_page.json (planted errors with the exact code each must raise).
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseNumbers, checkShown, checkPieces } from "../../../site/f3.js";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url)); // decoded: the folder name has spaces
const fails = []; let pass = 0, total = 0;
const eq = (id, got, want) => { total++; if (JSON.stringify(got) === JSON.stringify(want)) pass++; else fails.push(`${id}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); };
const codes = (pieces, data) => { try { return checkPieces(pieces, data).failures.map((f) => f.code); } catch (e) { return ["THREW " + e.message]; } };

const FACT = (value, digits, unit = "t", type = "observed") => ({ value, digits, unit, type, geography: "Flanders", period: "2024", source: "S", transformation: "none", limitation: "L" });
const facts = { fee: FACT(1.5, 2, "€ per panel"), dc: FACT(1.21, 2, "DC/AC ratio", "assumed"), wa: FACT(5.3759, 4, "shape factor", "assumed"), pvcycle_flanders_2024: FACT(1305, undefined, "t") };
const results = { series: { "regular|r=1.21|survivor=off": { "2024": 1218.2, "2030": 5910.1, "2040": 24150.4 } }, input: { installations: 1137152 }, cleaning: { rows_read: 1139531 } };
const calcMap = JSON.parse(readFileSync(join(ROOT, "tests/f3_calc_map.json"), "utf8"));
const counts = { real: { decided: { potential_reuse: { n: 3, panels: 30 } } } };
const data = { facts, samples: [], results, citeTexts: [], calcMap, counts };
const K = "regular|r=1.21|survivor=off";

// Finding 1: fewer decimals than declared must fail (facts exact; calc declares data-digits).
eq("F1a fee 1.5 shown as 2", codes([{ kind: "fact", id: "fee", cls: "observed", text: "2 € per panel", unit_shown: true }], data), ["SHOWN_DECIMALS"]);
eq("F1b dcac 1.21 shown as 1", codes([{ kind: "fact", id: "dc", cls: "assumed", text: "1", unit_shown: false }], data), ["SHOWN_DECIMALS"]);
eq("F1c alpha 5.3759 shown as 5", codes([{ kind: "fact", id: "wa", cls: "assumed", text: "5", unit_shown: false }], data), ["SHOWN_DECIMALS"]);
eq("F1d fact exact still fine", codes([{ kind: "fact", id: "dc", cls: "assumed", text: "1.21", unit_shown: false }], data), []);
const ratioFrom = `ratio:res:/series/${K}/2024|fact:pvcycle_flanders_2024`;
eq("F1e ratio 0.9335 shown 1× with digits 1", codes([{ kind: "calc", key: `ratio|${K}`, cls: "calculated", text: "1×", value: 1218.2 / 1305, from: ratioFrom, unit: "×", digits: 1 }], data), ["CALC_DECIMALS"]);
eq("F1f calc without declared digits", codes([{ kind: "calc", key: `ratio|${K}`, cls: "calculated", text: "0.9×", value: 1218.2 / 1305, from: ratioFrom, unit: "×" }], data), ["CALC_DECIMALS"]);
eq("F1g ratio right", codes([{ kind: "calc", key: `ratio|${K}`, cls: "calculated", text: "0.9×", value: 1218.2 / 1305, from: ratioFrom, unit: "×", digits: 1 }], data), []);

// Finding 2: page-declared provenance.
eq("F2a bare count", codes([{ kind: "calc", key: "real-n|decided|potential_reuse", cls: "calculated", text: "999", value: 999, from: "count", digits: 0 }], data), ["CALC_SOURCE_BAD"]);
eq("F2b count recomputed", codes([{ kind: "calc", key: "real-n|decided|potential_reuse", cls: "calculated", text: "999", value: 999, from: "count:/real/decided/potential_reuse/n", digits: 0 }], data), ["CALC_SOURCE_MISMATCH"]);
eq("F2c count right", codes([{ kind: "calc", key: "real-n|decided|potential_reuse", cls: "calculated", text: "3", value: 3, from: "count:/real/decided/potential_reuse/n", digits: 0 }], data), []);
eq("F2d step 1e6", codes([{ kind: "calc", key: `${K}|2030`, cls: "calculated", text: "≈0 t", value: 5910.1, from: `res:/series/${K}/2030`, approxStep: 1e6, unit: "t", near: "2030" }], data), ["APPROX_STEP_BAD"]);
eq("F2e step -10", codes([{ kind: "calc", key: `${K}|2030`, cls: "calculated", text: "≈5,910 t", value: 5910.1, from: `res:/series/${K}/2030`, approxStep: -10, unit: "t", near: "2030" }], data), ["APPROX_STEP_BAD"]);

// Finding 3: calc key, source, class and label are tied by an allowlist (tests/f3_calc_map.json).
eq("F3a label 2030 key 2030 points at 2040", codes([{ kind: "calc", key: `${K}|2030`, cls: "calculated", text: "≈24,150 t", value: 24150.4, from: `res:/series/${K}/2040`, approxStep: 10, unit: "t", near: "2030" }], data), ["CALC_MAP_MISMATCH"]);
eq("F3b rows_read points at installations", codes([{ kind: "calc", key: "rows_read", cls: "observed", text: "1,137,152", value: 1137152, from: "res:/input/installations", digits: 0 }], data), ["CALC_MAP_MISMATCH"]);
eq("F3c model series tagged observed", codes([{ kind: "calc", key: `${K}|2030`, cls: "observed", text: "≈5,910 t", value: 5910.1, from: `res:/series/${K}/2030`, approxStep: 10, unit: "t", near: "2030" }], data), ["CALC_MAP_MISMATCH"]);
eq("F3d label next to it says another year", codes([{ kind: "calc", key: `${K}|2040`, cls: "calculated", text: "≈24,150 t", value: 24150.4, from: `res:/series/${K}/2040`, approxStep: 10, unit: "t", near: "2030" }], data), ["CALC_LABEL_MISMATCH"]);
eq("F3e unknown calc key", codes([{ kind: "calc", key: "made_up", cls: "calculated", text: "5", value: 5, from: "res:/input/installations", digits: 0 }], data), ["CALC_UNMAPPED"]);
eq("F3f series right", codes([{ kind: "calc", key: `${K}|2030`, cls: "calculated", text: "≈5,910 t", value: 5910.1, from: `res:/series/${K}/2030`, approxStep: 10, unit: "t", near: "2030" }], data), []);

// Finding 6: rule text with an expected text from the sealed functions.
eq("F6a route sentence with a pooled number", codes([{ kind: "rule", text: "bring the 40 panel(s) to a collection point", nums: [12, 40], expected: "bring the 12 panel(s) to a collection point" }], data), ["RULE_TEXT_MISMATCH"]);
eq("F6b date in rule text", codes([{ kind: "rule", text: "book a pickup before 2099-13-45", nums: [12] }], data), ["RULE_NUMBER"]);

// Finding 7: text before the number, and a unit inside a no-unit span.
eq("F7a prefix '<'", codes([{ kind: "fact", id: "pvcycle_flanders_2024", cls: "observed", text: "<1,305 t", unit_shown: true }], data), ["SHOWN_PREFIX"]);
eq("F7b prefix 'over'", codes([{ kind: "fact", id: "pvcycle_flanders_2024", cls: "observed", text: "over 1,305 t", unit_shown: true }], data), ["SHOWN_PREFIX"]);
eq("F7c unit text in a no-unit span", codes([{ kind: "fact", id: "pvcycle_flanders_2024", cls: "observed", text: "1,305 kg", unit_shown: false }], data), ["UNIT_MISMATCH"]);

// Finding 8: axis outside the chart, implausible ticks, nested typed elements.
eq("F8a y axis outside the chart svg", codes([{ kind: "axis", axis: "y", text: "999,999", svg: false }], data), ["AXIS_BAD"]);
eq("F8b y tick far above the series", codes([{ kind: "axis", axis: "y", text: "241,500", svg: true, seriesMax: 24150.4 }], data), ["AXIS_BAD"]);
eq("F8c y tick fine", codes([{ kind: "axis", axis: "y", text: "25,000", svg: true, seriesMax: 24150.4 }], data), []);
eq("F8d nested typed element", codes([{ kind: "nested", text: "1,305 t" }], data), ["NESTED_TYPED"]);

// Finding 13: non-ASCII digits.
eq("F13a Arabic-Indic digits", parseNumbers("١٣٠٥ t collected").errors.length > 0, true);
eq("F13b fullwidth digits", parseNumbers("€１.５０").errors.length > 0, true);
eq("F13c plain piece with Arabic-Indic digits", codes([{ kind: "plain", text: "١٣٠٥ t collected" }], data), ["UNTYPED"]);

// Finding 15: false alarms.
eq("F15a approx float", checkShown({ text: "≈0.7", value: 0.7, approxStep: 0.1 }), null);
eq("F15b non-breaking space before the unit", checkShown({ text: "80 %", value: 80, digits: 0, unit: "%" }), null);

// Finding 5: the disputes file is pinned; a forged dispute must fail the sealed runner.
{
  const d = mkdtempSync(join(process.env.TMPDIR || "/tmp", "rvf3."));
  for (const p of ["site", "tests", "tests/sealed"]) mkdirSync(join(d, p), { recursive: true });
  for (const p of ["site/f3.js", "tests/f3_sealed.test.mjs", "tests/sealed/chatgpt_sealed_f3v2_v1.json"]) copyFileSync(join(ROOT, p), join(d, p));
  const disp = JSON.parse(readFileSync(join(ROOT, "tests/sealed/f3v2_disputes.json"), "utf8"));
  const key = JSON.parse(readFileSync(join(ROOT, "tests/sealed/chatgpt_sealed_f3v2_v1.json"), "utf8"));
  const s03 = key.checkShown.find((c) => c.id === "S03");
  disp.cases.push({ case: "S03", sealed: s03.expect, decided: null, basis: "forged" });
  writeFileSync(join(d, "tests/sealed/f3v2_disputes.json"), JSON.stringify(disp));
  const r = spawnSync("node", [join(d, "tests/f3_sealed.test.mjs")], { encoding: "utf8" });
  eq("F5 forged dispute refused", r.status, 1);
}

// Findings 4, 11, 12: the page script. A fake Chrome stands in (F3_CHROME); the script must rebuild the test copy first.
{
  const d = mkdtempSync(join(process.env.TMPDIR || "/tmp", "rvf3c."));
  const fake = (name, body) => { const p = join(d, name); writeFileSync(p, "#!/bin/sh\n" + body + "\n"); chmodSync(p, 0o755); return p; };
  const run = (chrome) => spawnSync("sh", [join(ROOT, "tests/f3_page.sh")], { encoding: "utf8", env: { ...process.env, F3_CHROME: chrome } });
  // The fake Chrome prints a saved DOM file (an echo broke on the apostrophe in a planted error's name: harness fix only).
  let nDom = 0;
  const res = (o) => { const f = join(d, `dom${nDom++}.html`); writeFileSync(f, `<html><body><pre id="f3-result" hidden>${JSON.stringify(o).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;")}</pre></body></html>`); return `cat "${f}"`; };
  // harness update 16 Dec (v1.17): "a full good result" includes the planted errors of tests/f3_gaps_planted.json too
  const planted = [...JSON.parse(readFileSync(join(ROOT, "tests/sealed/fresh_reviewer/rv_f3v2_page.json"), "utf8")).planted,
    ...JSON.parse(readFileSync(join(ROOT, "tests/f3_gaps_planted.json"), "utf8")).planted,
    ...JSON.parse(readFileSync(join(ROOT, "tests/sealed/fresh_reviewer/rv3_page.json"), "utf8")).planted];  // harness update v1.18
  const good = { ok: true, checked: 200, failures: [], restored: true, selfTest: planted.map((p) => ({ name: p.name, caught: true, codes: [p.code], expected: p.code })),
    states: Array.from({ length: 52 }, (_, i) => ({ name: `state ${i}`, ok: true })) };  // harness update v1.18: a full good result has the clicked states
  eq("F4a Chrome ran, no result -> FAIL (1)", run(fake("c1", "echo '<html><body>loaded</body></html>'")).status, 1);
  eq("F4b Chrome could not start -> NOT RUN (2)", run(fake("c2", "exit 21")).status, 2);
  eq("F11a empty self-test -> FAIL (1)", run(fake("c3", res({ ...good, selfTest: [] }))).status, 1);
  eq("F11b too few pieces -> FAIL (1)", run(fake("c4", res({ ...good, checked: 3 }))).status, 1);
  eq("F11c a planted error caught with the wrong code -> FAIL (1)", run(fake("c5", res({ ...good, selfTest: good.selfTest.map((t, i) => i ? t : { ...t, codes: ["UNTYPED"] }) }))).status, 1);
  eq("F11d a full good result -> PASS (0)", run(fake("c6", res(good))).status, 0);
  const st = readFileSync(join(ROOT, "tests/f3_page.sh"), "utf8");
  eq("F12 the page script rebuilds the test copy first", /build_single\.py --f3/.test(st), true);
}

for (const f of fails) console.log("FAIL " + f);
console.log(`F3 v2 reviewer regressions: ${pass}/${total}`);
process.exit(pass === total ? 0 : 1);
