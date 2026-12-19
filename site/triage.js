// SolarLoop triage + route (SPEC v1.1 sections 4-5). Pure functions; used by the page and by the tests.
// Decision support only: never a certification, never a legal status. Written by Claude Code, 14 Dec 2026.

const VISUAL_FIELDS = ["broken_glass", "burn_marks", "junction_box_or_cable_damage", "backsheet_cracks_or_delamination"];
const VISUAL_VALUES = ["yes", "no", "unknown"];
const INSULATION_VALUES = ["pass", "fail", "not_done"];
const EL_VALUES = ["no_significant_cracks", "cracks_or_inactive_cells", "not_done"];
const RECORD_FIELDS = ["panels", "commissioning_year", "visual", "insulation_test", "el_result", "iv_power_pct", "sources_disagree"];
const OUTCOMES = ["potential_reuse", "insufficient_evidence", "not_suitable"];

export const LABELS = {
  potential_reuse: "Potential reuse assessment",
  insufficient_evidence: "Insufficient evidence",
  not_suitable: "Not suitable for the proposed reuse",
};

export const DISCLAIMER =
  "This is decision support: not a certification, not a safety approval, not a legal status and not legal advice. Removed panels that are discarded become waste (WEEE); they can only return to use through preparation for re-use by an authorised operator under Flemish and EU rules, and reinstalling panels needs the usual electrical inspection.";

export class InputError extends Error {}

const isFiniteNumber = (x) => typeof x === "number" && Number.isFinite(x);
// Safe integers only (second fresh reviewer, finding 10: 1e21 passed Number.isInteger and printed as "1e+21").
const isPositiveInt = (x) => typeof x === "number" && Number.isSafeInteger(x) && x >= 1;

function oneOf(name, value, allowed) {
  if (!allowed.includes(value)) throw new InputError(`${name} must be one of ${allowed.join(", ")}; got ${JSON.stringify(value)}`);
}

export function validateRecord(rec) {
  if (rec === null || typeof rec !== "object" || Array.isArray(rec)) throw new InputError("record must be an object");
  // Own fields only (fresh reviewer, finding 10: `in` also saw inherited fields, which the copy in applyU1 then lost).
  for (const f of RECORD_FIELDS) if (!Object.hasOwn(rec, f)) throw new InputError(`missing field: ${f}`);
  for (const f of Object.keys(rec)) if (!RECORD_FIELDS.includes(f)) throw new InputError(`unknown field: ${f}`);
  if (!isPositiveInt(rec.panels)) throw new InputError("panels must be an integer >= 1");
  if (rec.commissioning_year !== null && !(typeof rec.commissioning_year === "number" && Number.isInteger(rec.commissioning_year)))
    throw new InputError("commissioning_year must be an integer or null");
  const v = rec.visual;
  if (v === null || typeof v !== "object" || Array.isArray(v)) throw new InputError("visual must be an object");
  const keys = Object.keys(v);
  if (keys.length !== VISUAL_FIELDS.length || !VISUAL_FIELDS.every((k) => keys.includes(k)))
    throw new InputError(`visual must have exactly: ${VISUAL_FIELDS.join(", ")}`);
  if (!VISUAL_FIELDS.every((k) => Object.hasOwn(v, k))) throw new InputError("visual fields must be its own fields");
  for (const k of VISUAL_FIELDS) oneOf(`visual.${k}`, v[k], VISUAL_VALUES);
  oneOf("insulation_test", rec.insulation_test, INSULATION_VALUES);
  oneOf("el_result", rec.el_result, EL_VALUES);
  if (rec.iv_power_pct !== null && !isFiniteNumber(rec.iv_power_pct)) throw new InputError("iv_power_pct must be a finite number or null");
  if (typeof rec.sources_disagree !== "boolean") throw new InputError("sources_disagree must be true or false");
}

const SRC_IEA = "IEA-PVPS Task 13 (2026): triage tests for second-life modules = visual inspection, I-V curve, electroluminescence (EL), insulation";
const SRC_RECMA = "Sirris, 4 Sep 2026 (Recma): around 10% of incoming panels kept at least 80% of their original performance; 80% is a performance figure, not a safety threshold";

const out = (outcome, rule, reason, extra = {}) => ({ outcome, label: LABELS[outcome], rule, reason, missing: [], sources: [SRC_IEA], disclaimer: DISCLAIMER, ...extra });

// The rules R1..R7 in order (SPEC section 4). Each returns the triage output when it matches, or null.
// `pass(rec)` is the trace sentence when the rule is checked and doesn't match (SPEC v1.8 section 9.2). It says only
// what the record shows: a check that wasn't done is never described as passed (fresh reviewer, finding 6).
// triage() and explain() both walk this one list, so the trace can never disagree with the decision.
const NOT_DONE = "it counts as missing (see R6)";
const RULES = [
  { rule: "R1", pass: (rec) => (VISUAL_FIELDS.some((k) => rec.visual[k] === "unknown")
      ? `No defect was recorded as seen, but not all visual checks were done; ${NOT_DONE}.`
      : "The installer saw none of the listed defects."),
    test: (rec) => { const d = VISUAL_FIELDS.filter((k) => rec.visual[k] === "yes"); return d.length ? out("not_suitable", "R1", `Visible defect recorded: ${d.join(", ")}.`) : null; } },
  { rule: "R2", pass: (rec) => (rec.insulation_test === "not_done" ? `No insulation test result was recorded; ${NOT_DONE}.` : "The insulation test was recorded as passed."),
    test: (rec) => (rec.insulation_test === "fail" ? out("not_suitable", "R2", "The insulation test failed (an electrical safety result).") : null) },
  { rule: "R3", pass: () => "Nobody recorded a disagreement between sources, and there is no impossible power reading or future commissioning year.",
    test: (rec, currentYear) => {
      const iv = rec.iv_power_pct, implausible = [];
      if (rec.sources_disagree) implausible.push("two sources give different results");
      if (iv !== null && iv > 105) implausible.push(`measured power ${iv}% of nameplate is implausibly high (> 105%)`);
      if (iv !== null && iv < 0) implausible.push(`measured power ${iv}% is impossible (< 0)`);
      if (rec.commissioning_year !== null && rec.commissioning_year > currentYear) implausible.push(`commissioning year ${rec.commissioning_year} is in the future`);
      return implausible.length ? out("insufficient_evidence", "R3", `Conflicting or implausible evidence: ${implausible.join("; ")}.`) : null;
    } },
  { rule: "R4", pass: (rec) => (rec.el_result === "not_done" ? `No EL image result was recorded; ${NOT_DONE}.` : "The EL image was recorded with no significant cracks."),
    test: (rec) => (rec.el_result === "cracks_or_inactive_cells" ? out("not_suitable", "R4", "The EL test recorded cracks or inactive cells.") : null) },
  { rule: "R5", pass: (rec) => (rec.iv_power_pct === null ? `No power measurement was recorded; ${NOT_DONE}.` : `Measured power ${rec.iv_power_pct}% is not below the 80% performance figure.`),
    test: (rec) => (rec.iv_power_pct !== null && rec.iv_power_pct < 80
      ? out("not_suitable", "R5", `Measured power ${rec.iv_power_pct}% is below the 80% performance figure used by one Belgian operator.`, { sources: [SRC_IEA, SRC_RECMA] }) : null) },
  { rule: "R6", pass: () => "No evidence is missing.",
    test: (rec) => {
      const missing = [];
      for (const k of VISUAL_FIELDS) if (rec.visual[k] === "unknown") missing.push(`visual.${k}`);
      if (rec.insulation_test === "not_done") missing.push("insulation_test");
      if (rec.el_result === "not_done") missing.push("el_result");
      if (rec.iv_power_pct === null) missing.push("iv_power_pct");
      return missing.length ? out("insufficient_evidence", "R6", "Some evidence is missing; a missing result is never a pass.", { missing }) : null;
    } },
  { rule: "R7", pass: () => "",
    test: () => out("potential_reuse", "R7", "All recorded checks are within the stated criteria. A qualified operator must still requalify the panels.", { sources: [SRC_IEA, SRC_RECMA] }) },
];

// SPEC v1.9 section 10.1: the rules card, the ONLY wording of the rules shown to people (the page and the F2 brief are
// both generated from it). {P} = the 80% performance figure, {X} = the 105% implausible limit (rendered from facts.json).
export const RULE_CARD = {
  intro: "The seven rules are checked in this order. The first rule that matches decides the result.",
  rules: [
    { rule: "R1", when: "The installer saw at least one of these defects: broken glass; burn marks or hot spots; junction box or cable damage; backsheet cracks or delamination.", outcome: "not_suitable" },
    { rule: "R2", when: "The insulation test failed.", outcome: "not_suitable" },
    { rule: "R3", when: "The evidence conflicts or is impossible: two sources give different results, or the measured power is above {X}% of nameplate or below zero, or the commissioning year is later than the current year.", outcome: "insufficient_evidence" },
    { rule: "R4", when: "The EL image shows cracks or inactive cells.", outcome: "not_suitable" },
    { rule: "R5", when: "The measured power is below {P}% of nameplate.", outcome: "not_suitable" },
    { rule: "R6", when: "Something was not checked or not done: a visual check left as \"not checked\", no insulation test, no EL image, or no power measurement. A missing result is never a pass.", outcome: "insufficient_evidence" },
    { rule: "R7", when: "None of the rules above matched.", outcome: "potential_reuse" },
  ],
  // Clarified 15 Dec after the F2 reader (DeepSeek) said "failure" was undefined for measured power.
  u1: "Specialist results (insulation test, EL image, measured power) only count with a qualified specialist's written report. Without one, a recorded failure still counts (a failed insulation test, cracks or inactive cells on the EL image, or measured power from zero up to just below {P}%), but every other result counts as not done.",
};

function checkYear(currentYear) {
  if (!(typeof currentYear === "number" && Number.isInteger(currentYear))) throw new InputError("currentYear must be an integer");
}

export function triage(rec, currentYear = new Date().getFullYear()) {
  validateRecord(rec);
  checkYear(currentYear);
  for (const r of RULES) { const hit = r.test(rec, currentYear); if (hit) return hit; }
  throw new Error("unreachable: R7 always matches");
}

// SPEC v1.8 section 9.2: the same rules, with what each one found.
export function explain(rec, currentYear = new Date().getFullYear()) {
  validateRecord(rec);
  checkYear(currentYear);
  let result = null;
  const trace = RULES.map((r) => {
    if (result) return { rule: r.rule, status: "not_reached", detail: "Not checked: an earlier rule already decided." };
    const hit = r.test(rec, currentYear);
    if (!hit) return { rule: r.rule, status: "no_match", detail: r.pass(rec) };
    result = hit;
    return { rule: r.rule, status: "match", detail: hit.reason };
  });
  return { result, trace };
}

// SPEC v1.8 section 9.1: UI rule U1. Without a qualified specialist's written report, a recorded FAILURE still counts
// (it can only stop reuse); a recorded pass counts as not done (missing is never a pass). Returns a new record.
export function applyU1(rec, attested) {
  validateRecord(rec);
  if (typeof attested !== "boolean") throw new InputError("attested must be true or false");
  const copy = { ...rec, visual: { ...rec.visual } };
  if (attested) return copy;
  if (copy.insulation_test !== "fail") copy.insulation_test = "not_done";
  if (copy.el_result !== "cracks_or_inactive_cells") copy.el_result = "not_done";
  const iv = copy.iv_power_pct;
  if (!(iv !== null && iv >= 0 && iv < 80)) copy.iv_power_pct = null;
  return copy;
}

const SRC_PVCYCLE = "PV CYCLE Belgium (direct email replies, 17 & 18 Dec 2026; website opened 14 Dec 2026): collection points under 40 panels; free on-site pickup from 40 panels; panels handed over to PV CYCLE are treated as waste and not tested for reuse";
const SRC_FAQ = "PV CYCLE Belgium FAQ (opened 14 Dec 2026)";
const SRC_VLAREMA = "VLAREMA art. 5.2.5.6, 5.2.5.7 and 5.2.5.10 and the ministerial decree of 23 June 2017 (M.B. hergebruik AEEA), Annex 2: EMIS Navigator, version of 15 Dec 2026 (opened 15 Dec 2026)";
const SRC_AREI = "vlaanderen.be, AREI-keuring van uw zonnepanelen (opened 15 Dec 2026): the inspection must happen before the panels are put into use";
// Every source string the page may show (SPEC 12.5): the F3 check accepts a citation only if each part is one of these.
export const SOURCE_TEXTS = Object.freeze([SRC_IEA, SRC_RECMA, SRC_PVCYCLE, SRC_FAQ, SRC_VLAREMA, SRC_AREI]);

export function route(outcome, panels) {
  oneOf("outcome", outcome, OUTCOMES);
  if (!isPositiveInt(panels)) throw new InputError("panels must be an integer >= 1");
  // SPEC v1.19: PV CYCLE Belgium confirmed by email (17 Dec 2026) that "vanaf 40" and "meer dan 40" mean the same: 40 or more = free pickup; <40 = collection point.
  const recycle = panels < 40
    ? `recycling via PV CYCLE: bring the ${panels} panel(s) to a PV CYCLE collection point (make an appointment first)`
    : `recycling via PV CYCLE: request a free on-site pickup for the ${panels} panels`;
  if (outcome === "potential_reuse")
    return { steps: ["requalification by a qualified operator before any reuse; do not send the panels to the shredder first",
      "the panels may only be reused as second-hand equipment if they meet the Flemish reuse criteria for used electrical equipment; if they don't, the law says they must be handled as waste (and the ministerial decree that sets those criteria has no functionality test for solar panels, so in our reading the requalifying operator has to document its own tests)",
      "before the panels are used again: an AREI inspection by a recognised inspection body, done before the installation is switched on",
      "note: PV CYCLE Belgium confirmed directly that panels handed over to them are treated as waste and are not tested for reuse, so screening must happen before handover; PV CYCLE also notes reuse is not easy today (testing, safety, and a market for used panels)"],
      sources: [SRC_RECMA, SRC_PVCYCLE, SRC_FAQ, SRC_VLAREMA, SRC_AREI] };
  if (outcome === "insufficient_evidence")
    return { steps: ["complete the missing tests with a qualified specialist before deciding", `if no further testing: ${recycle}`], sources: [SRC_PVCYCLE] };
  return { steps: [recycle], sources: [SRC_PVCYCLE] };
}
