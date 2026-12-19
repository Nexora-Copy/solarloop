// Consistency checks between code and data (fresh reviewer findings 2, 3, 9). Exit 1 on failure.
// (a) The rule thresholds in triage.js behave exactly at the values in facts.json.
// (b) results.json has a series for every DC/AC value in facts.json (the page builds its key from them).
// (c) UI rule U1 (app.js readForm): unattested failures still count; unattested passes become not done.
import { readFileSync } from "node:fs";
import { triage, route, applyU1 } from "../site/triage.js";

const facts = JSON.parse(readFileSync(new URL("../site/data/facts.json", import.meta.url), "utf8")).facts;
const res = JSON.parse(readFileSync(new URL("../site/data/results.json", import.meta.url), "utf8"));
let fails = 0;
const check = (name, ok) => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"} ${name}`); };
const rec = (iv) => ({ panels: 10, commissioning_year: 2010, visual: { broken_glass: "no", burn_marks: "no", junction_box_or_cable_damage: "no", backsheet_cracks_or_delamination: "no" }, insulation_test: "pass", el_result: "no_significant_cracks", iv_power_pct: iv, sources_disagree: false });

const P = facts.reuse_performance_figure.value, X = facts.implausible_power_limit.value, N = facts.route_panel_limit.value;
check(`R5 boundary = facts.reuse_performance_figure (${P})`, triage(rec(P), 2026).rule === "R7" && triage(rec(P - 1e-9), 2026).rule === "R5");
check(`R3 boundary = facts.implausible_power_limit (${X})`, triage(rec(X), 2026).rule === "R7" && triage(rec(X + 1e-9), 2026).rule === "R3");
check(`route boundary = facts.route_panel_limit (${N})`,
  route("not_suitable", N - 1).steps[0].includes("collection point") && !route("not_suitable", N - 1).steps[0].includes("pickup")
  && route("not_suitable", N + 1).steps[0].includes("pickup") && !route("not_suitable", N + 1).steps[0].includes("collection point")
  && route("not_suitable", N).steps[0].includes("pickup") && !route("not_suitable", N).steps[0].includes("collection point"));

for (const id of ["dcac_low", "dcac_central"]) {
  const key = `regular|r=${facts[id].value.toFixed(2)}|survivor=off`;
  check(`results.json has series ${key}`, key in res.series);
}

// U1: run app.js's readForm on a fake FormData (same extraction method the fresh reviewer used)
const app = readFileSync(new URL("../site/app.js", import.meta.url), "utf8");
const VISUAL = [["broken_glass"], ["burn_marks"], ["junction_box_or_cable_damage"], ["backsheet_cracks_or_delamination"]];
const readForm = new Function("VISUAL", "FormData", "applyU1", app.match(/function readForm[\s\S]*?\n}\n/)[0] + "; return readForm;")(
  VISUAL, class { constructor(m) { this.m = m; } get(k) { return this.m.has(k) ? this.m.get(k) : null; } }, applyU1);
const form = (o) => new Map(Object.entries({ panels: "12", commissioning_year: "", "visual.broken_glass": "no", "visual.burn_marks": "no",
  "visual.junction_box_or_cable_damage": "no", "visual.backsheet_cracks_or_delamination": "no", ...o }));
const fail = triage(readForm(form({ insulation_test: "fail", el_result: "cracks_or_inactive_cells", iv_power_pct: "35" })), 2026);
check("U1: unattested insulation FAIL still blocks (R2)", fail.rule === "R2");
const crack = triage(readForm(form({ insulation_test: "pass", el_result: "cracks_or_inactive_cells", iv_power_pct: "" })), 2026);
check("U1: unattested EL cracks still block (R4)", crack.rule === "R4");
const low = triage(readForm(form({ insulation_test: "pass", el_result: "no_significant_cracks", iv_power_pct: "35" })), 2026);
check("U1: unattested power below the figure still blocks (R5)", low.rule === "R5");
const good = triage(readForm(form({ insulation_test: "pass", el_result: "no_significant_cracks", iv_power_pct: "95" })), 2026);
check("U1: unattested passes count as missing (R6)", good.rule === "R6");
const att = triage(readForm(form({ insulation_test: "pass", el_result: "no_significant_cracks", iv_power_pct: "95", attested: "on" })), 2026);
check("U1: attested passes count (R7)", att.rule === "R7");

// (d) SPEC v1.9 §10.1: the rules card says the same as the code: rules R1..R7 in order, and each rule's outcome on the
// card equals what triage() returns when that rule decides (checked on every sealed explain case).
import { RULE_CARD } from "../site/triage.js";
const card = Object.fromEntries(RULE_CARD.rules.map((r) => [r.rule, r.outcome]));
check("card lists R1..R7 in order", RULE_CARD.rules.map((r) => r.rule).join() === "R1,R2,R3,R4,R5,R6,R7");
const sealedExplain = JSON.parse(readFileSync(new URL("./sealed/chatgpt_sealed_walkthrough_v1.json", import.meta.url), "utf8")).seal.explain_cases;
check("card outcome = triage outcome for the deciding rule (18 sealed cases)", sealedExplain.every((c) => { const t = triage(c.record, 2026); return card[t.rule] === t.outcome; }));
check("card tokens only {P} and {X}", RULE_CARD.rules.every((r) => (r.when.match(/\{[^}]*\}/g) || []).every((x) => x === "{P}" || x === "{X}")));

console.log(`consistency: ${fails ? fails + " FAILED" : "ALL PASS"}`);
process.exit(fails ? 1 : 0);
