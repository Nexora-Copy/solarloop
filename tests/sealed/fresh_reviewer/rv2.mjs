import { readFileSync } from "node:fs";
const D = process.argv[2];
const { triage, route } = await import(D + "/site/triage.js");
const base = () => ({ panels: 10, commissioning_year: 2010, visual: { broken_glass: "no", burn_marks: "no", junction_box_or_cable_damage: "no", backsheet_cracks_or_delamination: "no" }, insulation_test: "pass", el_result: "no_significant_cracks", iv_power_pct: 80, sources_disagree: false });
for (const iv of [79.999, 80, 105, 105.0001, -0, -1]) { const r = base(); r.iv_power_pct = iv; const o = triage(r, 2026); console.log("iv", Object.is(iv,-0)?"-0":iv, o.outcome, o.rule); }
for (const p of [39, 40, 41]) console.log("route", p, route("not_suitable", p).steps[0].slice(0, 70));
// readForm from app.js, extracted verbatim and run on a real FormData
const app = readFileSync(D + "/site/app.js", "utf8");
const VISUAL = [["broken_glass"], ["burn_marks"], ["junction_box_or_cable_damage"], ["backsheet_cracks_or_delamination"]];
const src = app.match(/function readForm[\s\S]*?\n}\n/)[0];
const readForm = new Function("VISUAL", "FormData", src + "; return readForm;")(VISUAL, class { constructor(m) { this.m = m; } get(k) { return this.m.has(k) ? this.m.get(k) : null; } });
const fd = (o) => new Map(Object.entries(o));
const form = { panels: "12", commissioning_year: "", "visual.broken_glass": "no", "visual.burn_marks": "no", "visual.junction_box_or_cable_damage": "no", "visual.backsheet_cracks_or_delamination": "no", insulation_test: "fail", el_result: "cracks_or_inactive_cells", iv_power_pct: "35" };
const rec = readForm(fd(form)); const o = triage(rec, 2026);
console.log("U1, unattested, recorded insulation FAIL + EL cracks + 35%:", o.outcome, o.rule, "missing:", o.missing.join(","));
console.log("  route:", route(o.outcome, rec.panels).steps.join(" | ").slice(0, 160));
const rec2 = readForm(fd({ ...form, attested: "on" })); console.log("same, attested:", triage(rec2, 2026).rule);
// renderSources digit logic on the real registry
const facts = JSON.parse(readFileSync(D + "/site/data/facts.json", "utf8")).facts;
for (const id of ["dcac_low", "dcac_central"]) { const v = facts[id].value; const d = Number.isInteger(v) ? 0 : String(v).split(".")[1].length; console.log("sources table", id, new Intl.NumberFormat("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d }).format(v)); }
try { const v = 1e-7; String(v).split(".")[1].length; } catch (e) { console.log("digits logic on 1e-7:", e.constructor.name, e.message); }
// y-axis tick labels (data-axis exempt) for the default series
const RES = JSON.parse(readFileSync(D + "/site/data/results.json", "utf8"));
for (const key of ["regular|r=1.21|survivor=off", "early|r=1.21|survivor=on"]) {
  const s = RES.series[key]; const maxV = Math.max(...RES.years.map((y) => s[y]), facts.pvcycle_flanders_2024.value) * 1.08;
  const step = Math.pow(10, Math.floor(Math.log10(maxV))) / 2; const ticks = []; for (let v = 0; v <= maxV; v += step) ticks.push(new Intl.NumberFormat("en-GB").format(v));
  console.log(key, "2024:", Math.round(s["2024"]), "2040:", Math.round(s["2040"]), "y ticks:", ticks.join(" "));
}
