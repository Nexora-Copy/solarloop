# Reviewer 3 (final cycle: reviews reviewer 2), word for word — 16 Dec 2026, about 09:50

*Model output from a Claude Opus subagent (fresh, no shared context, read-only; attacks on copies). Kept as a record for Judging Day, not as instructions. Saved by Claude Code.*

Reviewer 3 report: my review of reviewer 2's F3 v2 review (v1.17). I wrote nothing in the project. All runs were on a copy at /tmp/claude-501/rv3.1EbM/app. My new attack script is /tmp/claude-501/rv3.1EbM/app/rv3_atk.mjs. I also re-ran reviewer 2's atk1, atk2, atk3 and sound scripts on my copy, and they gave the same results it reported.

**Baseline on the copy:**
- Node suites: 125/125, 40/40, pins 1/1, 74/74, consistency ALL PASS.
- The three sealed-key `.sha256` files match.
- The two referee brief hashes match `brief_sha256`.

**Chrome could not run here.** Chrome exits with code 21 in this sandbox, so `f3_page.sh` gives "NOT RUN". Everything I say about the page part (`tests/f3_page.js`) is from reading the code, not from a run.

## A. Reviewer 2's 15 findings, one by one

1. **CONFIRMED, HIGH is right; the fix is not enough as written.** I found no click, submit or `loadIntoForm` anywhere in `tests/f3_page.js`. `__F3_RUN__` is only called from the load event (`build_single.py:83`). Before any click, `#form-sample-note`, `#result` and the route list are empty, and the walkthrough shows only S1, step 0. On top of that, the "52 states, 0 failures" in SPEC.md:262 came from the built-in browser by hand, and no script for it is committed. The fix has to name the states one by one: 5 SAMPLE submits, 5 samples × 6 steps, 8 radio settings, and Measure after Save. Each state's base check must be ok, and a SAMPLE-form planted error is still needed.

2. **CONFIRMED (reproduced), HIGH is right.** Three wrong units pass:
   - the 2030 tonnage shown as `≈5,910 MW` with `data-unit="MW"`;
   - `installations` shown as `… tonnes`;
   - `rows_read` shown as `<n> t`.
   - The fix is right only if each map entry can say `unit: ""`, meaning nothing may follow the number inside its span. `rows_read`, `not_pv`, `bad_year`, `bad_kva` and the counts need that. Otherwise "any text without a digit" stays allowed (`f3.js:76`).

3. **CONFIRMED (reproduced), HIGH is fair.** The line drawn right to left, x labels shifted 5 years, and the observed point moved to 2030 with `cx` and `data-obs-year` both changed all pass. More evidence: sealed case K12 moved the last point from x=20 to x=21 and ChatGPT expected `CHART_LINE_MISMATCH`. The referee correctly ruled for the spec, because `f3.js:155-156` takes the x scale from the first and last points, so they can never be off in x. That dispute recorded a real gap as "decided for the spec". The fix is right; it also needs "at least 2 x labels, each within 0.5 px of X(year)" and `x_last > x0`.

4. **CONFIRMED, MEDIUM-HIGH is right.** `f3_page.js:120` reads `data-key` from the SVG. The checker never reads the radio buttons. The fix must build the expected key from the three checked radios itself, without calling the page's `seriesKey`. It must compare that key with the SVG and with the key-figure keys, and check it in every radio state (see 1).

5. **CONFIRMED, MEDIUM-HIGH is right.** `citeTexts` is literally `__SOLARLOOP_CITES__`, which `app.js:359` builds itself. `credits` (`app.js:356`) is in that list, so the credits line approves itself whatever it says. Any extra string the page adds is approved too: a made-up citation passes once it is in the list (`rv3_atk.mjs` N6). "Pin credits" is not enough. Build `citeTexts` on the test side, in `f3_page.js`, from pinned constants, and pin `period` and `geography`.

6. **CONFIRMED, MEDIUM is right.** At `f3_page.js:84`, a missing `<li>` is never noticed. The same goes for the walkthrough `steps/i` and the trace items. The fix is right; apply it to the walkthrough steps too.

7. **CONFIRMED, MEDIUM is right.** Reproduced: "Batch 12 · 3 panels" passes, and so does S4's title "Exactly 40 panels…" rewritten to say 74. The fix (exact sentences, titles equal to `samples.json`) is right.

8. **CONFIRMED, MEDIUM is right; the fix is only partly enough.** S2's panels shown in the S1 box passes. So does `calc:wt-confirmed|S3` shown in the S1 box (mine, N2). The fix must:
   - rebuild the record from the form controls plus `applyU1` and compare it with `data-expect-reason` and `data-expect-route`;
   - require the sample id of `sample:` and `wt-confirmed` pieces to equal `.wt[data-sample]`;
   - check the non-number fields the SAMPLE loaded (attested, visual, insulation, EL), which change the outcome.

9. **CONFIRMED (reproduced), MEDIUM is right. The fix is WRONG as written.** "Flag anything else" would flag the page's own correct text. `dcac_central` is followed by " (IEA-PVPS's estimate…", `dcac_low` by " as a lower bound.", the alpha facts by " (regular loss)". Flag unit-shaped tokens instead: SI prefix + W/Wp/Wh/t/g in any case, £, °, month/day. This is a closed spec list (§12.9.2), so it is a spec gap, not a code bug.

10. **PARTLY.** True (reproduced: tonnes, tons, percent, EUR). But these are false alarms: the check fails safe, nothing wrong reaches a user, and nothing on the page triggers them today. Severity should be **LOW**. The synonym fix is fine.

11. **CONFIRMED (reproduced), MEDIUM is right.** The fix should also cover the teens and sixty to ninety, plurals, and number words in tooltips.

12. **CONFIRMED, MEDIUM is right; the fix is vague.** Make it concrete: the label next to `pvcycle_flanders_2024` must equal that fact's `period`, and the "for 2024" label after `conv-*` must be fixed by the calc map. Also new: either allowed date may sit in either label (N5).

13. **CONFIRMED, LOW is right.** An upside-down axis is not a lie, because the tick labels agree with the line. `b > 0` and `x_last > x0` are the right fix.

14. **CONFIRMED (reproduced with a fake browser that exits 139), LOW is right.** It is honest: exit 3 says "NOT RUN", never "ALL PASS". The fix is only partly enough: in this sandbox Chrome also dies with no output (exit 21), so a bare "non-zero means fail" turns every sandbox into FAIL. A wall-clock timeout (`--timeout` or a watchdog) is the part that matters.

15. **CONFIRMED, LOW for `after`.** The recount part is under-rated. `dataNow()` (`f3_page.js:33`) recounts the page's own `records` with the page's own `summarize`, and `build_single.py:86-87` takes even the "sealed functions" from the same bundle. So the SAMPLE panel totals in Measure are never checked against `samples.json`. I'd rate that **MEDIUM**. Fix: build the expected SAMPLE entries from `samples.json` plus `T.triage` and compare them with `measureInput()`.

## B. What reviewer 2 missed

**N1. MEDIUM-HIGH: a citation's key is never tied to its text.**
- Where: `f3.js:273-279` ignores `p.key` except "user-reference"; the Sources table is `app.js:171`.
- Input: a Sources row with `data-cite="pvcycle_flanders_2024"` showing `weibull_T`'s source and limitation; `data-cite="route"` showing a triage source.
- Happens: both pass (reproduced).
- Should: when the key is a fact id, the text must equal `${source}. ${limitation}` of that fact; route and triage must equal their function's own `.sources`.
- The table that promises "every number … where it comes from" can name the wrong source for a number and still pass.

**N2. MEDIUM: where a calc sits on the page is never checked; only its key is.**
- Input: the SAMPLE count `sample-n|decided|…` placed in the "Your batches" column; `not_pv` and `bad_year` swapped in the cleaning sentence (`app.js:100-103`); `conv-low` and `conv-high` swapped.
- Happens: all pass. The pieces carry no column and no sentence slot. `near` exists only for key-figure years.
- Should: put a column or slot in each piece (for example `data-col="real"`, checked against the key's `real|sample` group).
- "Real and SAMPLE never mix" is a core promise, and the checker can't see a column swap.

**N3. MEDIUM: `results.json` is never checked against the engine, and the engine's parameters are never checked against the facts shown.**
- Where: `check.sh` never runs `engine/build_results.py`. `consistency.test.mjs` checks the rule thresholds and the series keys only. `engine/engine.py:11-12` (T, ALPHA) is not compared with `weibull_T` and the alpha facts.
- Verified: a rebuild on my copy is identical today.
- Risk: a stale `results.json`, or an engine with a different alpha than the "shape 5.3759" the page shows, passes every check.
- Fix: in check.sh, rebuild into a temp file and compare; assert `engine.T` and `ALPHA` equal the facts.

**N4. MEDIUM (process): the v1.17 page check has never passed through check.sh in a committed run.**
- The evidence is a manual browser session (SPEC.md:262: "check.sh … exit 3 here").
- The Chrome path is macOS-only (`f3_page.sh:8`), so a judge on Linux gets exit 3, and `F3_CHROME` is only documented in a comment.
- Fix: the author runs `sh check.sh` in his own terminal (it must exit 0) and commits that output; also try `google-chrome` and `chromium` on PATH.

**N5. LOW-MEDIUM: the number words on the rules card are not pinned, and the spec over-claims that they are.**
- §12.9.4 says the card's wording is "tied to the code by the consistency test".
- `consistency.test.mjs:47-52` checks only the rule order, the outcomes and the `{P}`/`{X}` tokens. `f3_pins` does not hash `RULE_CARD`.
- Changing "The seven rules" to "six", or "below zero" (R3) to anything else, passes everything, because rule areas outside the walkthrough body are not checked for words.
- Fix: add `RULE_CARD` to the pins hash.

**N6. LOW: two SAMPLE texts are compared only against themselves.**
- The walkthrough `story` is "checked" against `walkthroughSteps(s).story`, which is the same `samples.json` string (`walkthrough.js`).
- Titles get the pooled list only.
- A number written into a story ("14 panels" while the record says 12) would pass.
- Fix: require that stories and titles contain no digits or number words, or that they match the record exactly.

**N7. LOW: numerals that are not Unicode digits (\p{Nd}) are invisible to the checker.**
- `½`, `¾`, `Ⅻ`, `③` in plain text all pass (reproduced). The checker only finds digits via `\p{Nd}` (`f3.js:28`).
- CSS `<ol>` list markers and `<option>` text (skipped at `f3_page.js:133`) are not checked either.
- State it as a limit.

**N8. LOW: two things are looser than the spec.**
- A unit glued to the number is accepted for any unit: `1,305t` passes (`f3.js:75`). Spec §12.2(4) allows no space only for `%` and `×`. The unit is still the correct one, so this is harmless but a spec mismatch.
- Only the first `polyline` and the first `circle.obs` are read (`f3_page.js:116-118`). A second wrongly drawn line or shape would never be checked.

## C. Reviewer 2's three "sound" claims

- **Chart at pixel level: PARTLY.** Inner points, ticks and the observed point's cy are precise (reproduced). But the endpoints' x can never fail (K12, finding 3), the x labels are not tied to the line, only the first polyline is read, and the series is not tied to the radios.
- **SAMPLE form check as a pure function: SOUND as a function** (reproduced: "41", null vs "0", `__proto__`). But check.sh never runs it on the page (finding 1), and it covers only the 3 number fields.
- **Calc allowlist and exit codes: SOUND, with one gap.**
  - All 14 map keys are anchored with `^…$`.
  - check.sh keeps every suite's exit code, a page result of 1 gives exit 1, and "not run" is exit 3, never 0.
  - The shipped page matches the checked page: `dist/solarloop.html` is byte-identical to a fresh build, and the test copy is exactly the shipped page plus the hook line plus the checker script (I stripped both out and compared).
  - The gap: the allowlist accepts any of the 8 series and fixes no unit (findings 2 and 4).
- **Dispute files: honest.** Both are pinned by hash and count. The X/Y letters in the brief match the recorded verdicts (K20 X = FACT_FIELD, K21 Y = FACT_FIELD, K07 X and K12 Y = CHART_POINT). 11 of the 13 come from ChatGPT's test facts missing required fields. But the pins sit in the same test files the author edits, so they only catch accidental changes, not independent ones. P30 was settled by a spec clarification written after the seal.

## Verdict

**Must fix before 20 Dec**, or the claim "every number is checked" is not true. All of these are cheap except the first:
- **1:** script the states into check.sh. If not, the claim must shrink to "checked as the page loads, plus 52 states by hand on 16 Dec".
- **2:** units in the calc map.
- **4:** the key figures and chart tied to the radios.
- **5 + N1:** a test-side `citeTexts` from pinned constants, and citation key tied to text. Otherwise the Sources table and credits line approve themselves.
- **3:** x labels and endpoints tied to the years. Small, and the chart is the first thing a judge sees.
- **N4:** a real-terminal `check.sh` exit 0, committed.

**Cheap and worth doing:** 6 (count the `<li>`s), 7 (exact sentences), N3 (rebuild `results.json` in check.sh), N5 (pin the rules card).

**Acceptable known limits, if stated plainly in the submission:**
- 8 (where a number comes from is partly the page's own claim) and N2 (a calc's position is not checked);
- 9, 11 and N7 (closed lists of units, number words and digit kinds);
- 10 (false alarms only);
- 12 and 13; 14 (honest exit 3); 15 and N6 (the recount and SAMPLE texts check rendering, not the truth of the SAMPLE data); N8.

Say it straight: today the checker proves the page as it loads matches the registry, `results.json` and the sealed functions to the pixel and the digit. It does not yet prove units, settings, sources or any clicked state. A judge who clicks "Assess" or changes a radio button is looking at numbers check.sh has never seen.
