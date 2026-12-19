// SolarLoop page logic. Every number shown comes from facts.json or results.json and is wrapped in a
// [data-fact] element with its type and source (SPEC section 7, F3). Written by Claude Code, 14 Dec 2026.
import { triage, route, LABELS, DISCLAIMER, InputError, applyU1, RULE_CARD, SOURCE_TEXTS } from "./triage.js";
import { walkthroughSteps } from "./walkthrough.js";
import { checkOutcome, summarize, cleanRef } from "./outcome.js";

const $ = (s) => document.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  for (const k of kids) e.append(k instanceof Node ? k : document.createTextNode(k));
  return e;
};
const nf = new Intl.NumberFormat("en-GB");

let FACTS = {};
let RES = null;
const records = [];
// Your batches are kept in this browser only (localStorage), so a reload doesn't lose them; SAMPLE batches are never saved.
// Blind judges, 16 Dec 2026 (file 23): "refreshing the page erases all user-entered batches".
const STORE_KEY = "solarloop-batches-v1";
function saveBatches() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(records.filter((r) => !r.sample))); } catch (e) { /* storage blocked: the page still works, nothing is kept */ }
}
function loadBatches() {
  let list = [];
  try { list = JSON.parse(localStorage.getItem(STORE_KEY) || "[]"); } catch (e) { return []; }
  if (!Array.isArray(list)) return [];
  // Keep only well-formed entries; a broken one is dropped, never shown half-read.
  return list.filter((r) => r && typeof r === "object" && Object.prototype.hasOwnProperty.call(LABELS, r.outcome) && typeof r.rule === "string"
    && Number.isSafeInteger(r.panels) && r.panels >= 1 && (r.report === null || (typeof r.report === "object" && (() => { try { checkOutcome(r.outcome, r.report); return true; } catch (e) { return false; } })())));
}
function exportBatches() {
  const mine = records.filter((r) => !r.sample).map(({ id, ...r }) => r);
  const url = URL.createObjectURL(new Blob([JSON.stringify({ exported: new Date().toISOString(), batches: mine }, null, 2)], { type: "application/json" }));
  const a = el("a", { href: url, download: "solarloop-batches.json" }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// A registry number, rendered with its type, source and limitation.
function fact(id, opts = {}) {
  const f = FACTS[id];
  if (!f) throw new Error(`unknown fact ${id}`);
  if (opts.digits === undefined && f.digits !== undefined) opts = { ...opts, digits: f.digits };
  const fmt = opts.digits !== undefined ? new Intl.NumberFormat("en-GB", { minimumFractionDigits: opts.digits, maximumFractionDigits: opts.digits }) : nf;
  const text = (opts.prefix || "") + fmt.format(f.value) + (opts.noUnit ? "" : " " + f.unit);
  return el("span", { "data-fact": id, "data-unit-shown": opts.noUnit ? "0" : "1", class: `num ${f.type}`, tabindex: "0",
    title: `${f.type} · ${f.geography}, ${f.period} · ${f.source} · ${f.limitation}` }, text);
}

// A calculated number from the engine output.
// `from` says where the value comes from (SPEC 12.3), so the F3 check can recompute it; data-round is the rounding step.
function calc(value, unit, title, key, from) {
  const step = value >= 100 ? 10 : 1;
  const rounded = Math.round(value / step) * step;
  return el("span", { "data-fact": `calc:${key}`, "data-value": String(value), "data-from": from, "data-round": String(step), "data-unit": unit,
    class: "num calculated", tabindex: "0",
    title: `calculated · ${title}` }, `≈${nf.format(rounded)} ${unit}`);
}

function seriesKey() {
  const scen = document.querySelector("input[name=scen]:checked").value;
  const r = document.querySelector("input[name=r]:checked").value === "low" ? FACTS.dcac_low.value : FACTS.dcac_central.value;
  const surv = document.querySelector("input[name=surv]:checked").value;
  return `${scen}|r=${r.toFixed(2)}|survivor=${surv}`;
}

function drawChart(key) {
  const s = RES.series[key];
  if (!s) throw new Error(`no model series for ${key}: facts.json and results.json disagree`);
  const years = RES.years;
  const W = 720, H = 300, L = 64, B = 36, T = 16, R = 16;
  const obs = FACTS.pvcycle_flanders_2024;
  const maxV = Math.max(...years.map((y) => s[y]), obs.value) * 1.08;
  const x = (y) => L + ((y - years[0]) / (years.at(-1) - years[0])) * (W - L - R);
  const y = (v) => H - B - (v / maxV) * (H - B - T);
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("data-key", key); // the F3 check ties the y ticks to this series (SPEC 12.8)
  const add = (tag, attrs, text) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text !== undefined) n.textContent = text;
    svg.append(n); return n;
  };
  const step = maxV > 0 ? Math.pow(10, Math.floor(Math.log10(maxV))) / 2 : 1; // never 0 (an endless loop when the max is 0)
  for (let v = 0; v <= maxV; v += step) {
    add("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), class: "grid" });
    add("text", { x: L - 8, y: y(v) + 4, class: "axis", "text-anchor": "end", "data-axis": "y" }, nf.format(v));
  }
  for (const yr of years.filter((v) => v % 5 === 0)) add("text", { x: x(yr), y: H - 12, class: "axis", "text-anchor": "middle", "data-axis": "x" }, String(yr));
  add("text", { x: L, y: T - 4, class: "axis" }, "tonnes per year (model)");
  add("polyline", { points: years.map((yr) => `${x(yr)},${y(s[yr])}`).join(" "), class: "line" });
  add("circle", { cx: x(2024), cy: y(obs.value), r: 6, class: "obs", "data-obs-fact": "pvcycle_flanders_2024", "data-obs-year": "2024" });
  add("text", { x: x(2024) + 10, y: y(obs.value) - 8, class: "obs-label" }, "PV CYCLE collected (observed)");
  $("#chart").replaceChildren(svg);
}

function renderPredict() {
  const key = seriesKey();
  drawChart(key);
  const s = RES.series[key];
  // Words, not the internal key (it holds the DC/AC value, which would be an untyped number in a tooltip: SPEC 12.3 attr).
  const [scen, r, surv] = key.split("|");
  const words = `${scen === "regular" ? "regular" : "early"} loss, ${r === "r=1.00" ? "the lower DC/AC bound" : "the central DC/AC estimate"}, survivor correction ${surv === "survivor=on" ? "on" : "off"}`;
  const t = `${words} · IRENA/IEA-PVPS (2016) model on Fluvius records (${RES.input.snapshot_date})`;
  $("#keyfigures").replaceChildren(
    el("div", { class: "card" }, el("h3", {}, "Model, with the settings above"), el("p", {}, "Tonnes reaching end of service in the year:"),
      el("ul", {}, ...["2024", "2030", "2035", "2040"].map((yr) => el("li", {}, el("span", { "data-axis": "label" }, yr), ": ", calc(s[yr], "t", t, `${key}|${yr}`, `res:/series/${key}/${yr}`))))),
    el("div", { class: "card" }, el("h3", {}, "Reality check"), el("p", {}, "Collected through PV CYCLE in Flanders: ", fact("pvcycle_flanders_2024"), " (", el("span", { "data-axis": "label" }, "2024"), ")."),
      el("p", {}, "This setting gives ", el("span", { "data-fact": `calc:ratio|${key}`, "data-value": String(s["2024"] / FACTS.pvcycle_flanders_2024.value), "data-from": `ratio:res:/series/${key}/2024|fact:pvcycle_flanders_2024`, "data-unit": "×", "data-digits": "1", class: "num calculated", tabindex: "0", title: "calculated · model tonnes in 2024 divided by PV CYCLE Flanders 2024 (observed)" }, (s["2024"] / FACTS.pvcycle_flanders_2024.value).toFixed(1) + "×"), " the collected amount for ", el("span", { "data-axis": "label" }, "2024"), "."),
      el("p", { class: "note" }, "This is a sanity check, not an accuracy test: modelled end of service is not the same as collected waste (other channels exist, and panels can sit in storage).")),
  );
}

function renderMethod() {
  $("#method").replaceChildren(
    el("p", {}, "Input: ", el("span", { "data-fact": "calc:installations", "data-value": String(RES.input.installations), "data-from": "res:/input/installations", "data-unit": "installation records", "data-digits": "0", class: "num observed", title: `observed · Fluvius open data, installation-level records, snapshot ${RES.input.snapshot_date}` }, nf.format(RES.input.installations) + " installation records"),
      " (solar PV, Fluvius open data, snapshot ", el("span", { "data-axis": "label" }, RES.input.snapshot_date), "). Of ", el("span", { "data-fact": "calc:rows_read", "data-value": String(RES.cleaning.rows_read), "data-from": "res:/cleaning/rows_read", "data-digits": "0", class: "num observed", title: "observed · rows in the Fluvius dataset" }, nf.format(RES.cleaning.rows_read)), " rows, ",
      el("span", { "data-fact": "calc:not_pv", "data-value": String(RES.cleaning.not_pv), "data-from": "res:/cleaning/not_pv", "data-digits": "0", class: "num observed", title: "observed · rows that are not solar PV (wind, CHP, …)" }, nf.format(RES.cleaning.not_pv)), " are not solar PV, ",
      el("span", { "data-fact": "calc:bad_year", "data-value": String(RES.cleaning.bad_year), "data-from": "res:/cleaning/bad_year", "data-digits": "0", class: "num observed", title: "observed · rows without a usable year" }, nf.format(RES.cleaning.bad_year)), " have no usable year and ",
      el("span", { "data-fact": "calc:bad_kva", "data-value": String(RES.cleaning.bad_kva), "data-from": "res:/cleaning/bad_kva", "data-digits": "0", class: "num observed", title: "observed · rows without a usable power" }, nf.format(RES.cleaning.bad_kva)), " no usable power; they are left out. ",
      "The power in that list is the inverter's AC power, not the panels' power, so it is multiplied by a DC/AC ratio: ", fact("dcac_central", { noUnit: true, digits: 2 }), " (IEA-PVPS's estimate for Flanders) or ", fact("dcac_low", { noUnit: true, digits: 2 }), " as a lower bound."),
    el("p", {}, "Loss curves (", el("span", { "data-cite": "irena2016" }, "IRENA and IEA-PVPS 2016"), "): a Weibull curve with scale ", fact("weibull_T"), " (IRENA calls it the average lifetime), shape ", fact("weibull_alpha_regular", { noUnit: true, digits: 4 }), " (regular loss) or ", fact("weibull_alpha_early", { noUnit: true, digits: 4 }), " (early loss), and the model's panel weight per MW by installation year."),
    el("p", {}, "Age is counted from mid-year (we assume installations are spread over the year; the IRENA report pages we read don't state an annual convention). Counting whole years instead gives ",
      calc(RES.age_convention_sensitivity.whole_years_low, "t", "regular loss, the lower DC/AC bound, no correction, age counted from the end of the installation year", "conv-low", "res:/age_convention_sensitivity/whole_years_low"), " to ",
      calc(RES.age_convention_sensitivity.whole_years_high, "t", "same, age counted from the start of the installation year", "conv-high", "res:/age_convention_sensitivity/whole_years_high"), " instead of ",
      calc(RES.age_convention_sensitivity.mid_year, "t", "same, mid-year (our setting)", "conv-mid", "res:/age_convention_sensitivity/mid_year"), " for ", el("span", { "data-axis": "label" }, "2024"), " (regular loss, DC/AC ", fact("dcac_low", { noUnit: true, digits: 2 }), ", no correction)."),
    el("p", {}, "Not modelled: panels removed early for economic reasons (repowering, roof works), which PV CYCLE names as a driver of its recent growth; the small loss at installation in the regular-loss model (IRENA leaves it out there; in the early-loss model it is one of the points the curve was fitted to); storm damage; export of used panels. The early-loss model is shown as a stress scenario. The list may also miss installations that were already removed; the sensitivity option scales old cohorts up with the same curve, so it can't confirm itself."),
    el("p", {}, "The model's parameters were written down before the data was run (SPEC, sealed in git), so the reality check was not tuned to match. IRENA itself says its scenarios \u201cshould be considered order of magnitude estimates and directional rather than highly accurate or precise\u201d."),
  );
}

const VISUAL = [["broken_glass", "Broken glass"], ["burn_marks", "Burn marks or hot spots"], ["junction_box_or_cable_damage", "Junction box or cable damage"], ["backsheet_cracks_or_delamination", "Backsheet cracks or delamination"]];

function buildVisual() {
  $("#visual-fields").replaceChildren(...VISUAL.map(([k, label]) => el("label", {}, label + " ",
    (() => { const s = el("select", { name: `visual.${k}` }); for (const [v, t] of [["unknown", "not checked"], ["no", "no"], ["yes", "yes"]]) s.append(el("option", { value: v }, t)); return s; })())));
}

function readForm(form) {
  const d = new FormData(form);
  const num = (v) => (v === null || v === "" ? null : Number(v));
  const rec = {
    panels: num(d.get("panels")),
    commissioning_year: num(d.get("commissioning_year")),
    visual: Object.fromEntries(VISUAL.map(([k]) => [k, d.get(`visual.${k}`)])),
    insulation_test: d.get("insulation_test"),
    el_result: d.get("el_result"),
    iv_power_pct: num(d.get("iv_power_pct")),
    sources_disagree: d.get("sources_disagree") === "on",
  };
  // UI rule U1 (SPEC v1.4; one copy only since v1.8, in triage.js): without a qualified specialist's report, a recorded
  // FAILURE still counts, a recorded PASS counts as not done. applyU1 also validates the record (InputError if invalid).
  return applyU1(rec, d.get("attested") === "on");
}

// The only numbers rule/route text may contain: the record's own values and the rule constants (fresh reviewer,
// finding 3: the F3 check used to accept any registry value or anything typed anywhere). F3 reads data-nums.
const ruleNums = (rec) => JSON.stringify([rec.panels, rec.commissioning_year, rec.iv_power_pct, FACTS.reuse_performance_figure.value,
  FACTS.implausible_power_limit.value, FACTS.route_panel_limit.value].filter((v) => typeof v === "number"));

function renderResult(rec, res) {
  const tag = formFromSample ? "SAMPLE · " : ""; // a batch loaded from a SAMPLE stays labelled SAMPLE (§6, finding 5)
  const box = el("div", { class: `result ${res.outcome}`, "data-rule": res.rule, "data-nums": ruleNums(rec) },
    el("h3", {}, tag + res.label), el("p", {}, el("span", { "data-expect-reason": JSON.stringify({ rec, year: new Date().getFullYear() }) }, res.reason), " ", el("span", { class: "rule" }, `(rule ${res.rule})`)));
  if (res.missing.length) box.append(el("p", {}, "Missing: " + res.missing.join(", ")));
  box.append(el("p", { class: "sources", "data-cite": "triage" }, "Sources: " + res.sources.join(" · ")), el("p", { class: "disclaimer" }, res.disclaimer));
  $("#result").replaceChildren(box);
  const r = route(res.outcome, rec.panels);
  $("#route-out").replaceChildren(el("ol", { "data-rule": "route", "data-nums": ruleNums(rec), "data-expect-route": JSON.stringify({ outcome: res.outcome, panels: rec.panels }) }, ...r.steps.map((s) => el("li", {}, s))),
    el("p", { class: "sources", "data-cite": "route" }, "Source: " + r.sources.join(" · ")));
}

// SPEC v1.9 section 10.1: the rules card, from RULE_CARD; {P}/{X} become typed registry numbers (F3).
function renderRulesCard() {
  const TOKEN = { P: "reuse_performance_figure", X: "implausible_power_limit" };
  const withFacts = (s) => s.split(/\{([PX])\}/).map((part, i) => (i % 2 ? fact(TOKEN[part], { noUnit: true }) : part));
  // The card's intro and U1 line are part of the reviewed rules card (rule area, SPEC 12.9.4), not free prose.
  $("#rules-out").replaceChildren(el("p", { "data-rule": "card", "data-nums": "[]" }, RULE_CARD.intro),
    el("ul", { class: "rules-card", "data-rule": "card", "data-nums": "[]" }, ...RULE_CARD.rules.map((r) => el("li", {}, el("strong", {}, r.rule), " ", ...withFacts(r.when), " → ",
      el("span", { class: `outcome ${r.outcome}` }, LABELS[r.outcome])))),
    el("p", { class: "note", "data-rule": "card", "data-nums": "[]" }, ...withFacts(RULE_CARD.u1)));
}

function renderSources() {
  const rows = Object.entries(FACTS).map(([id, f]) => el("tr", {},
    el("td", {}, fact(id)),
    el("td", {}, el("span", { class: `tag ${f.type}` }, f.type)),
    el("td", { "data-cite": id }, `${f.source}. ${f.limitation}`)));
  $("#sources-out").replaceChildren(el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, "Number"), el("th", {}, "Type"), el("th", {}, "Source and limits"))), el("tbody", {}, ...rows)));
}

// SPEC v1.11 section 11 + v1.12: Measure keeps DECISIONS (what the rules allowed) and DOCUMENTED OUTCOMES (what someone
// recorded as confirmed, with a document reference) apart. This tool never sees the document, so nothing is called
// "verified" on the page (second fresh reviewer, finding 1). All counts come from summarize(); real and SAMPLE never mix.
const badge = (kind, text) => el("span", { class: `kind ${kind}` }, text);
// `ptr` names the count's place in summarize()'s output; the F3 check recounts with the sealed summarize (SPEC 12.8).
const n = (v, key, ptr) => el("span", { "data-fact": `calc:${key}`, "data-value": String(v), "data-from": `count:${ptr}`, "data-digits": "0", class: "num calculated", tabindex: "0", title: "calculated · counted in this browser from the batches listed below" }, String(v));
const KIND_WORD = { unknown: "unknown", recycled: "recycled", reused: "reused", stored: "stored (not an end outcome)" };
const STATUS_WORD = { verified: "DOCUMENTED", reported: "recorded, not documented", conflict: "CONFLICT", unknown: "unknown" };
let nextBatchId = 1;
const batchTag = (r) => el("span", { "data-rule": "batch", "data-nums": JSON.stringify([r.id, r.panels]) }, `Batch ${r.id} · ${r.panels} panels · `);
const announce = (r, text) => $("#measure-live").replaceChildren(el("span", { "data-rule": "batch", "data-nums": JSON.stringify([r.id]) }, `Batch ${r.id}: ${text}`));

function outcomeForm(r) {
  // Starts from the batch's current report (finding 2: re-saving used to overwrite it with defaults).
  const cur = r.report || { kind: "unknown", confirmed_by: null, evidence_ref: null };
  const kind = el("select", { name: "kind" }, ...Object.entries(KIND_WORD).map(([v, t]) => el("option", { value: v }, t)));
  kind.value = cur.kind;
  const by = el("select", { name: "confirmed_by" },
    el("option", { value: "" }, "nobody yet"), el("option", { value: "pv_cycle" }, "PV CYCLE"), el("option", { value: "requalifying_operator" }, "the requalifying operator"));
  by.value = cur.confirmed_by || "";
  const ref = el("input", { type: "text", name: "evidence_ref", maxlength: "100", autocomplete: "off", placeholder: "receipt or report number" });
  ref.value = cur.evidence_ref || "";
  const msg = el("span", { class: "note", role: "alert" });
  const save = button("Save", () => {
    const report = { kind: kind.value, confirmed_by: by.value || null, evidence_ref: ref.value === "" ? null : ref.value };
    try {
      const st = checkOutcome(r.outcome, report);
      r.report = report;
      saveBatches();
      renderMeasure({ focusBatch: r.id });
      announce(r, `${KIND_WORD[report.kind]}, ${STATUS_WORD[st.status]}.`);
    } catch (err) { msg.textContent = err instanceof InputError ? err.message : String(err); }
  }, { class: "secondary" });
  const remove = button("Remove this batch", () => {
    records.splice(records.indexOf(r), 1);
    saveBatches();
    renderMeasure();
    announce(r, "removed.");
    $("#measure-live").focus();
  }, { class: "secondary" });
  return el("details", { class: "outcome-form" }, el("summary", {}, r.report ? "Change what happened" : "Record what happened"),
    el("div", { class: "grid" }, el("label", {}, "What happened ", kind), el("label", {}, "Confirmed by ", by), el("label", {}, "Document reference ", ref)),
    el("p", { class: "note" }, "Use a receipt or report number, never a person's name. Nothing leaves this browser. This tool can't check the document; it only records what you enter."),
    save, " ", remove, " ", msg);
}

// What Measure counts: one entry per batch, exactly what summarize() receives (the F3 test copy recounts from it).
export function measureInput() { return records.map((r) => ({ decision: r.outcome, panels: r.panels, sample: r.sample, report: r.report })); }

function renderMeasure(opts = {}) {
  const sum = summarize(measureInput());
  const head = (...cols) => el("thead", {}, el("tr", {}, ...cols.map((c) => el("th", {}, c))));
  const pair = (blk, who, key, ptr) => [n(blk.n, `${who}-n|${key}`, `/${who}/${ptr}/n`), " batches · ", n(blk.panels, `${who}-p|${key}`, `/${who}/${ptr}/panels`), " panels"];
  const decided = el("table", {}, head("What the rules allowed", "Your batches", "SAMPLE batches"),
    el("tbody", {}, ...Object.keys(LABELS).map((o) => el("tr", {}, el("td", {}, LABELS[o]),
      el("td", {}, ...pair(sum.real.decided[o], "real", `decided|${o}`, `decided/${o}`)), el("td", {}, ...pair(sum.sample.decided[o], "sample", `decided|${o}`, `decided/${o}`))))));
  const documented = el("table", {}, head("Recorded as confirmed, with a document reference", "Your batches", "SAMPLE batches"),
    el("tbody", {}, ...["recycled", "reused"].map((k) => el("tr", {}, el("td", {}, k === "recycled" ? "Recycled (PV CYCLE named + reference)" : "Reused (requalifying operator named + reference)"),
      el("td", {}, ...pair(sum.real.verified[k], "real", `documented|${k}`, `verified/${k}`)), el("td", {}, ...pair(sum.sample.verified[k], "sample", `documented|${k}`, `verified/${k}`))))));
  const rest = (blk, who, w) => el("p", { class: "note" }, `${who}: recorded but not documented `, n(blk.reported, `${w}|reported`, `/${w}/reported`), " · conflicts ", n(blk.conflict, `${w}|conflict`, `/${w}/conflict`),
    " · unknown ", n(blk.unknown, `${w}|unknown`, `/${w}/unknown`), " · nothing recorded yet ", n(blk.no_report, `${w}|no_report`, `/${w}/no_report`), ".");
  $("#measure-out").replaceChildren(
    el("h3", {}, badge("decision", "DECISION SUPPORT"), " What the rules allowed"), decided,
    el("h3", {}, badge("verified", "DOCUMENTED OUTCOME"), " What someone recorded as really happening"), documented,
    rest(sum.real, "Your batches", "real"), rest(sum.sample, "SAMPLE batches", "sample"),
    el("p", {}, "Documented reuse (your batches): ", n(sum.real.verified.reused.n, "confirmed", "/real/verified/reused/n"), ". A batch only counts here when the requalifying operator is named with a document reference, and only if the rules cleared it for reuse; anything else stays \"recorded, not documented\" or is flagged as a conflict. The document itself is not checked by this tool."),
    el("p", { class: "note" }, "Counted in this browser only: nothing is sent or shared. SAMPLE batches are made up to show how the page works and are never added to your batches."),
    el("p", {}, button("Export your batches (JSON file)", exportBatches, { class: "secondary", id: "export-batches" }), " Your batches are kept in this browser after a reload; SAMPLE batches are not."),
    el("ul", { class: "records" }, ...records.map((r) => {
      const st = r.report ? checkOutcome(r.outcome, r.report) : null;
      return el("li", { id: `batch-${r.id}` }, batchTag(r), (r.sample ? "SAMPLE · " : "") + LABELS[r.outcome] + " ", el("span", { "data-rule": r.rule, "data-nums": "[]" }, `(rule ${r.rule})`),
        st ? el("span", { class: `status ${st.status}`, tabindex: "-1" }, ` → ${KIND_WORD[r.report.kind]}: ${STATUS_WORD[st.status]}. ${st.reason}`,
          cleanRef(r.report.evidence_ref) ? el("span", {}, " Reference: ", el("q", { "data-cite": "user-reference" }, cleanRef(r.report.evidence_ref))) : "") : "",
        outcomeForm(r));
    })),
  );
  // Finding 4: after Save, keep the place: focus the batch's new status.
  if (opts.focusBatch !== undefined) { const st = document.querySelector(`#batch-${opts.focusBatch} .status`); if (st) st.focus(); }
}

// ---- Guided walkthrough (SPEC v1.8 section 9). The steps come from walkthroughSteps(); this only renders them. ----
let SAMPLES = []; // from data/samples.json (illustrative, SAMPLE)
const wt = { i: 0, step: 0 };
let formFromSample = null; // set when "Try it yourself" loads a SAMPLE batch into the form: those results count as SAMPLE
const SAMPLE_TITLE = "illustrative · SAMPLE batch (made up to show how the page works)";
const sfact = (s, field, text) => el("span", { "data-fact": `sample:${s.id}.${field}`, class: "num illustrative", tabindex: "0", title: SAMPLE_TITLE }, text);
const WORD = { pass: "pass", fail: "fail", not_done: "not done", no_significant_cracks: "no significant cracks",
  cracks_or_inactive_cells: "cracks or inactive cells", yes: "yes", no: "no", unknown: "not checked" };
const STATUS = { no_match: "checked, no match", match: "decides", not_reached: "not reached" };
const button = (text, onClick, attrs = {}) => { const b = el("button", { type: "button", ...attrs }, text); b.addEventListener("click", onClick); return b; };

function ivCell(s, v, recorded) {
  if (v === null) return recorded ? "not measured" : "not done";
  return el("span", {}, sfact(s, "iv_power_pct", String(v)), " % of nameplate");
}

function stepBody(s, st) {
  switch (st.key) {
    case "removal":
      return el("div", {}, el("p", { "data-expect-wt": "story" }, st.story),
        el("p", {}, sfact(s, "panels", String(st.panels)), " panels · commissioning year ",
          st.commissioning_year === null ? "unknown" : sfact(s, "commissioning_year", String(st.commissioning_year))));
    case "evidence": {
      const spec = [["insulation_test", "Insulation test"], ["el_result", "EL image"], ["iv_power_pct", "Measured power (I–V)"]];
      return el("div", {},
        el("p", {}, "Visual inspection by the installer: ", VISUAL.map(([k, label]) => `${label.toLowerCase()}: ${WORD[st.record.visual[k]]}`).join("; "), "."),
        el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, "Specialist result"), el("th", {}, "Recorded"), el("th", {}, "Counts as"))),
          el("tbody", {}, ...spec.map(([k, label]) => el("tr", st.u1_changed.includes(k) ? { class: "changed" } : {}, el("td", {}, label),
            el("td", {}, k === "iv_power_pct" ? ivCell(s, st.record[k], true) : WORD[st.record[k]]),
            el("td", {}, k === "iv_power_pct" ? ivCell(s, st.effective[k], false) : WORD[st.effective[k]]))))),
        el("p", {}, "Written report from a qualified specialist: ", st.attested ? "yes" : "no", ".",
          st.u1_changed.length ? ` Not counted without it: ${st.u1_changed.map((k) => ({ insulation_test: "the insulation pass", el_result: "the EL result", iv_power_pct: "the measured power" })[k]).join(", ")}.` : ""));
    }
    case "rules":
      return el("ul", { class: "trace" }, ...st.trace.map((t) => el("li", { class: t.status },
        el("strong", {}, `${t.rule} · ${STATUS[t.status]}`), t.status === "not_reached" ? "" : ": ", t.status === "not_reached" ? "" : el("span", { "data-expect-wt": `trace/${st.trace.indexOf(t)}/detail` }, t.detail))));
    case "result": {
      const r = st.result;
      return el("div", { class: `result ${r.outcome}` }, el("h4", {}, r.label), el("p", {}, el("span", { "data-expect-wt": "result/reason" }, r.reason), " ", el("span", { class: "rule" }, `(rule ${r.rule})`)),
        r.missing.length ? el("p", {}, "Missing: " + r.missing.join(", ")) : "", el("p", { class: "disclaimer" }, r.disclaimer));
    }
    case "route":
      return el("div", {}, el("ol", {}, ...st.steps.map((x, i) => el("li", { "data-expect-wt": `steps/${i}` }, x))), el("p", { class: "sources", "data-cite": "route" }, "Source: " + st.sources.join(" · ")));
    case "measure":
      return el("div", {}, el("p", {}, "Counted as: ", el("strong", {}, st.counts_as), " (in the Measure section below, apart from your own batches)."),
        el("p", {}, "Confirmed reused: ", el("span", { "data-fact": `calc:wt-confirmed|${s.id}`, "data-value": String(st.confirmed_reused), "data-from": `count:/wt/${s.id}/confirmed_reused`, "data-digits": "0", class: "num calculated" }, String(st.confirmed_reused)), "."));
  }
  throw new Error(`unknown walkthrough step ${st.key}`);
}

// focus: which control should have keyboard focus after the re-render (fresh reviewer, finding 8).
function renderWalkthrough(focus = null) {
  const s = SAMPLES[wt.i];
  const steps = walkthroughSteps(s);
  const st = steps[wt.step];
  const box = $(".wt");
  box.setAttribute("data-sample", s.id); // the F3 check reads which batch is shown
  box.setAttribute("data-step", String(wt.step)); // … and which step (SPEC 12.9.3), in the same render as the content
  box.setAttribute("data-nums", ruleNums(applyU1(s.record, s.attested)));
  $("#wt-pick").replaceChildren(...SAMPLES.map((x, i) => button(`SAMPLE · ${x.title}`, () => { wt.i = i; wt.step = 0; renderWalkthrough({ pick: i }); },
    { class: i === wt.i ? "pick on" : "pick", "aria-pressed": String(i === wt.i), "data-nums": ruleNums(x.record) })));
  $("#wt-steps").replaceChildren(...steps.map((x, k) => el("li", k === wt.step ? { class: "on" } : {},
    button(x.title, () => { wt.step = k; renderWalkthrough({ step: k }); }, k === wt.step ? { "aria-current": "step" } : {}))));
  $("#wt-body").replaceChildren(el("h3", { tabindex: "-1" }, `SAMPLE · ${st.title}`), stepBody(s, st), el("p", { class: "why" }, el("strong", {}, "Why: "), el("span", { "data-expect-wt": "why" }, st.why)));
  $("#wt-back").disabled = wt.step === 0;
  $("#wt-next").disabled = wt.step === steps.length - 1;
  if (focus && focus.pick !== undefined) $("#wt-pick").children[focus.pick].focus();
  else if (focus && focus.step !== undefined) $("#wt-steps").children[focus.step].querySelector("button").focus();
  else if (focus && focus.nav && document.activeElement && document.activeElement.disabled) $("#wt-body h3").focus();
}

function loadIntoForm(s) {
  const f = $("#record"), r = s.record;
  f.elements.panels.value = r.panels;
  f.elements.commissioning_year.value = r.commissioning_year ?? "";
  for (const [k] of VISUAL) f.elements[`visual.${k}`].value = r.visual[k];
  f.elements.insulation_test.value = r.insulation_test;
  f.elements.el_result.value = r.el_result;
  f.elements.iv_power_pct.value = r.iv_power_pct ?? "";
  f.elements.sources_disagree.checked = r.sources_disagree;
  f.elements.attested.checked = s.attested;
  formFromSample = s.id;
  // Fresh reviewer, finding 5: the user must be able to leave SAMPLE mode, not only by reloading the page.
  $("#form-sample-note").replaceChildren(el("span", { "data-rule": "sample-title", "data-nums": ruleNums(s.record), "data-sample": s.id, "data-type": "illustrative" },
    `Loaded from a SAMPLE batch (${s.title}).`), " Results from this form count as SAMPLE until you start a real batch. ",
    button("Start a real batch (clear the form)", () => {
      f.reset(); formFromSample = null; $("#form-sample-note").replaceChildren();
      $("#result").replaceChildren(); $("#route-out").replaceChildren(el("p", { class: "note" }, "Assess a batch first."));
      f.elements.panels.focus();
    }, { class: "secondary" }));
  $("#assess").scrollIntoView({ behavior: "smooth" });
  f.elements.panels.focus({ preventScroll: true });
}

async function main() {
  // The single-file build (build_single.py) embeds the data as window.__SOLARLOOP_DATA__; otherwise fetch it.
  const embedded = globalThis.__SOLARLOOP_DATA__;
  FACTS = (embedded ? embedded.facts : await (await fetch("data/facts.json")).json()).facts;
  RES = embedded ? embedded.results : await (await fetch("data/results.json")).json();
  SAMPLES = (embedded ? embedded.samples : await (await fetch("data/samples.json")).json()).samples;
  $("#r-central").append(fact("dcac_central", { noUnit: true, digits: 2 }), " (IEA-PVPS estimate for Flanders)");
  $("#r-low").append(fact("dcac_low", { noUnit: true, digits: 2 }), " (lower bound)");
  renderSources();
  renderRulesCard();
  const credits = "Fluvius open data (updated " + RES.input.dataset_modified.slice(0, 10) + "); PV CYCLE Belgium annual report 2024; IRENA and IEA-PVPS (2016); IEA-PVPS Task 13 (2026); Sirris (2026).";
  $("#credits").append(el("span", { "data-cite": "sources" }, "Data: " + credits));
  // The reviewed source strings people may see (SPEC 12.5), for the F3 page check.
  globalThis.__SOLARLOOP_CITES__ = Object.freeze([...SOURCE_TEXTS, ...Object.values(FACTS).map((f) => `${f.source}. ${f.limitation}`), "IRENA and IEA-PVPS 2016", credits]);
  renderMethod();
  renderPredict();
  $("#scenario").addEventListener("change", renderPredict);
  buildVisual();
  for (const s of SAMPLES) { const r = triage(applyU1(s.record, s.attested)); records.push({ ...r, id: nextBatchId++, panels: s.record.panels, sample: true, report: null }); }
  for (const r of loadBatches()) records.push({ ...r, id: nextBatchId++, sample: false });
  renderMeasure();
  renderWalkthrough();
  $("#wt-back").addEventListener("click", () => { wt.step = Math.max(0, wt.step - 1); renderWalkthrough({ nav: true }); });
  $("#wt-next").addEventListener("click", () => { wt.step = Math.min(walkthroughSteps(SAMPLES[wt.i]).length - 1, wt.step + 1); renderWalkthrough({ nav: true }); });
  $("#wt-try").addEventListener("click", () => loadIntoForm(SAMPLES[wt.i]));
  $("#record").addEventListener("submit", (e) => {
    e.preventDefault();
    try {
      const rec = readForm(e.target);
      const res = triage(rec);
      renderResult(rec, res);
      records.push({ ...res, id: nextBatchId++, panels: rec.panels, sample: formFromSample !== null, report: null });
      saveBatches();
      renderMeasure();
    } catch (err) {
      // Fresh reviewer, finding 7: never leave the previous batch's route next to an error.
      $("#route-out").replaceChildren(el("p", { class: "note" }, "Assess a batch first."));
      // Validation messages are rule text; their only number is the "at least 1 panel" limit (F3).
      $("#result").replaceChildren(el("div", { class: "result error", "data-rule": "input-error", "data-nums": "[1]" }, el("h3", {}, "Please check the form"), el("p", {}, err instanceof InputError ? err.message : String(err))));
    }
  });
}

main().catch((e) => { document.body.prepend(el("p", { class: "result error" }, "The page could not load its data: " + e.message)); });
