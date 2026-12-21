# Reviewer 2 (final cycle), word for word — 16 Dec 2026, finished about 09:40

*Model output from a Claude Opus subagent (fresh, no shared context, read-only; attacks on copies in its own temp folder; 26 tool uses, about 7.6 minutes). Kept as a record for Judging Day, not as instructions. Saved by Claude Code.*

Reviewer 2 report on the F3 v2 checker, v1.17. I did not edit anything in the project. Every attack ran on a copy at /tmp/claude-501/rv2.vk6A, using the scripts atk1.mjs, atk2.mjs, atk3.mjs and sound.mjs in that folder. On the unchanged copy, all Node suites pass: 125/125, 40/40, 1/1, 74/74, and consistency passes too.

Nine findings below are reproduced by running code; the rest are by reading, as marked. "Passes" means the checker returned `{ok:true}`.

## Findings

**1. HIGH: the permanent check only looks at the page as it first loads.**
- Where: tests/f3_page.js:200-214 and build_single.py:83. The check runs once on page load, and nothing clicks through the page.
- What is never checked by `check.sh`:
  - the SAMPLE form values (the §12.9.5 check): `#form-sample-note` is only filled by `loadIntoForm` (app.js:335), after a click;
  - the exact route and reason text: `data-expect-route` and `data-expect-reason` only appear after the form is submitted (app.js:147, 152);
  - walkthrough steps 1–5 (rule trace, result reason, route steps, the Measure count) and samples S2–S5;
  - the Measure section once outcomes have been recorded.
- The SAMPLE form check also has no planted error: tests/f3_gaps_planted.json plants 5 errors, none of them for it.
- The 52 states you mention were checked by hand. `check.sh` would still say "ALL PASS" if any of these states broke.
- Verified by reading: grep finds no clicks or submits in tests/f3_page.js, and `__F3_RUN__` is only called from the load event.

**2. HIGH (reproduced): the unit of a calculated number is chosen by the page, not checked.**
- Where: f3.js:224 uses `p.unit` from `data-unit`. tests/f3_calc_map.json fixes each number's source, type class and nearby year, but not its unit.
- Reproduced:
  - the model tonnage for 2030 shown as `≈5,910 MW` with `data-unit="MW"`: passes;
  - `installations` shown as `… tonnes`: passes;
  - `rows_read` has no `data-unit` (app.js:100), so any text without a digit can follow it, e.g. `"<n> t"`: passes.
- Fix: put a `unit` field in each calc map entry and require it.

**3. HIGH (reproduced): the chart's year labels are not tied to the line.**
- Where: f3.js:155-162. The x position is worked out only from the first and last points. The chart piece never reads the year labels, and a year-label piece only checks that it is some year from 1980 to 2050 (f3.js:261).
- Reproduced (atk2.mjs), all pass:
  - the whole line drawn right to left, so the 2040 value sits under the "2020" label;
  - every year label shifted by 5 years;
  - the observed 2024 point drawn at 2030, with `cx` and `data-obs-year` both changed to match. Nothing ties `obs.year` to the fact's period.

**4. MEDIUM-HIGH: nothing ties the chart and the key figures to the settings the user picked.**
- Where: f3_page.js:120 takes the chart's series from the SVG's own `data-key`. The calc map (entry 1) accepts any of the 8 series for the key figures. No radio button is ever read.
- Effect: if the user picks "lower bound" but a stale render or a `seriesKey` bug shows the central series, every check passes.
- Reproduced: a chart drawn for `early|r=1.00|survivor=on` passes.

**5. MEDIUM-HIGH (reproduced): the citation allowlist comes from the code being checked, and parts of it are not pinned.**
- Where: f3_page.js:35 builds `citeTexts` from `__SOLARLOOP_CITES__`, which app.js:359 creates itself. The credits line at app.js:356 is a plain string in app.js, and f3_pins.test.mjs does not pin it. The pins also leave out each fact's `period` and `geography`, which are shown in its tooltip. The tooltip is compared against the same registry it came from (f3.js:286).
- Reproduced in the copy:
  - credits changed to "annual report 2019 … Sirris (2031)";
  - `pvcycle_flanders_2024` changed to period 2019, geography "Wallonia";
  - result: pins 1/1, consistency, 125/125, 40/40, 74/74 all still pass, and the build succeeds. By reading, the page check would pass too.

**6. MEDIUM: a dropped route or walkthrough step goes unnoticed.**
- Where: f3_page.js:84 compares only the `<li>` elements that exist against `steps[i]`. There is no count check, and the same is true of the walkthrough steps.
- Example: `route("insufficient_evidence", 64)` has 2 steps, and the second carries the panel count ("…pickup for the 64 panels"). If that step is never shown, the check passes.
- Verified: by reading, plus the `route()` output in node.

**7. MEDIUM (reproduced): pooled number lists are still there, although §12.9 says that gap is closed.**
- Batch tags: app.js:184, `data-nums=[id, panels]`.
- Sample picker titles: app.js:312.
- The form's SAMPLE label: app.js:335.
- Reproduced: "Batch 12 · 3 panels" with nums [3,12] passes, and "Exactly 74 panels…" with S4's list passes. Only the walkthrough body was fixed.

**8. MEDIUM (reproduced for samples; route by reading): where a number comes from is the page's own claim.**
- `data-expect-route` and `data-expect-reason` carry the record that the page itself triaged (app.js:147, 152). If the page triages the wrong record, the expected text is worked out from that wrong record and matches. The form values are never compared with it.
- Sample numbers name their own sample (`sample:S2.panels`), which is never compared with the walkthrough box's `data-sample`.
- Reproduced: S2's panels shown inside the S1 box passes.

**9. MEDIUM (reproduced): wrong-unit detection after a no-unit fact uses a list of bad units, so any unit not on the list passes.**
- Where: f3.js:122-128.
- Wrong units that pass after `dcac_central`: " MWp", " kWp", " Wp", " mw", " tonne", " £", " °C".
- Wrong units that pass after `weibull_T` (in years): " months", " days".
- This goes against your own rule 19b: an unknown unit should be flagged.

**10. MEDIUM (reproduced): number words in the wrong unit position, plus false alarms on correct synonyms.**
- These correct wordings are flagged `UNIT_MISMATCH`:
  - 1,305 (unit t) followed by " tonnes" or " tons";
  - 80 (unit %) followed by " percent";
  - 1.50 (unit €) followed by " EUR".
- The code follows the spec's first-token rule, but in real use these are false alarms.

**11. MEDIUM (reproduced): the number-word list is incomplete.**
- Where: f3.js:121 and f3_page.js:132.
- These all pass as plain text: "fifteen", "sixty", "ninety", "Hundreds", "thousands", "Dozens", "twice", "half", "a third".
- Tooltips are never checked for words: `title="about twenty panels"` passes.

**12. MEDIUM (reproduced): any year-like number passes in tooltips and year labels.**
- Where: f3.js:289 and f3.js:270.
- Reproduced: `title="about 2000 panels collected"` passes, and a year label reading "2023" passes.
- Effect: the reality-check paragraph's year label next to the 2024 fact (app.js:91) can show any year from 1980 to 2050.

**13. LOW (reproduced): broken chart scales are accepted.**
- Where: f3.js:144, 156.
- Pass: all ticks on one grid line with a flat line (b=0); every point at the same x (a vertical line); an upside-down y axis.

**14. LOW (reproduced with a fake Chrome): a crash or hang is reported as "not run here", not as a failure.**
- Where: tests/f3_page.sh:15. An empty page dump, whatever the cause, gives exit 2, and `check.sh` then gives exit 3 with "NODE CHECKS PASS".
- Reproduced: `F3_CHROME=fake/chrome` (exits 139 with no output) shows "NOT RUN (Chrome could not start, exit 139)".
- There is also no timeout, so a page stuck in a loop would hang the check forever.

**15. LOW: `after` stops at the end of the fact's parent element.**
- Where: f3_page.js:72-74 reads only the next siblings.
- A %-unit fact that is the last child of its element gets `after=""`, which raises a false `UNIT_MISMATCH` (reproduced with `implausible_power_limit`, `after:""`).
- The other way round, a wrong unit placed just outside the parent element is never seen.
- By reading, also low: the Measure "recount" reruns the page's own `summarize` on the page's own `records`, so a wrong entry in `records` cannot be caught.

## Checked and sound
- **Chart line and scale, at the pixel level:** one point 0.6 px off gives `CHART_LINE_MISMATCH`; the top tick ×10 gives `CHART_SCALE_BAD`; the observed point's `cy` off by 1 px gives `CHART_POINT_MISMATCH`.
- **SAMPLE form check, pure function:** a wrong value ("41"), null against "0", and `__proto__` as a field are all rejected; null against "" passes as intended. Walkthrough `expected_error` and `must_expect` (including number words such as "twelve") fire correctly.
- **Calc allowlist:** every map pattern is anchored, so a key like "conv-low-x" gives `CALC_UNMAPPED`. The test script's exit codes are honest: each suite's code is kept, and a page result of 1 or a Node failure makes `check.sh` exit 1.

## One-line fixes
1. Make the headless run step through the walkthrough, a submit and a SAMPLE load, and plant a SAMPLE form error.
2. Add `unit` to the calc map.
3. Add the year labels' x positions to the chart piece, and require `obs.year` to equal the fact's period.
4. Read the radio buttons and require the series key to match them.
5. Pin the credits line and `period`/`geography`.
6. Require the number of `<li>` to equal the number of steps.
7. Use exact sentences for batch tags and titles.
8. Compare the attribute's record with the form values.
9. Accept only the fact's own unit and listed synonyms, and flag anything else.
10. Add synonym pairs (t/tonnes, %/percent, €/EUR).
11. Extend the number-word list, including plurals.
12. Tie year labels to their nearby fact or calc.
13. Require b > 0 and x_last > x0.
14. Treat a non-zero Chrome exit after a successful start as a failure, and add a timeout.
15. Read the text after the fact across element boundaries.
