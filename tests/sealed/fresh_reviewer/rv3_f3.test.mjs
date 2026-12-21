// Regressions from reviewers 2 and 3 (final cycle, 16 Dec 2026), written BEFORE the fixes, from their reproduced inputs.
// Covers the MUST-FIX list of reviewer 3 (2 units, 3 chart x/years/obs period, 4 settings, 5+N1 citations, 6 list counts)
// at the pure-function level; the page-level parts (clicked states, planted errors) are in rv3_page.json.
// Written by Claude Code (the fixer; weaker than an outside author: register A2).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { checkPieces } from "../../../site/f3.js";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const fails = []; let pass = 0, total = 0;
const eq = (id, got, want) => { total++; if (JSON.stringify(got) === JSON.stringify(want)) pass++; else fails.push(`${id}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); };
const codes = (pieces, data) => { try { return checkPieces(pieces, data).failures.map((f) => f.code); } catch (e) { return ["THREW " + e.message]; } };

const F = (value, unit, period = "2024", type = "observed") => ({ value, unit, type, geography: "Flanders", period, source: `src ${unit}`, transformation: "none", limitation: "lim" });
const facts = { pvcycle_flanders_2024: F(1305, "t"), weibull_T: F(30, "years", "all cohorts", "assumed") };
const K = "regular|r=1.21|survivor=off";
const results = { years: [2020, 2022, 2024], series: { [K]: { "2020": 0, "2022": 100, "2024": 200 } }, input: { installations: 1137152 }, cleaning: { rows_read: 1139531 } };
const calcMap = JSON.parse(readFileSync(join(ROOT, "tests/f3_calc_map.json"), "utf8"));
const data = { facts, samples: [], results, citeTexts: [`${facts.pvcycle_flanders_2024.source}. ${facts.pvcycle_flanders_2024.limitation}`, `${facts.weibull_T.source}. ${facts.weibull_T.limitation}`, "route source A"], calcMap, counts: {} };
const series = (extra) => ({ kind: "calc", key: `${K}|2022`, cls: "calculated", text: "≈100 t", value: 100, from: `res:/series/${K}/2022`, approxStep: 10, unit: "t", near: "2022", selected: K, ...extra });

// Finding 2: units fixed by the calc map
eq("R2a tonnage shown in MW", codes([series({ text: "≈100 MW", unit: "MW" })], data), ["CALC_MAP_MISMATCH"]);
eq("R2b installations shown as tonnes", codes([{ kind: "calc", key: "installations", cls: "observed", text: "1,137,152 tonnes", value: 1137152, from: "res:/input/installations", digits: 0, unit: "tonnes" }], data), ["CALC_MAP_MISMATCH"]);
eq("R2c rows_read with a unit after it", codes([{ kind: "calc", key: "rows_read", cls: "observed", text: "1,139,531 t", value: 1139531, from: "res:/cleaning/rows_read", digits: 0 }], data), ["CALC_MAP_MISMATCH"]);
eq("R2d series right", codes([series({})], data), []);

// Finding 4: tied to the settings the user picked
eq("R4a key figure for another setting", codes([series({ selected: "early|r=1.00|survivor=on" })], data), ["CALC_MAP_MISMATCH"]);
const chart = (extra) => ({ kind: "chart", key: K, selected: K, years: results.years,
  ticks: [{ text: "0", y: 204, gridY: 200 }, { text: "200", y: 104, gridY: 100 }],
  points: [[10, 200], [20, 150], [30, 100]], xlabels: [{ text: "2020", x: 10 }, { text: "2024", x: 30 }],
  obs: { fact: "pvcycle_flanders_2024", year: 2024, cx: 30, cy: 200 - 1305 / 2 }, ...extra });
eq("R4b chart drawn for another setting", codes([chart({ selected: "early|r=1.00|survivor=on" })], { ...data, results: { ...results, series: { ...results.series, "early|r=1.00|survivor=on": results.series[K] } } }), ["CHART_LINE_MISMATCH"]);

// Finding 3: x labels, direction, observed point's year
eq("R3a chart right", codes([chart({})], data), []);
eq("R3b x labels shifted", codes([chart({ xlabels: [{ text: "2025", x: 10 }, { text: "2029", x: 30 }] })], data), ["CHART_LINE_MISMATCH"]);
eq("R3c fewer than 2 x labels", codes([chart({ xlabels: [] })], data), ["CHART_LINE_MISMATCH"]);
eq("R3d line drawn right to left", codes([chart({ points: [[30, 200], [20, 150], [10, 100]], xlabels: [{ text: "2020", x: 30 }, { text: "2024", x: 10 }], obs: { fact: "pvcycle_flanders_2024", year: 2024, cx: 10, cy: 200 - 1305 / 2 } })], data), ["CHART_LINE_MISMATCH"]);
eq("R3e observed point at a year other than the fact's period", codes([chart({ obs: { fact: "pvcycle_flanders_2024", year: 2022, cx: 20, cy: 200 - 1305 / 2 } })], data), ["CHART_POINT_MISMATCH"]);
eq("R3f upside-down scale", codes([chart({ ticks: [{ text: "0", y: 104, gridY: 100 }, { text: "200", y: 204, gridY: 200 }], points: [[10, 100], [20, 150], [30, 200]] })], data), ["CHART_SCALE_BAD"]);

// Finding 5 + N1: a citation's key tied to its text
eq("RN1a Sources row naming another fact's source", codes([{ kind: "cite", key: "pvcycle_flanders_2024", text: `${facts.weibull_T.source}. ${facts.weibull_T.limitation}` }], data), ["CITE_UNKNOWN"]);
eq("RN1b Sources row right", codes([{ kind: "cite", key: "pvcycle_flanders_2024", text: `${facts.pvcycle_flanders_2024.source}. ${facts.pvcycle_flanders_2024.limitation}` }], data), []);
eq("RN1c route citation outside the route's own sources", codes([{ kind: "cite", key: "route", text: "Source: src t. lim", expectedParts: ["route source A"] }], data), ["CITE_UNKNOWN"]);

// Finding 6: a dropped step
eq("R6a a route list with a step missing", codes([{ kind: "list_count", got: 1, expected: 2 }], data), ["LIST_COUNT_MISMATCH"]);
eq("R6b list complete", codes([{ kind: "list_count", got: 2, expected: 2 }], data), []);

for (const f of fails) console.log("FAIL " + f);
console.log(`Final-cycle regressions (reviewers 2+3): ${pass}/${total}`);
process.exit(pass === total ? 0 : 1);
