// SolarLoop guided walkthrough (SPEC v1.8 section 9.4). A pure function: one SAMPLE batch -> six steps, each with a why.
// The page only renders these steps. Written by Claude Code, 15 Dec 2026, after ChatGPT sealed the answer key (1b23712).
import { triage, route, applyU1, explain, InputError } from "./triage.js";

const U1_FIELDS = ["insulation_test", "el_result", "iv_power_pct"];

export function walkthroughSteps(sample, currentYear = new Date().getFullYear()) {
  if (sample === null || typeof sample !== "object" || Array.isArray(sample)) throw new InputError("sample must be an object");
  if (typeof sample.id !== "string" || !sample.id.trim()) throw new InputError("sample.id must be a non-empty string");
  if (typeof sample.title !== "string" || typeof sample.story !== "string") throw new InputError("sample.title and sample.story must be strings");
  const record = sample.record;
  const effective = applyU1(record, sample.attested); // validates the record and the attested flag
  const u1_changed = U1_FIELDS.filter((k) => record[k] !== effective[k]);
  const { trace } = explain(effective, currentYear);
  const result = triage(effective, currentYear);
  const r = route(result.outcome, record.panels);
  return [
    { key: "removal", title: "Removal", panels: record.panels, commissioning_year: record.commissioning_year, story: sample.story,
      why: "Every batch starts with how many panels came off the roof: the route depends on that number. The commissioning year is kept as context: the rules judge measured condition, not age, and only check that the year isn't in the future (rule R3)." },
    { key: "evidence", title: "Evidence", record, attested: sample.attested, effective, u1_changed,
      why: sample.attested
        ? "The specialist results come with a qualified specialist's written report, so they count as recorded."
        : "There is no qualified specialist's written report, so a recorded pass counts as not done, while a recorded failure still counts, because it can only stop reuse (missing is never a pass)." },
    { key: "rules", title: "Rules, in order", trace,
      why: "The seven rules are checked in a fixed order and the first one that matches decides, so the same evidence always gives the same result." },
    { key: "result", title: "Result", result,
      why: "The result is decision support: it says what the recorded evidence allows, never a certification, a safety approval or a legal status." },
    { key: "route", title: "Route", steps: r.steps, sources: r.sources,
      why: "The route follows from the result and the number of panels in the batch." },
    { key: "measure", title: "Measure", counts_as: "SAMPLE", confirmed_reused: 0,
      why: "The batch is counted in this browser under SAMPLE, apart from real batches. A reuse only counts once a downstream operator confirms it, so confirmed reuse stays at zero." },
  ];
}
