# SolarLoop: what to do with solar panels that come off a roof in Flanders

SolarLoop is a static web page for installers in Flanders. It does four things:

1. Predict how many tonnes of solar panels reach end of life each year, from 1,137,152 installation records in Fluvius open data (snapshot 30 Nov 2026).
2. Assess a removed batch with seven written rules and say "potential reuse, get it tested", "not enough evidence" or "not suitable".
3. Route the batch: a PV CYCLE collection point for small batches, free pickup for large ones.
4. Measure what really happened to each batch, kept apart from what the rules suggested.

It is decision support. It never certifies a panel and gives no legal status.

Built for Arbiter Hacks V1, theme "Rethinking Waste", by one high-school student in Belgium.

## Measured results

| What we measured | Result | Reproduce |
|---|---|---|
| Real data, cleaned with a log | 1,139,531 Fluvius rows read; 1,137,152 solar installations kept; the other 2,379 dropped, each with a logged reason (not solar, bad year, bad kVA, bad postcode) | `data/cleaning_log.json`, `pipeline/fetch_fluvius.py` |
| Forecast next to what was really collected | Model for 2024: 1,218 t (regular lifetimes, DC/AC 1.21). PV CYCLE collected 1,305 t in Flanders in 2024. The early-loss scenario gives 5,994 t, so the page shows a range, not one number. This is a plausibility check: model end-of-life mass and collected mass are not the same quantity. | `python3 -I tests/test_results_fresh.py` |
| Can someone else apply the rules the same way? | An AI from a different model family (DeepSeek), given only the printed rules card and 10 sealed cases, reached the same outcome and the same rule on 10 of 10. The pass bar (9 of 10) was written down before the test. It also flagged two unclear sentences in the card. | `node tests/f2_score.mjs tests/f2_runs/deepseek_run1.json` |
| Real-world check by the operator | Our page found that PV CYCLE Belgium's own website gave two different rules for exactly 40 panels ("vanaf 40" on the FAQ, "meer dan 40" on the pickup page), so it showed both options at 40 and flagged the conflict. We asked PV CYCLE Belgium. They answered within 12 hours (email, 17 Dec 2026): both wordings mean the same, at exactly 40 panels you can request pickup, below 40 you bring them to a collection point, and they will check their website so it says the same everywhere. The page will switch to "40 or more = pickup" in the next release, through the same test-first process. | the operator's reply, quoted in the project log |
| Does the rules card change decisions? | Two AI families acted as installers and decided the same 10 sealed batches twice: first on their own judgment, then with the rules card. Without the card, 16 of 20 decisions matched the sealed answer, and 4 sent a batch on as "potential reuse" although a check was missing or a reading was impossible. With the card: 20 of 20 matched outcome and rule, and 0 such errors. These are AI stand-ins, not human installers. | `tests/ux_runs/` (briefs, answers, scores) |
| Does the number checker catch wrong numbers? | 31 of 31 wrong numbers planted on the page were caught, each with its exact error code. No false alarms on the 215 numbers shown at load or across 52 clicked page states. | `sh tests/f3_page.sh` |
| Tests with answers fixed in advance | 321 sealed cases (engine 19, rules 21, walkthrough 45, outcomes 37, number checker 125 + 74) and 92 regression cases from reviewers, all passing | `sh check.sh` (exit 0) |

## Why

PV CYCLE collected 1,305 tonnes of panels in Flanders in 2024 (its annual report). Almost all of it goes to recycling. Some of those panels still work: in Sirris's Recma project, about 10% of incoming panels kept at least 80% of their original performance. An installer standing next to a pile of panels has no simple way to tell which ones are worth a reuse test, so they all go to the shredder.

## Try it

Open `dist/solarloop.html` in a browser. It is one file and works offline.

To run from source, serve the `site/` folder with any static server, for example:

```
python3 -m http.server 8765 --directory site
```

then open http://127.0.0.1:8765.

Your batches stay in your browser (localStorage). You can export them as a JSON file. Nothing is sent anywhere.

## How the numbers are kept honest

Every number on the page has a type: observed, calculated, assumed or illustrative. Each one comes from a registry (`site/data/facts.json`) with its source and its limitation. A checker (`site/f3.js`) reads the rendered page and fails if a shown number does not match its source, has the wrong unit or precision, or has no type at all. The page check also plants 31 wrong numbers on purpose and fails unless it catches each one with the right error code.

The forecast is a scenario model (IRENA and IEA-PVPS 2016 Weibull curves), not a measured result. It sits next to PV CYCLE's observed 2024 tonnage as a plausibility check. The two are not the same quantity, and the page says so.

## Tests

One command runs everything:

```
sh check.sh
```

Exit 0 means every suite passed, including the headless Chrome page check (215 numbers at load, 52 clicked page states, 31 planted errors caught). Exit 3 means the Node and Python suites passed but Chrome could not start, which happens inside some sandboxes.

What the suites are:

| Suite | Cases | Who wrote the expected answers |
|---|---|---|
| Engine (Weibull model) | 19 | sealed before the code |
| Triage and route rules | 21 | sealed before the code |
| Guided walkthrough | 45 | sealed before the code |
| Outcome records | 37 | sealed before the code |
| Number checker F3 v2 | 125 | ChatGPT, from the spec alone; 5 disputed cases decided by a blind DeepSeek referee |
| F3 gaps | 74 | ChatGPT; 13 disputed cases decided by a blind DeepSeek referee |
| Reviewer regressions | 11 + 18 + 40 + 17 | written from fresh code reviewers' findings, committed before each fix |
| Blind judge regressions | 6 checks | from three AI judges comparing this project with another entry, committed before the fixes |

"Sealed" means the expected answers were written and hashed (SHA-256, stored in `tests/sealed/`) before the code they test, so the code could not be fitted to them.

## What has not been demonstrated

No installer has used this page on a real batch yet. The seven rules have not been reviewed by a qualified specialist. The 80% figure is one operator's performance number, not a safety threshold. The forecast has not been compared with future PV CYCLE data. A record marked "documented" means someone entered a reference number; the page cannot see the document. The full list of known limits is in `SPEC.md`, section 12.10.

## Files

- `site/`: the page (`index.html`, `app.js`), the rules (`triage.js`), outcomes (`outcome.js`), walkthrough (`walkthrough.js`), number checker (`f3.js`) and data.
- `engine/`, `pipeline/`: the forecast model and the Fluvius download and cleaning step.
- `tests/`: every suite above, the sealed answer keys and the reviewers' reports.
- `SPEC.md`: the full specification and its change log.

## How it was built

The author wrote the plan and made the decisions. The code was written with Claude Code (Anthropic). Expected test answers were written by other AI models (ChatGPT, DeepSeek) from the spec alone, and fresh AI code reviewers attacked each piece before it was accepted.

## License

MIT (to be confirmed by the author before publishing).
