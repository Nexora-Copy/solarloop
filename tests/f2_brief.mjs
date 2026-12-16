// F2 brief (SPEC v1.9 section 10.2): builds the text the outside reader gets, from the SAME rules card the page shows
// (RULE_CARD + facts.json) and the seeded picks (tests/f2_cases.json, records only, neutral ids). No expected answers.
// Run: node tests/f2_brief.mjs > $TMPDIR/f2_brief.txt     Written by Claude Code, 15 Dec 2026.
import { readFileSync } from "node:fs";
import { RULE_CARD, LABELS } from "../site/triage.js";

const facts = JSON.parse(readFileSync(new URL("../site/data/facts.json", import.meta.url), "utf8")).facts;
const picks = JSON.parse(readFileSync(new URL("./f2_cases.json", import.meta.url), "utf8")).picked;
const fill = (s) => s.replaceAll("{P}", String(facts.reuse_performance_figure.value)).replaceAll("{X}", String(facts.implausible_power_limit.value));

const out = [
  "You are checking whether a set of written rules is clear. Below is a rules card from a small decision-support tool for removed solar panels, a legend for the records, and 10 records. Apply the card to each record, exactly as written, as a careful person would. Do not use outside knowledge, and do not fix the rules: if a rule is unclear, still pick your best reading and say what was unclear.",
  "",
  `For each record give the outcome (one of: "${LABELS.not_suitable}", "${LABELS.insufficient_evidence}", "${LABELS.potential_reuse}") and the rule that decided it (R1 to R7). The current year is 2026.`,
  "",
  'Answer as JSON only: {"answers":[{"id":"C01","outcome":"...","rule":"R?","unclear":""}, ...], "card_problems":["..."]}',
  "",
  "=== RULES CARD ===",
  RULE_CARD.intro,
  ...RULE_CARD.rules.map((r) => `${r.rule}: ${fill(r.when)} → ${LABELS[r.outcome]}`),
  fill(RULE_CARD.u1),
  "",
  "=== RECORD LEGEND ===",
  '- visual.*: the installer\'s visual checks. "yes" = the defect was seen, "no" = not seen, "unknown" = not checked.',
  '- insulation_test: "pass", "fail" or "not_done".',
  '- el_result (the EL image): "no_significant_cracks", "cracks_or_inactive_cells" or "not_done".',
  "- iv_power_pct: measured power as % of nameplate; null = not measured.",
  "- sources_disagree: true = two sources give different results.",
  "- commissioning_year: the year the panels were first used; null = unknown.",
  "- panels: the number of panels.",
  "- All specialist results in these records come with a qualified specialist's written report.",
  "",
  "=== RECORDS ===",
  ...picks.map((c) => `${c.id}: ${JSON.stringify(c.record)}`),
];
console.log(out.join("\n"));
