// Regression cases from the SECOND fresh reviewer (pieces 2+3; Claude Opus, no shared context, 15 Dec 2026), written
// down by Claude Code from the reviewer's reproductions and COMMITTED BEFORE THE FIXES (rule 19c; weaker seal: the fixer
// wrote them down). SPEC v1.12. Exit 1 on any failure.
import { readFileSync } from "node:fs";
import { triage, route, InputError, RULE_CARD } from "../../../site/triage.js";
import { checkOutcome, summarize } from "../../../site/outcome.js";

let fails = 0, n = 0;
const report = (ok, id, msg = "") => { n++; if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"} ${id} ${ok ? "" : msg}`); };
const err = (fn) => { try { fn(); return null; } catch (e) { return e; } };
const facts = JSON.parse(readFileSync(new URL("../../../site/data/facts.json", import.meta.url), "utf8")).facts;
const app = readFileSync(new URL("../../../site/app.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../../../site/index.html", import.meta.url), "utf8");
const good = { kind: "recycled", confirmed_by: "pv_cycle", evidence_ref: "PVC-1" };

// Finding 1: never call a self-recorded claim "verified/confirmed" on the page; invisible characters don't count.
report(checkOutcome("potential_reuse", { ...good, evidence_ref: "​" }).status === "reported", "RV2-1-zero-width-ref", "a zero-width space counted as a document");
report(checkOutcome("potential_reuse", { ...good, evidence_ref: " ​⁠ " }).status === "reported", "RV2-1-format-chars-only");
const reason = checkOutcome("potential_reuse", good).reason;
report(!/\bis confirmed\b/i.test(reason) && /recorded/i.test(reason), "RV2-1-reason-wording", reason);
report(!/"VERIFIED"|VERIFIED OUTCOME|verified: "VERIFIED"/.test(app) && !/VERIFIED OUTCOME/.test(html), "RV2-1-no-VERIFIED-label", "page still says VERIFIED");

// Finding 6: the route's inference is marked as ours.
const steps = route("potential_reuse", 12).steps.join(" ");
report(!/has to document its own tests/.test(steps) || /in our reading/i.test(steps), "RV2-6-legal-inference-marked", "stated as a legal duty");

// Finding 7: the 80% figure's baseline vs nameplate is stated.
report(/nameplate/i.test(facts.reuse_performance_figure.limitation), "RV2-7-baseline-stated", facts.reuse_performance_figure.limitation);

// Finding 8: numbers in reason/trace text equal the registry.
const rec = (iv) => ({ panels: 10, commissioning_year: 2010, visual: { broken_glass: "no", burn_marks: "no", junction_box_or_cable_damage: "no", backsheet_cracks_or_delamination: "no" }, insulation_test: "pass", el_result: "no_significant_cracks", iv_power_pct: iv, sources_disagree: false });
report(triage(rec(50), 2026).reason.includes(`${facts.reuse_performance_figure.value}%`), "RV2-8-R5-reason-number");
report(triage(rec(110), 2026).reason.includes(`${facts.implausible_power_limit.value}%`), "RV2-8-R3-reason-number");

// Finding 9: exact own keys incl. non-enumerable and symbol keys; values read once; plain objects only.
const ne = { ...good }; Object.defineProperty(ne, "hidden", { value: 1, enumerable: false });
report(err(() => checkOutcome("potential_reuse", ne)) instanceof InputError, "RV2-9-non-enumerable-extra-key");
const sy = { ...good, [Symbol("x")]: 1 };
report(err(() => checkOutcome("potential_reuse", sy)) instanceof InputError, "RV2-9-symbol-extra-key");
let reads = 0; const tricky = { confirmed_by: "pv_cycle", evidence_ref: "PVC-2", get kind() { return reads++ === 0 ? "stored" : "recycled"; } };
// (fixed 15 Dec after sealing: the first version called checkOutcome twice, so the SECOND read was judged; logged, file 12)
let tr; try { tr = checkOutcome("potential_reuse", tricky); } catch (e) { tr = e; }
report(tr instanceof InputError || tr.status === "reported", "RV2-9-getter-read-once", JSON.stringify(tr));
class R { constructor() { Object.assign(this, good); } }
report(err(() => checkOutcome("potential_reuse", new R())) instanceof InputError, "RV2-9-class-instance");

// Finding 10: panels must be a safe integer.
report(err(() => triage({ ...rec(90), panels: 1e21 }, 2026)) instanceof InputError, "RV2-10-triage-1e21");
report(err(() => route("not_suitable", 1e21)) instanceof InputError, "RV2-10-route-1e21");
report(err(() => summarize([{ decision: "not_suitable", panels: 1e21, sample: false, report: null }])) instanceof InputError, "RV2-10-summarize-1e21");

// Finding 11: a ref over 100 characters gets a reason about its length; card tokens everywhere are known.
const long = checkOutcome("potential_reuse", { ...good, evidence_ref: "A".repeat(101) });
report(long.status === "reported" && /100|long/i.test(long.reason), "RV2-11-long-ref-reason", long.reason);
report((RULE_CARD.u1.match(/\{[^}]*\}/g) || []).every((x) => x === "{P}" || x === "{X}"), "RV2-11-u1-tokens");
const brief = readFileSync(new URL("../../f2_brief.mjs", import.meta.url), "utf8");
report(/replaceAll\("\{P\}"/.test(brief) && /replaceAll\("\{X\}"/.test(brief), "RV2-11-fill-all-tokens", "fill() replaces only the first token");

console.log(`second reviewer regressions: ${n - fails}/${n}`);
process.exit(fails ? 1 : 0);
