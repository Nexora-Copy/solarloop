# SPEC: Version D skeleton (working name "SolarLoop"), v1, 14 Dec 2026

*Written by Claude Code (Opus 5.5) BEFORE any code (rule 19c). Outside AI families write the sealed tests from this spec alone. The code must follow this spec; any change to the spec is logged at the bottom with a reason.*

## 0. What the app does (4 steps)
**Predict → Assess → Route → Measure**, for solar PV panels in Flanders (Belgium). It's a static website (no server, no accounts, no personal data). It is decision support. It never certifies anything and never gives a legal status.

## 1. Data pipeline
- **Source:** Fluvius open data, dataset `1_20-lijst-van-decentrale-productie-installaties-gekoppeld-aan-het-distributiene` (one row = one installation; fields `jaartal_in_dienstname` (text year), `type`, `postcode`, `geinstalleerd_productievermogen_kva` (AC inverter power, kVA), `peildatum`). Licence: free reuse; cite "Fluvius" + the update date.
- **PV allowlist (rule 19b):** `type` ∈ {"Photovoltaic - Photovoltaic", "Photovoltaic - Classic silicon", "Plug & Play PV"}. Any other type is excluded, and **any unknown type containing "PV" or "Photovoltaic" fails the pipeline** (fail closed).
- **Cleaning** (each row either kept or counted under exactly one reason in the cleaning log):
  - year not a 4-digit integer, or outside 1990..(snapshot year) → excluded `bad_year`;
  - kVA null, ≤ 0, or not a number → excluded `bad_kva`;
  - postcode not 4 digits, or outside 1000..9999 → kept in Flanders totals but grouped under postcode `"unknown"`, counted as `bad_postcode`.
- **Output:** per (year, postcode): `n` installations and `kva` sum; plus the totals and the cleaning log (rows read, rows kept, counts per reason, snapshot date, fetch time).

## 2. Engine (IRENA/IEA-PVPS 2016, "End-of-Life Management: Solar Photovoltaic Panels")
**Inputs:** cohorts `{year y: K_y kVA}`; a DC/AC ratio r; a loss scenario; a survivor-correction flag; the snapshot year S (= the year of `peildatum`).
- **Weibull cumulative loss:** F(a) = 1 − exp(−(a/T)^α) for a > 0; F(a) = 0 for a ≤ 0. T = 30 years.
  - `regular`: α = 5.3759; `early`: α = 2.4928.
- **Age convention (mid-year):** a cohort commissioned in year y is on average installed mid-year. The fraction of the cohort reaching end of service in calendar year t is **ΔF(y, t) = F(t − y + 0.5) − F(t − y − 0.5)**, with F of a non-positive age = 0. So in year t = y: ΔF = F(0.5) − 0.
- **DC capacity:** P_y (MW) = K_y × r / 1000. r: **1.21** (IEA-PVPS Task 1 NSR Belgium 2024, Table 1, an estimate; default) and **1.00** (lower bound). *(Was {1.00, 1.25} with "no Belgian source found" until v1.3.)*
- **Mass factor m(y), t/MW** (IRENA 2016, Figure 4, "t/MW - model data"; corrected in v1.5): (1980, 168), (1990, 146), (1995, 122), (2000, 110), (2005, 98), (2010, 92), (2015, 77), (2020, 65), (2025, 64), (2030, 59), (2050, 43); linear between points, flat outside.
- **Survivor correction (flag):** the snapshot may list only installations still connected. If ON, the original cohort is reconstructed as P_y / (1 − F(S + 0.5 − y)) (the age at the end of the snapshot year, mid-year convention). If OFF, P_y is used as is. If 1 − F(...) < 0.01, cap the divisor at 0.01 and log a warning.
- **Output:** tonnes reaching end of service in year t = Σ_y P_y′ × m(y) × ΔF(y, t), where P_y′ is P_y with or without the correction. Only cohorts with y ≤ t count.
- **Not modelled (stated on screen):** the 0.5% loss at installation; repowering/replacement before end of life; storms and damage; exports of used panels.
- **Years shown:** 2020–2040.

## 3. Sanity check (not an accuracy test)
Beside the model, the observed collection is shown as **observed**: PV CYCLE Belgium collected **1,305 t in Flanders in 2024** (of 1,491 t in Belgium). The page explains that modelled end-of-service ≠ collected (other channels exist; timing differs).

## 4. Assess: two-stage triage (pure function `triage(record)`)
**Stage 1, the evidence record (input):**
- `panels`: integer ≥ 1 (the number of panels in the batch)
- `commissioning_year`: integer, or null if unknown
- `visual` (each `"yes" | "no" | "unknown"`, recorded by the installer): `broken_glass`, `burn_marks`, `junction_box_or_cable_damage`, `backsheet_cracks_or_delamination`
- `insulation_test`: `"pass" | "fail" | "not_done"` (specialist result, recorded)
- `el_result`: `"no_significant_cracks" | "cracks_or_inactive_cells" | "not_done"` (specialist result, recorded)
- `iv_power_pct`: number (measured power as % of nameplate) or null (specialist result, recorded)
- `sources_disagree`: boolean (the person recording says two sources give different results for the same panel(s))

**Stage 2, classification: the FIRST rule that matches wins.**
| Rule | Condition | Outcome |
|---|---|---|
| R1 | any `visual` field = "yes" | `not_suitable` |
| R2 | `insulation_test` = "fail" | `not_suitable` |
| R3 | `sources_disagree` = true, OR `iv_power_pct` > 105, OR `iv_power_pct` < 0, OR `commissioning_year` > the current year | `insufficient_evidence` |
| R4 | `el_result` = "cracks_or_inactive_cells" | `not_suitable` |
| R5 | `iv_power_pct` is a number and < 80 | `not_suitable` |
| R6 | any `visual` field = "unknown", OR `insulation_test` = "not_done", OR `el_result` = "not_done", OR `iv_power_pct` is null | `insufficient_evidence` (missing is never a pass) |
| R7 | otherwise | `potential_reuse` |

- **Outcome labels on screen:** `potential_reuse` = "Potential reuse assessment"; `insufficient_evidence` = "Insufficient evidence"; `not_suitable` = "Not suitable for the proposed reuse".
- **The output** has `outcome`, `rule` (R1..R7), `reason` (one sentence), `missing` (the list of missing fields, for R6), `sources`.
- **80% is exactly the boundary:** 80.0 passes R5 (≥ 80 is not < 80). 80 is a **performance figure** used by one Belgian operator (Recma, via Sirris, 4 Sep 2026: "around 10 per cent… at least 80 per cent of their original performance"), **not a safety threshold**.
- **Every result shows the disclaimer** (wording since v1.6): "This is decision support: not a certification, not a safety approval, not a legal status and not legal advice. Removed panels that are discarded become waste (WEEE); they can only return to use through preparation for re-use by an authorised operator under Flemish and EU rules, and reinstalling panels needs the usual electrical inspection."
- **Invalid input** (panels < 1 or not an integer; a value outside the allowed set): the function raises/returns an error; it never guesses.

## 5. Route (pure function `route(outcome, panels)`)
- `not_suitable` or `insufficient_evidence` with no further testing → **recycling via PV CYCLE**: `panels < 40` → "bring them to a PV CYCLE collection point"; `panels >= 40` → "request a free on-site pickup from PV CYCLE" (v1.19: PV CYCLE Belgium confirmed by email on 17 Dec 2026 that "vanaf 40" and "meer dan 40" mean the same — at 40 or more panels, request free pickup; under 40, collection point — and that they will align the two website wordings).
- `insufficient_evidence` → first: "complete the missing tests with a qualified specialist before deciding", then "if no further testing: recycling via PV CYCLE…".
- `potential_reuse` → "requalification by a qualified operator before any reuse; do not send to the shredder first"; then the Flemish reuse criteria / M.B. 23 June 2017 Annex 2 note (v1.10); then the AREI inspection before use (v1.7); then PV CYCLE Belgium's confirmation (18 Dec 2026) that panels handed over to them are treated as waste and are not tested for reuse, so screening must happen before handover (v1.19), plus PV CYCLE's note that reuse is not easy today.

## 6. Measure
Counters: records assessed; per outcome; panels per outcome. Sample records are labelled **SAMPLE** everywhere. "Reused" is never shown without a recorded downstream confirmation (the skeleton has none, so it shows 0 confirmed).

## 7. Typed numbers (F3)
Every number on the page comes from one registry (`facts.json` or engine output) with: `value`, `unit`, `type` (observed / calculated / assumed / illustrative), `geography`, `period`, `source`, `transformation`, `limitation`. **No number is hard-coded in the HTML.** A check script fails if the HTML/JS contains a numeric literal shown to users that isn't from the registry (allowlist: years in labels, 0/1 loop indices, CSS).

## 8. Checks (one command: `./check.sh`, exit 0 = pass)
What `check.sh` runs (corrected 15 Dec after the fresh reviewer's finding 2; v1 promised more than it ran): the sealed engine cases, the sealed triage+route cases, the sealed walkthrough cases, the fresh reviewers' regression cases, our own Python tests, the consistency test, and the single-file build (which refuses a bundle that doesn't parse). **Since v1.13/v1.14, check.sh also runs** the F3 v2 sealed cases (`tests/f3_sealed.test.mjs`) and the F3 v2 page check (`tests/f3_page.sh`, headless Chrome on `dist/solarloop_f3check.html`, with 6 planted errors that must all be caught). Exit 0 = everything incl. the page check; exit 3 = all Node checks pass but Chrome could not start (e.g. inside Claude Code's sandbox): then run `sh tests/f3_page.sh` in a normal terminal. `tests/f3_dom_check.js` (v1) is replaced. The gate's `number_trace` on the page text has not been run on D yet.

## 9. Guided walkthrough (v1.8): follow one batch from removal to measure
Goal: a judge or installer sees, step by step, how one batch of removed panels is handled and **why** at each step. Everything is computed by pure functions (testable in Node); the page only renders them.

### 9.1 `applyU1(rec, attested)` (in `triage.js`): UI rule U1 as a pure function
- First validates `rec` exactly like `triage` (same InputError rules). `attested` must be a boolean, otherwise InputError.
- Returns a **new** record; the input is never changed.
- `attested === true` → a copy with the same values.
- `attested === false`:
  - `insulation_test`: stays `"fail"`; any other value becomes `"not_done"`.
  - `el_result`: stays `"cracks_or_inactive_cells"`; any other value becomes `"not_done"`.
  - `iv_power_pct`: kept only if it is a number with 0 ≤ value < 80 (a recorded failure); any other value (null, ≥ 80, < 0) becomes `null`.
  - `panels`, `commissioning_year`, `visual`, `sources_disagree` are unchanged.
- Why: without a qualified specialist's written report a recorded failure can only stop reuse, so it still counts; a recorded pass counts as not done (missing is never a pass).
- The page's form uses this function (no second copy of U1).

### 9.2 `explain(rec, currentYear)` (in `triage.js`): the rule trace
- Validates like `triage`. Returns `{ result, trace }`:
  - `result` = exactly what `triage(rec, currentYear)` returns.
  - `trace` = exactly 7 entries, in order R1..R7, each `{ rule, status, detail }`; `status` ∈ `"no_match" | "match" | "not_reached"`; `detail` is one sentence.
  - Rules before the deciding rule are `"no_match"`, the deciding rule is `"match"`, the rules after it are `"not_reached"`. Exactly one entry is `"match"`, and its `rule` equals `result.rule`. If R1–R6 don't match, R7 is `"match"`.

### 9.3 The walkthrough batches (`site/data/samples.json`, type **illustrative**, labelled SAMPLE everywhere)
Each batch: `{ id, title, story, attested, record }`. `record` uses the §4 fields; `attested` is the U1 box.
| id | panels | year | visual | insulation | EL | I–V % | attested | sources_disagree |
|---|---|---|---|---|---|---|---|---|
| S1 | 12 | 2009 | all "no" | pass | no_significant_cracks | 86 | true | false |
| S2 | 30 | 2010 | broken_glass "yes", others "no" | not_done | not_done | null | false | false |
| S3 | 64 | 2011 | backsheet "unknown", others "no" | pass | not_done | null | true | false |
| S4 | 40 | 2012 | all "no" | pass | no_significant_cracks | 74 | true | false |
| S5 | 20 | 2013 | all "no" | pass | no_significant_cracks | 92 | false | false |
These five batches are also the SAMPLE batches counted in Measure (§6), replacing the three earlier ones.

### 9.4 `walkthroughSteps(sample, currentYear)` (in `site/walkthrough.js`)
- Validates the sample (`id` non-empty string, `title`/`story` strings, `attested` boolean, `record` valid); InputError otherwise.
- Returns exactly 6 steps, in this order of `key`: `"removal"`, `"evidence"`, `"rules"`, `"result"`, `"route"`, `"measure"`. Every step has a non-empty `title` and a non-empty `why`.
  - `evidence`: `effective` = `applyU1(record, attested)`; `u1_changed` = the names of the top-level fields whose value differs between `record` and `effective`, in §4 field order (`insulation_test`, `el_result`, `iv_power_pct`).
  - `rules`: `trace` = `explain(effective, currentYear).trace`.
  - `result`: `result` = `triage(effective, currentYear)`.
  - `route`: `steps` = `route(result.outcome, record.panels).steps`.
  - `measure`: `counts_as` = `"SAMPLE"`, `confirmed_reused` = 0 (a reuse only counts after a downstream confirmation, §6).
- The page shows one step at a time with Back/Next, lists the step names (no step numbers), and has a button "Try it yourself" that loads the batch into the Assess form.
- Every number shown from a batch is typed **illustrative** with source "SAMPLE batch (made up to show how the page works)" (F3).

## 10. The rules card + falsification test F2 (v1.9)
### 10.1 The rules card (`RULE_CARD` in `triage.js`, shown on the page in Assess)
- One plain-language line per rule R1..R7: `{ rule, when, outcome }`, in the §4 order, saying "the first rule that matches decides". Plus one line for U1 (§9.1).
- It is the **only statement of the rules as a whole** shown to people (the trace and reason sentences only explain one result; their numbers must equal the registry, checked by the consistency test); the page and the F2 brief are both generated from it. Numbers in it (the 80% performance figure, the 105% implausible limit) are rendered from the registry (F3).
### 10.2 F2: can someone else apply the card and get the same answers?
- **Question:** given only the rules card and a record, does an outside reader reach the same outcome and name the same rule as the code?
- **Cases:** 10 records, picked by a seeded generator (`tests/f2_pick.mjs`, seed committed) from the cases ChatGPT already sealed (`chatgpt_sealed_v1.json` triage cases + `chatgpt_sealed_walkthrough_v1.json` explain cases), invalid-input cases excluded, at least 3 of them where several rules would match or evidence is missing/conflicting. Expected answers = the sealed ones (already in git).
- **Reader:** a different AI family from the sealer (Gemini, a new chat), given the card + the 10 records only (no code, no spec, no expected answers).
- **Pass (set in file 10, 14 Dec, before this test):** ≥ 9/10 the same outcome AND rule. **Fail →** the card is unclear: rewrite it, then re-run on 10 NEW picks (new seed), never on the same 10.
- Reproducibility is not validity: F2 shows the card is clear, not that the rules are technically right (that needs a qualified person).

## 11. Prediction, decision and verified outcome, kept apart (v1.11)
Three kinds of claim, never mixed or added together: **PREDICTION** (the model in Predict: what may reach end of service), **DECISION SUPPORT** (triage + route: what the recorded evidence allows for one batch), **VERIFIED OUTCOME** (what really happened to a batch, backed by a document). Each section heading carries its kind as a badge.

### 11.1 `checkOutcome(decision, report)` (in `site/outcome.js`), pure
- `decision` ∈ the 3 triage outcomes (§4). `report` = `{ kind, confirmed_by, evidence_ref }`:
  - `kind` ∈ `"recycled" | "reused" | "stored" | "unknown"`;
  - `confirmed_by` ∈ `"pv_cycle" | "requalifying_operator" | null`;
  - `evidence_ref`: a string or null (a document reference such as a PV CYCLE collection receipt number or the operator's requalification report number; never a name).
- Invalid input (anything outside these sets, extra or missing fields, non-string ref) → InputError.
- `ref` = `evidence_ref` with invisible format characters (Unicode category Cf, e.g. zero-width spaces) removed, then trimmed; it counts only if 1–100 characters (code points) remain. (v1.12)
- Inputs are read once into a plain copy; objects must be plain (prototype Object or null) and have exactly the listed own keys, counting non-enumerable and symbol keys (v1.12). `panels` must be a safe integer ≥ 1 (v1.12, also in §4).
- Returns `{ status, reason }`, `status` ∈ `"verified" | "reported" | "conflict" | "unknown"`. The FIRST matching line wins:
  1. `kind = "unknown"` → `"unknown"`.
  2. `kind = "reused"` and `decision ≠ "potential_reuse"` → `"conflict"` (reuse of a batch the rules did not clear is flagged, never counted as a success).
  3. `kind = "stored"` → `"reported"` (storage is not an end outcome; it never becomes verified).
  4. `kind = "recycled"`, `confirmed_by = "pv_cycle"` and a ref that counts → `"verified"`.
  5. `kind = "reused"`, `confirmed_by = "requalifying_operator"` and a ref that counts → `"verified"`.
  6. otherwise → `"reported"` (said, but not backed by the right confirmer and a document).
- `reason` is one sentence.

### 11.2 `summarize(batches)` (in `site/outcome.js`), pure
- `batches` = list of `{ decision, panels, sample, report }`; `report` may be null (no outcome recorded yet). Validated like above; `panels` integer ≥ 1; `sample` boolean.
- Returns `{ real, sample }`, each: `decided` = for each of the 3 decisions `{ n, panels }`; `verified` = `{ recycled: {n, panels}, reused: {n, panels} }`; `reported` = n; `conflict` = n; `unknown` = n; `no_report` = n (report null).
- SAMPLE batches only ever count in `sample`; real ones only in `real`. Verified counts come only from `status = "verified"`.

### 11.3 Page
- Measure shows the three kinds as separate blocks; "Confirmed reused" = `real.verified.reused.n` (no longer a fixed 0).
- Each assessed batch in Measure gets a small "Record what happened" form (kind, confirmed by, document reference) with the note "a document reference, not a name; nothing leaves this browser". The batch then shows its status and reason.
- Predict's heading badge: PREDICTION; Assess and Route: DECISION SUPPORT; Measure: DOCUMENTED OUTCOME.
- **v1.12 wording (fresh reviewer, finding 1):** the internal status stays `"verified"` (sealed), but the page never calls it "verified": it shows **"DOCUMENTED (as recorded here; this tool has not seen the document)"**, shows the document reference next to it, and the reason says "recorded as confirmed by …", never "confirmed". The third kind of claim is called DOCUMENTED OUTCOME. A batch's outcome form starts from its current report (kind "unknown" if none); each batch shows a running number and its panel count, and can be removed.

## 12. F3 v2: the app's number check, permanent (v1.13)
**Why:** F3 v1 had known gaps: it did not compare a shown number with its registry value, did not check calculated values, skipped citation text, read "1,0" as the two numbers 1 and 0, and ran only by hand in a browser. the author (15 Dec): the vault gate keeps its number policy B as a TEMPORARY fix until Judging Day; **the app's version is the full, permanent fix**. This section replaces §7's checking rules; §7's registry rules stay.

**Shape.** A pure module `site/f3.js` (no DOM) exports three functions. A thin browser part reads the rendered page into "pieces" and calls `checkPieces`. The sealed tests call the pure functions directly in Node.

### 12.1 `parseNumbers(text)` → `{ numbers, dates, errors }`
The page is English (en-GB): comma = thousands separator, dot = decimal point. Rules, applied in this order:
1. **Rule names are not numbers:** the whole words `R1` … `R7` are removed first.
2. **Dates:** a token `YYYY-MM-DD` (4 digits, hyphen, 2 digits, hyphen, 2 digits, not touching other digits) goes to `dates` as a string and is not a number.
3. **Number tokens:** a token is a maximal run that starts and ends with a digit and contains only digits, `,` and `.`. A comma or dot that is not followed by a digit is punctuation, not part of the token ("1, 2" = 1 and 2; "1305." = 1305; "1,305," = 1305).
4. **Valid forms only** (all others go to `errors` as `{code: "AMBIGUOUS_FORMAT", token}` and are NOT added to `numbers`):
   - plain digits: `1305`, `0`, `007` (= 7);
   - grouped: a first group of 1 to 3 digits, then one or more groups of `,` + exactly 3 digits: `1,305`, `1,137,152`;
   - either of those + `.` + one or more digits: `1.5`, `1.00`, `1,305.5`.
   - So these are errors: `1,0`, `1,00`, `12,34`, `1,0000`, `1305,000` (first group over 3 digits), `1.305,5` (comma after the dot), `5.2.5.6` (more than one dot), `1,305,00`.
5. **Sign:** `-` (U+002D) or `−` (U+2212) directly before a token is a minus sign only if the character before it is not a digit or a letter (start of text, space, `(`, etc.). Otherwise it is a hyphen/range dash and the token is positive. `–` (en dash) is never a minus.
6. Digits glued to letters still count (`CO2` → 2): a number hidden in a word is still a number.
7. Each valid token becomes `Number(token without commas)`, with its sign. Order = order of appearance.

### 12.2 `checkShown(shown)` → `null` (fine) or an error code
`shown = { text, value, digits, approxStep, unit }` describes one number shown on the page:
- `text`: the visible text of the element (e.g. `"1,305 t"`, `"≈1,010 t"`, `"1.00"`, `"0.8×"`).
- `value`: the true value (registry value, or the calculated value). `digits`: the declared number of decimals (integer ≥ 0) or `undefined`. `approxStep`: a positive number (e.g. 10 or 1) or `undefined`. `unit`: a string or `undefined`.
Checks, first failure wins:
1. `text` (after an optional leading `≈`) must contain exactly one number by §12.1 with no errors, else `SHOWN_FORMAT`.
2. If `text` starts with `≈`: `approxStep` must be given, else `APPROX_UNDECLARED`; the shown number must equal `Math.round(value / approxStep) * approxStep` exactly, else `SHOWN_MISMATCH`.
3. If not approximate: let `d` = decimals written in the shown number (`"1.00"` → 2, `"1,305"` → 0). The allowed precision is `digits` if declared, else the decimals of `value` written in plain JS (`String(1.21)` → 2, `String(1)` → 0, `String(1.0)` → 0). If `d` > allowed → `SHOWN_PRECISION` (the page claims more precision than the registry declares: this settles the "1.00 vs 1.0" question for the app: **precision is declared in the registry, never guessed from how a number was typed**). Then the shown number must equal `value` rounded to `d` decimals (|shown − value| ≤ 0.5 × 10^−d + 1e−9), else `SHOWN_MISMATCH`.
4. If `unit` is given: the text after the number must be exactly `" " + unit` or `unit` (no space, for `%` and `×`), else `UNIT_MISMATCH`. If `unit` is undefined, any text after the number is allowed only if it contains no digit (else `SHOWN_FORMAT`).

### 12.3 `checkPieces(pieces, data)` → `{ ok, failures }`
`failures` is a list of `{ code, i }` (`i` = index of the piece), in piece order; within one piece, in the order of the checks below. `ok` = no failures.
`data = { facts, samples, results, citeTexts }`: `facts` = facts.json's `facts` object; `samples` = samples.json's list; `results` = results.json; `citeTexts` = the list of reviewed source strings (built from code constants and the registry; see 12.5).
Each piece is `{ kind, text, ... }`; kinds:
- **`plain`**: visible text outside every typed element. Any number or any `AMBIGUOUS_FORMAT` error → `UNTYPED`. (Dates too → `UNTYPED`.)
- **`fact`** `{ id, cls, text, unit_shown }`: a registry number. Unknown id → `FACT_UNKNOWN`. Any of the 8 required fields missing or `""` (`value, unit, type, geography, period, source, transformation, limitation`) → `FACT_FIELD`. Type not in {observed, calculated, assumed, illustrative} → `FACT_TYPE`. `cls` (the element's type class) ≠ the fact's type → `FACT_CLASS`. Then `checkShown({text, value: fact.value, digits: fact.digits, unit: unit_shown ? fact.unit : undefined})`; its code is the failure.
- **`calc`** `{ key, cls, text, value, from, approxStep, unit }`: a calculated or observed-from-data number. `cls` not in {calculated, observed} → `CALC_CLASS`. `value` not a finite number → `CALC_NO_VALUE`. `from` missing → `CALC_NO_SOURCE`. `from` forms: `"res:/a/b/c"` (a JSON pointer into `results`; `~1` = `/`, `~0` = `~`) → the value there; `"ratio:res:/p|fact:id"` → (value at pointer) / (fact value); `"count"` → counted in the browser (checked by the sealed outcome tests, not here); anything else, or a pointer that does not resolve to a finite number → `CALC_SOURCE_BAD`. If the source value differs from `value` (relative difference > 1e−9) → `CALC_SOURCE_MISMATCH`. Then `checkShown({text, value, digits: undefined, approxStep, unit})` — for a calc, allowed precision when not approximate is: the shown decimals must be ≤ `digits` given on the piece if any, else any precision is allowed but the shown number must still equal the value rounded to its shown decimals.
- **`sample`** `{ id, cls, text }`: `id` = `"S3.panels"` form. `cls` ≠ `illustrative` → `SAMPLE_TYPE`. Unknown sample or field → `SAMPLE_UNKNOWN`. `text` (trimmed) ≠ `String(record[field])` → `SAMPLE_MISMATCH`.
- **`sample_box`** `{ type }`: a box holding a sample; `type` ≠ `illustrative` → `SAMPLE_TYPE`.
- **`rule`** `{ text, nums }`: triage/route output. `nums` missing or not an array → `RULE_NO_LIST`. Any `AMBIGUOUS_FORMAT` → `AMBIGUOUS_FORMAT`. Any number not in `nums` → `RULE_NUMBER`. (One failure per code per piece.)
- **`axis`** `{ axis, text }`: `axis` = `"x"`: the text must be one integer year 1980–2050 → else `AXIS_BAD`. `"y"`: one number ≥ 0 by §12.1 with no errors → else `AXIS_BAD`. `"label"`: exactly one 4-digit year 1980–2050 and nothing else, or exactly one date equal to `results.input.snapshot_date` or to the first 10 characters of `results.input.dataset_modified` → else `AXIS_BAD`.
- **`cite`** `{ key, text }`: `key` = `"user-reference"` → no check (a person's own reference, shown in quotes). Otherwise: remove one leading label `"Source: "`, `"Sources: "` or `"Data: "`; split the rest on `" · "`; every part must be exactly one of `citeTexts`, else `CITE_UNKNOWN`.
- **`attr`** `{ name, text, owner }`: a `title`, `aria-label`, `placeholder` or `alt` attribute. `owner` = `"fact:<id>"` → the text must equal exactly `` `${type} · ${geography}, ${period} · ${source} · ${limitation}` `` of that fact, else `ATTR_MISMATCH`. Otherwise, every number in it must be a year 1980–2050 and every date must be allowed as in `axis`/`label`; anything else (incl. `AMBIGUOUS_FORMAT`) → `UNTYPED_ATTR`.
- Unknown `kind` → `PIECE_UNKNOWN`.

### 12.4 Running it (check.sh, headless)
`check.sh` builds the single file, then runs Chrome headless (the installed browser, no download) on a copy with the extractor + `f3.js` added; the copy writes its result into the page; `check.sh` reads it. Any failure, or no result → CHECK FAILED. **Self-test (the checker is not dead):** the same run also checks planted copies of the page, each with one mutation (a fact shown wrong, "1,0" in plain text, a calc span without a source, a changed sample number, an unknown citation, a number in a title); every one must produce at least one failure, else CHECK FAILED.

### 12.5 What `citeTexts` holds
The exact strings people may see as a source: every `SRC_*` string and source list item in `triage.js`, every fact's `` `${source}. ${limitation}` ``, `"IRENA and IEA-PVPS 2016"`, and the credits line with the dataset date from `results.json`. A source string is reviewed where it is written (in code or the registry), never invented inside the checker.

### 12.6 Separate from the vault gate
The vault gate (`nexora_gate.py`) keeps policy B (thousands groups of 3 count as equal; a claim may have fewer decimals than its source, not more) as a TEMPORARY fix; its 4 disputed cases (e.g. "1.00" vs "1.0") are decided on Judging Day. This section does not touch the gate.

### 12.7 Clarifications (v1.14, after the seal)
- **A dot or comma before a token's first digit is not part of the token** (rule 3 already says a token starts with a digit): "R7.5" → R7 is removed, ".5" gives the number 5, not 0.5. (Sealed case P30 said 0.5; a blind DeepSeek referee called the spec UNCLEAR there; decided here.)
- **Disputed sealed cases:** the sealed key is never edited. Where the code and the key differ, a third family judges blind (answers labelled X/Y and shuffled, authors hidden) against the spec text only; the verdicts are committed in `tests/sealed/f3v2_disputes.json`, which must quote the sealed answer exactly; the runner prints the agreed and disputed counts apart. First use: 5 disputes (P27, P30, C17, C19, C52); 4 decided for the spec text, 1 UNCLEAR → this clarification.
- **Planted errors** are planted in the live test page one at a time and undone (not separate copies); the page must check clean again afterwards ("restored").
- **`ratio:res:<pointer>|fact:<id>`** splits at the last `|fact:` (the page's series keys contain `|`).
- **Tooltips carry no untyped numbers:** the series and sensitivity tooltips now say "the lower DC/AC bound" / "the central DC/AC estimate" in words instead of "1.00" / "1.21", and the installations tooltip no longer repeats the dataset's file name (it contained digits).

### 12.8 After the fresh reviewer (v1.15): 15 findings, regressions sealed first
- **Facts show exactly their declared decimals** (`digits`, else the value's own), nothing before the number, no unit text when the unit isn't shown (`SHOWN_DECIMALS`, `SHOWN_PREFIX`, `UNIT_MISMATCH`). Fewer decimals hid differences (1.21 shown as 1).
- **Calculated numbers:** an allowlist `tests/f3_calc_map.json` fixes each key's source, type class and nearby year label (`CALC_UNMAPPED`, `CALC_MAP_MISMATCH`, `CALC_LABEL_MISMATCH`); an exact calc declares `data-digits` and shows exactly that many (`CALC_DECIMALS`); the rounding step must be 1 or 10 (`APPROX_STEP_BAD`).
- **Counts are recounted by the checker:** a bare `"count"` is no longer a source; `count:<pointer>` points into the checker's own recount (the sealed `summarize` over the batches, the sealed walkthrough per sample).
- **Rule text with a known wording** (route steps, the triage reason) must equal the sealed function's text exactly (`RULE_TEXT_MISMATCH`); dates in rule text are refused.
- **Axis:** x/y only inside the chart; a y tick may not exceed 2× the plotted series' maximum. A typed element inside another typed element fails (`NESTED_TYPED`); a user reference outside Measure is an unknown citation.
- **Non-ASCII digits** are always an error; a non-breaking space before a unit is fine; approximate values compare with a float tolerance.
- **Page part:** visibility by `checkVisibility()`; every `<details>` opened while checking; the tab title and more planted errors (19, each with its exact code, on the planted element; "not applicable" when a state has no target); any exception → a written failing result.
- **Scripts:** `tests/f3_page.sh` rebuilds the test copy first; exit 2 only when Chrome is missing or can't start; Chrome ran but no result, too few pieces (< 150), a planted error missing or caught with another code → exit 1. The disputes file is pinned by hash and must hold 5 cases. `tests/f3_pins.test.mjs` pins every source string and every fact's value/digits/unit/type/source/limitation.
- **Residual gaps (logged, not fixed):** the chart line's position is not checked against the data (only the ticks); text outside a number's span (e.g. a "%" written after a no-unit fact) is not tied to the fact's unit; walkthrough and batch-tag sentences still use a pooled number list; numbers written as words ("seven rules") are not read; `<input>` values are user input and not checked.

### 12.9 The five residual gaps closed (v1.17, after DeepSeek's honesty check of v1.16) — new checks in `checkPieces`
New piece kinds and fields. Sealed cases of v1.13 stay valid: nothing below changes `parseNumbers` or `checkShown`. Per piece, the first failure only is reported (a design choice: one clear reason per piece; the other pieces are still all checked).
1. **Chart (kind `chart`)** `{ key, years, ticks: [{ text, y, gridY }], points: [[x, y], …], obs: { fact, year, cx, cy } }`, all read by the page part from the DRAWN SVG: `ticks` = each y-axis label (`text`, its `y`) paired with the grid line drawn for it (`gridY`); `points` = the `points` attribute of the drawn `polyline`; `obs` = the drawn circle. Checks, first failure wins:
   - `CHART_SCALE_BAD`: fewer than 2 ticks; a tick text that isn't one valid §12.1 number; fewer than 2 different tick values; a label not 4 px below its grid line (|gridY − (y − 4)| > 0.5); a tick off the line `Y(v) = a − b·v` derived from the lowest and highest tick values through their `gridY` (> 0.5 px).
   - `CHART_LINE_MISMATCH`: `years` (= `results.years`) not at least 2 strictly increasing integers; unknown `key`; a year with no finite value in `results.series[key]`; a point count ≠ year count; point i's y off `Y(series[key][years[i]])` by > 0.5 px; point i's x off `x0 + (x_last − x0)·(years[i] − years[0])/(years_last − years[0])` by > 0.5 px.
   - `CHART_POINT_MISMATCH`: `obs` missing; unknown fact or a non-finite value; `obs.cy` off `Y(value)` by > 0.5 px; `obs.year` not in `years`; `obs.cx` off the x of that year by > 0.5 px.
2. **The unit word right after a fact shown without its unit**: a `fact` piece may carry `after` = the visible text right after the element, up to the next digit or 40 characters. Only when `unit_shown` is false and the fact's other checks passed. Leading spaces and punctuation (`, ; : ( ) [ ] - –`) are removed first. A "unit token" = one of: `%`, `€`, `$` (symbols: match at the start, whatever follows) or the words `t`, `tonnes`, `tons`, `kg`, `g`, `W`, `kW`, `MW`, `GW`, `kWh`, `MWh`, `GWh`, `EUR`, `USD`, `panels`, `modules`, `years` (word: match only if followed by a non-letter or the end; "total" does not start with the word "t"). If the fact's unit starts with "%", `after` must start with "%"; otherwise if `after` starts with a unit token that is not the first token of the fact's unit → `UNIT_MISMATCH`.
3. **Walkthrough sentences**: elements that show a string from the sealed `walkthroughSteps` carry `data-expect-wt="<path>"` (`story`, `why`, `result/reason`, `trace/3/detail`, `steps/0`, …). The walkthrough box records the sample id and the step index it was rendered with (`data-sample`, `data-step`, written in the same render as its content), and the page part resolves the path in `walkthroughSteps(sample)[step]` → a `rule` piece with `expected`. **A path that doesn't resolve to a string → the piece gets `expected_error: true` → `RULE_EXPECT_BAD`** (it can never pass by showing a placeholder). **Inside the walkthrough body, every rule text with a digit or a number word that is NOT inside a `data-expect-wt` element or a typed element gets `must_expect: true` → `RULE_NO_EXPECTED`.**
4. **Numbers written as words, in plain text**: in a `plain` piece, the whole words zero, two, three, four, five, six, seven, eight, nine, ten, eleven, twelve, dozen, twenty, thirty, forty, fifty, hundred, thousand, million, billion (any letter case) → `UNTYPED`. Not on the list, on purpose: "one" (mostly a pronoun: "one Belgian operator") and ordinals ("first"). Rule areas outside the walkthrough body are not checked for words (their wording comes from the sealed functions or the reviewed rules card, which the consistency test ties to the code).
5. **Form values loaded from a SAMPLE** (kind `sample_input`) `{ id: "S3.panels", value }`: the page part reads the SAMPLE id from the visible SAMPLE label above the form (`#form-sample-note [data-sample]`), and `value` = the form control's CURRENT value (`input.value`), for each of `panels`, `commissioning_year`, `iv_power_pct` (all three always produce a piece; a missing control → `value` undefined). `value` must equal `String(record[field])`, or `""` when the record value is null (else `SAMPLE_MISMATCH`); unknown sample/field → `SAMPLE_UNKNOWN`. Limit, stated honestly: if the user edits a loaded SAMPLE, this check flags it (the form still says SAMPLE but no longer equals it) — a true flag, not a false one. Values in a form with no SAMPLE label are the user's own input and are not checked.

### 12.10 The final review cycle (v1.18): reviewer 2 attacked, reviewer 3 reviewed reviewer 2
- **Clicked states, automatically:** the page check itself clicks through 52 states (the page as it loads, 8 chart settings, every walkthrough step of 5 samples, 5 SAMPLE loads, 5 SAMPLE submits, a hand-filled batch, saved outcomes); every state must check clean (`tests/sealed/fresh_reviewer/rv3_page.json`: at least 52).
- **Units and settings fixed by the calc map:** each entry fixes the unit ("" = nothing after the number) and, for model numbers, the setting picked with the radio buttons (read on the test side, never through the page's own `seriesKey`).
- **Chart:** higher values drawn higher (b > 0); time left to right; at least 2 drawn year labels, each at its year's x (±0.5 px); the observed point at its fact's own year; the chart's series = the picked setting.
- **Citations:** the list of allowed source strings is built on the test side from `tests/f3_cites.json` (pinned) and the pinned registry; a fact's Sources row must show THAT fact's source; route/triage/walkthrough source lines only their own sources.
- **Lists and titles:** a list shows exactly as many items as the sealed function returns (`LIST_COUNT_MISMATCH`); sample picker titles and the form's SAMPLE label are exact; a sample number inside the walkthrough belongs to the batch shown.
- **Freshness:** `tests/test_results_fresh.py`: results.json = the engine now (168 values), and the engine's T and alphas = the facts shown. Pins widened: the cites file, every fact's period/geography, the rules card.
- **Script:** a 120-second watchdog; a hang = FAIL.
- **Known limits, stated honestly (reviewer 3's list):** where a number comes from is partly the page's own claim (records, form → triage); a calc's position on the page (column, sentence slot) isn't checked; closed lists of units, number words and digit kinds (½, Ⅻ not seen); false alarms on synonyms ("tonnes" after a fact in t); tooltips accept any year 1980–2050; the SAMPLE recount checks rendering, not the SAMPLE data's truth; only the first line and point of the chart are read; a unit glued to its number is accepted for any unit. **Not yet done:** the page check passing through `check.sh` in a normal terminal (exit 0) — the author's terminal.

## Spec change log
| Date | Change | Why |
|---|---|---|
| 14 Dec 21:58 | **v1.1, resolving ChatGPT's 24 ambiguities (sealed file `tests/sealed/chatgpt_sealed_v1.json`); no sealed expected value changes.** (1) **Validation first, everywhere:** all three functions validate their whole input before any rule runs and raise an error on anything invalid (AMB-01, 06, 12–14, 16, 19, 20, 24). Engine: cohort keys are integer years (JSON string keys parsed strictly), K_y finite and ≥ 0, r finite and > 0, scenario ∈ {"regular", "early"}, years integers. Triage: every field must be present; `visual` has exactly the 4 fields; booleans are never numbers; `iv_power_pct` is a finite number or null; `panels` is an integer ≥ 1 (not a boolean). Route: outcome ∈ the 3 outcomes; panels as in triage. (2) The survivor divisor is **max(1 − F(S + 0.5 − y), 0.01)** with the same scenario α; if S < y the age ≤ 0, so F = 0 and the divisor is 1 (AMB-03, 04, 05). (3) Mass interpolation endpoints are inclusive, constant outside (AMB-10). (4) The output is **annual** tonnes, at full float precision; rounding happens only for display (AMB-09, 11). (5) Negative power → R3 is **intended**: an impossible reading is bad evidence, not a low result (AMB-15). (6) A null commissioning year can still give R7 **on purpose**: the rules judge measured condition, not age (AMB-17). (7) `current_year` is a **parameter** (default: the real current year); the tests pass 2026 (AMB-18). (8) Route returns `{steps: [..]}`, an ordered list of instruction strings; for `insufficient_evidence` the first step is "complete the missing tests", then the PV CYCLE fallback "if no further testing: recycling via PV CYCLE…" (AMB-21, 22). (9) Panels and kVA are never converted into each other (AMB-23). | The outside test writer found real gaps before any code existed (rule 19c working as designed). |
| 14 Dec 2026 (after `date` 22:12) | **v1.2 route at exactly 40 panels.** The primary pages, opened live: PV CYCLE's FAQ says pickup "vanaf 40 panelen" (from 40); its pickup page says "minder dan 40" → collection points and "meer dan 40" → pickup. So **40 is ambiguous at the source**; the route now says so and offers both. <40 → point, >40 → pickup. Sealed ROUTE-01 and ROUTE-03 (40 → expects "collection point") still pass, **because the honest answer contains both options**, not because the case was changed. Spec v1's "≤ 40 → point" came from a secondary reading of the 2024 report. | Gemini Deep Research A flagged it; Claude Code opened both pages (L2). |
| 14 Dec 2026 22:18 (from `date`) | **v1.3, from DeepSeek's blind attack (verified items only).** (1) DC/AC: **1.21** = IEA-PVPS Task 1 NSR Belgium 2024, Table 1 ("The average considered DC/AC ratio is 1.21 (estimation)"; opened, L2) is the default; 1.00 stays as a lower bound; 1.25 is dropped. (2) The Predict step is a "technical end-of-life scenario", not a waste forecast; early loss = stress scenario; survivor = sensitivity. (3) UI rule **U1**: specialist results count only with the box "from a qualified specialist's written report"; otherwise they're set to not done/null before triage (missing is never a pass). triage() is unchanged. (4) Disclaimer: not a certification, safety approval or legal status; removed panels are waste. (5) Measure is "this browser only". (6) Every number is also listed visibly (Sources section), not only on hover. | DeepSeek (third family) + primary sources opened by Claude Code |
| 14 Dec 2026 22:24 (from `date`) | **v1.4, from the fresh reviewer (9 findings, sealed `6df832e`).** U1 becomes asymmetric: unattested FAILURES still count, unattested passes count as not done. Measure counts SAMPLE batches separately. The engine warns when the survivor floor is hit. Years/postcodes/kVA are ASCII-only (`[0-9]`), engine years 1900–2100. Each registry fact has its own display `digits`. The chart has an axis title. check.sh keeps every exit code and adds a consistency test (rule constants in triage.js vs facts.json; series keys in results.json vs the DC/AC facts). | Fresh reviewer (Claude Opus, no shared context) |
| 14 Dec 2026 22:28 (from `date`) | **v1.5, mass table corrected.** NotebookLM (sources-only) answered "NOT IN SOURCES" for 98/92/76/63; Claude Code then read IRENA 2016 Figure 4's data table (L2): model data 2015 = **77**, 2020 = **65**, 2025 = **64**, 2000 = 110, 2030 = 59. v1 had 76/63/63, a flat 98 before 2005 and a flat 63 after 2025: a transcription error from file 04 (14 Dec 16:17), copied into the spec and then into the seal. New sealed cases v2 (ChatGPT, `aacc9ab`) before the code change; v1 ENG-03/05/06/07 are superseded (they encoded the wrong values). Also: "79%" is of used panels, not tonnage; €1.50 is for framed silicon panels. | NotebookLM + IRENA PDF (L2) |
| 14 Dec 2026 22:30 (from `date`) | **v1.6, disclaimer.** "Removed panels are waste" was too absolute: per Gemini DR B's research notes (L1, not yet verified), panels become waste when **discarded**; a direct reuse with documented working condition may never become waste. New wording: "Removed panels that are discarded become waste (WEEE)…" + "not legal advice" + "reinstalling needs the usual electrical inspection". | Gemini DR B notes (L1) |
| 15 Dec 2026 09:02 (from `date`) | **v1.7, legal claims verified (L2, official pages):** WFD art. 3(1) waste = what the holder **discards** (EUR-Lex) → the v1.6 disclaimer stands; Materialendecreet art. 36 end-of-waste conditions (codex.vlaanderen.be); **AREI inspection before use** (vlaanderen.be) → added as a route step for potential reuse. | Claude Code, from Gemini DR B's notes |
| 15 Dec 2026 09:31 (from `date`) | **v1.8, guided walkthrough (§9)** (+ at 09:32: the §4 disclaimer and §5 route text brought up to date with v1.2/v1.6/v1.7; only the change log had them before): `applyU1` (U1 as a pure function, used by the form), `explain` (a 7-rule trace), 5 SAMPLE batches in `samples.json` (replacing the 3 earlier samples), `walkthroughSteps` (6 steps, each with a why). Written BEFORE code; ChatGPT (temporary chat) seals the answer key from this spec alone. | Piece 1 of the build order (Session State §10.3); ChatGPT build partner called the walkthrough the demo's core |
| 15 Dec 2026 09:45 (from `date`) | **v1.9, rules card + F2 (§10):** one plain-language card (`RULE_CARD`) is the only wording of the rules shown to people; F2 = an outside family applies it to 10 seeded picks from ChatGPT's sealed cases (≥9/10 outcome AND rule, set in file 10 before the test). | Piece 2 of the build order; F2 was defined 14 Dec in file 10 |
| 15 Dec 2026 10:16 (from `date`) | **F2 result: PASS 10/10** (DeepSeek, new chat, blind; card frozen in `b2b16d0`; Gemini failed twice with an error first). The reader flagged that the U1 line never said what a "failure" is for measured power → U1 line clarified (failure = failed insulation, EL cracks, or power from zero to just below {P}%), matching applyU1 exactly. F2 did not exercise the U1 line (all records attested): a future F2 should include unattested records. | DeepSeek F2 run, `tests/f2_runs/deepseek_run1.json` |
| 15 Dec 2026 10:17 (from `date`) | **v1.10, legal step in the potential-reuse route** (L2, opened at EMIS Navigator 15 Dec): reuse as second-hand equipment only if the Flemish reuse criteria are met, otherwise it must be handled as waste (VLAREMA art. 5.2.5.6, 5.2.5.7, 5.2.5.10); the 2017 reuse decree's Annex 2 has no test for solar panels, so the requalifying operator documents its own tests. Article numbers sit in the sources line. Sealed route phrases unchanged. | Gemini B2 report → verified by Claude Code (file 13) |
| 15 Dec 2026 10:17 (from `date`) | **v1.11, prediction / decision / verified outcome kept apart (§11):** `checkOutcome` (a verified outcome needs the right confirmer + a document reference; reuse of a batch the rules didn't clear = conflict), `summarize` (real and SAMPLE never mixed), badges on the sections. Written BEFORE code; ChatGPT (temporary chat) seals it. | Piece 3 of the build order; the ChatGPT build partner called this the biggest weakness |
| 15 Dec 2026 10:22 (from `date`) | **§11 built:** `site/outcome.js` passed ChatGPT's sealed key **37/37 on the first run** (28 checkOutcome + 8 summarize + hash). Page: kind badges on Predict/Assess/Route, Measure split into DECISION SUPPORT and VERIFIED OUTCOME blocks, a "Record what happened" form per batch. Browser: a SAMPLE batch's verified reuse leaves "Confirmed reused" at 0; a real one raises it to 1; reuse of a not-suitable batch shows CONFLICT; F3 passes. | Piece 3 |
| 15 Dec 2026 10:36 (from `date`) | **v1.12, from the second fresh reviewer (11 findings):** "VERIFIED" was shown for a claim this tool never checked (any 1–100 characters, even a name or a zero-width space) → shown as DOCUMENTED (self-recorded, document not seen), reference displayed, Cf characters stripped; inputs read once into plain copies (non-enumerable/symbol keys, getters); safe-integer panels; card ≠ only wording (trace/reasons too); F2 claim narrowed to "10/10 on R1/R2/R3/R6/R7, attested only; card U1 line edited after the run"; the route's "operator has to document its own tests" marked as our reading; 80% figure: Recma's baseline is original performance, the tool compares with nameplate (assumption stated). Regressions sealed before fixes. | Fresh reviewer (Opus, no shared context) |
| 15 Dec 2026 19:54 (from `date`) | **v1.13, F3 v2 (§12): the app's number check made permanent.** the author: the vault gate keeps policy B as a TEMPORARY fix; the app's version is the full fix. Pure `site/f3.js` (`parseNumbers`, `checkShown`, `checkPieces`): strict en-GB number grammar ("1,0"/"1,00" = AMBIGUOUS_FORMAT, never split), every shown number compared with its registry/results value, precision declared in the registry (settles "1.00 vs 1.0" for the app), calc provenance, exact citation strings, attribute text, headless run in check.sh with a planted-error self-test. Written BEFORE code; ChatGPT (temporary chat) seals it. | the author's instruction 15 Dec evening; closes F3 v1's logged gaps (register B2, B3 part) |
| 15 Dec 2026 20:07 (from `date`) | **v1.14, F3 v2 built:** `site/f3.js` + `tests/f3_page.js` + `build_single.py --f3` + `tests/f3_page.sh`; check.sh runs both (exit 3 when Chrome can't start). Sealed key: 113/118 on the first run; the 5 differences went to a blind DeepSeek referee: 4 for the spec text, 1 UNCLEAR → §12.7. Page check in Claude Code's built-in browser: 0 failures across all 6 scenario settings, 5 walkthroughs, 5 sample assessments, a hand-filled batch and saved outcomes (up to 227 pieces); 6/6 planted errors caught. Page changes: provenance attributes on every calculated number, the cites list, tooltips without untyped numbers. | the author: the app's version is the full fix; vault gate policy B stays TEMPORARY |
| 15 Dec 2026 20:24 (from `date`) | **v1.15, fresh reviewer (Opus, no shared context): 15 findings (5 HIGH), 12 reproduced.** Regressions committed BEFORE the fixes (`c6e88e7`; 7/40 then, 40/40 now). All 15 handled: fixed as §12.8, 5 residual gaps named there. Page check in the built-in browser: 48 states (8 settings, every walkthrough step, 5 assessments, a hand-filled batch, 3 outcomes), 0 failures, 19/19 planted errors at load. | Fresh reviewer |
| 16 Dec 2026 09:14 (from `date`) | **v1.16, the five residual gaps of §12.8 (§12.9):** chart line + observed point tied to the data through the drawn ticks; the unit word right after a no-unit fact; walkthrough sentences equal to the sealed walkthrough's text; number words in plain text; SAMPLE values in the form. Written BEFORE code; an honesty check of its claims and an outside seal come next (file 20 step 1). | the author's final-cycle order (file 20) |
| 16 Dec 2026 09:20 (from `date`) | **v1.17, after the honesty check of v1.16** (DeepSeek, new chat, read only §12.9; 15 points, saved word for word in `tests/sealed/f3v2_spec1216_honesty_deepseek.txt`, hash eeae69f5… matches its page): chart read from the drawn SVG with grid lines and the observed point's x; degenerate years and missing values defined; the unit-word list widened with word boundaries and punctuation; an unresolved walkthrough path is its own failure; walkthrough digits must sit in an expected element; zero/dozen added; SAMPLE values read from the real form controls, label read from the visible SAMPLE note. Still before the seal and the code. | DeepSeek honesty check (step 2 of the order of work, done this time) |
| 16 Dec 2026 09:32 (from `date`) | **v1.17 built (§12.9):** ChatGPT's seal 55 cases (`cdd4cda`): 43/56 on the first run; 13 differences → DeepSeek blind referee: 13/13 for the spec (11 because ChatGPT's test facts lacked the required fields, so they stop at FACT_FIELD; 2 chart cases). Because that left the unit-word rule untested from outside, ChatGPT wrote 16 more cases with complete facts without seeing code (`447264b`): **16/16 on the first run**. Page: number words found in the live page ("The seven rules", "from zero" in the rules card, "Two sources…", "Three kinds…" in prose) → the card text is now a rule area, the prose reworded. Planted errors 19 → 24 (5 for the new checks). Built-in browser: 52 states, 0 failures, 24/24. `check.sh`: all Node checks pass; the page check needs a normal terminal (exit 3 here). | final cycle step 1 (file 20) |
| 16 Dec 2026 10:00 (from `date`) | **v1.18, the final review cycle (§12.10):** reviewer 2 (fresh Opus): 15 findings, 9 reproduced; reviewer 3 (fresh Opus) reviewed reviewer 2: 13 confirmed, 1 partly (false alarms only), 1 fix wrong as written, 8 new; MUST-fix list done: clicked states automatic (52/52 clean), units + settings in the calc map, chart x labels/direction/observed year/setting, test-side citations + key tied to text, list counts, exact titles, results freshness + engine = facts, wider pins, watchdog. Regressions committed BEFORE fixes (`28816ef`: 3/17 → 17/17). Built-in browser: 215 pieces at load, 52 clicked states clean, 31/31 planted errors. | Reviewers 2 and 3 (file 20) |
| 18 Dec 2026 23:03 (from `date`) | **v1.19, real-world operator confirmations from PV CYCLE Belgium (2 emails, 17 & 18 Dec 2026):** (1) On 17 Dec 2026, PV CYCLE Belgium confirmed that "vanaf 40" and "meer dan 40" mean the same — **at 40 or more panels, request free on-site pickup; under 40, bring to a collection point** — and stated they will align the two website wordings. `route()` now returns pickup-only at `panels >= 40`. Original sealed files (`chatgpt_sealed_v1.json` ROUTE-01/ROUTE-03 and `chatgpt_sealed_walkthrough_v1.json` S4) are **never edited**; their 40-panel expectations are recorded in the test runners as superseded by the operator's 17 Dec confirmation and verified against the new pickup-only contract. (2) On 18 Dec 2026, PV CYCLE Belgium granted written permission to name PV CYCLE Belgium as Belgium's collective management body for PV recycling and confirmed that **all panels handed over to them are treated as waste and go straight to recycling without testing whether they still work** — confirming that reuse screening must happen before handover. Added as a factual note in `route("potential_reuse", ...)` and `facts.json` (no personal employee names published). New regression `tests/sealed/pvcycle_40_v119.test.mjs` written BEFORE the code fix (rule 19c). | PV CYCLE Belgium direct email replies (17 & 18 Dec 2026; files 30 & 34) |
