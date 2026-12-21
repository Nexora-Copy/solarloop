# SolarLoop — Which Solar Panels Shouldn't Become Waste

> **Live App (offline-ready single HTML file):** [https://nexora-copy.github.io/solarloop/dist/solarloop.html](https://nexora-copy.github.io/solarloop/dist/solarloop.html)  
> **Demo Video (2:56, YouTube):** [https://youtu.be/7cP9TtIc6DA](https://youtu.be/7cP9TtIc6DA)  
> **Built for Arbiter Hacks V1** (Theme: *Rethinking Waste*) by a high-school student in Belgium.

> **Note for the judges (21 Dec 2026, after the deadline):** a Belgian expert who gave us private feedback asked us not to quote them. Earlier versions of this repository contained a summary of that feedback, so on 21 Dec we removed it and replaced the repository's history with a single commit, because old commits would still have shown it. Nothing else changed: the code, tests, data and app are the same as before, and `sh check.sh` still passes 466/466. Our full development history is kept privately and can be shown to the organisers on request. Details: [`docs/specialist_review.md`](docs/specialist_review.md).

SolarLoop is a zero-server, offline-capable decision-support tool for solar installers in Flanders (Belgium). It combines **1,137,152** real Flemish PV installation records (`Fluvius` open data) with **seven explicit, conservative screening rules**, **verified PV CYCLE Belgium routing**, and a **build-time + runtime number checker (F3 v2)** so installers can screen removed panels *before* they are handed over as waste.

> **Real-world input from Belgium (Dec 2026):**
> 1. **Pre-handover screening is essential (18 Dec 2026):** PV CYCLE Belgium — Belgium's collective management body for discarded solar panels — confirmed by email that **all panels handed over to them are treated as waste and go to recycling; they do not test whether incoming panels still work**. So any reuse screening has to happen before handover.
> 2. **40-panel routing conflict caught & resolved (17 Dec 2026):** SolarLoop's typed fact registry flagged that PV CYCLE's website gave two conflicting rules at exactly 40 panels (`"vanaf 40"` on the FAQ vs `"meer dan 40"` on the pickup page). Within 12 hours, PV CYCLE Belgium confirmed both mean the same (**40 or more = pickup, which their website describes as free; under 40 = collection point**) and said they would review the two wordings on their website (as of 20 Dec the pickup page still says "meer dan 40"). Shipped in **SPEC v1.19** via our test-first process.
> 3. **Private expert feedback on our screening checklist (20 Dec 2026):** a Belgian expert kindly answered our five technical questions by email. At the expert's request, the answers are not published or quoted. The feedback shaped our v2 plan below. Note: [`docs/specialist_review.md`](docs/specialist_review.md). *Private feedback, not an endorsement, audit or certification.*

![SolarLoop live interface showing the PV CYCLE operator confirmation and Predict scenario chart](docs/solarloop_hero_predict.png)

| Guided Walkthrough (`S1`–`S5` with step-by-step "Why") | Seven Conservative Screening Rules (`R1`–`R7`) & U1 Guard |
|---|---|
| ![SolarLoop guided walkthrough](docs/solarloop_walkthrough.png) | ![SolarLoop rules card and evidence form](docs/solarloop_assess_rules.png) |

---

## Most Valuable Things We Built & Proved (Top 4)

1. **Real-world proof from Belgium's collective management body for discarded solar panels (PV CYCLE Belgium), plus private expert feedback:** Not a survey or a plan. Two direct email confirmations (17 & 18 Dec 2026, redacted verbatim record in [`docs/pvcycle_confirmations.md`](docs/pvcycle_confirmations.md)). First, SolarLoop's typed fact registry caught a contradiction on PV CYCLE's own website at 40 panels (`"vanaf 40"` vs `"meer dan 40"`); PV CYCLE replied in under 12 hours confirming **40 or more = pickup** and saying they would review the two wordings. Second, they confirmed in writing that **all panels handed over to them are treated as waste, and they do not test whether incoming panels still work** — proving why SolarLoop's pre-handover screening matters. Third, a Belgian expert gave us private feedback on the checklist (20 Dec 2026); at the expert's request it is not published ([`docs/specialist_review.md`](docs/specialist_review.md)).
2. **Rules-card consistency (`16/20 → 20/20`, 4 optimistic calls → 0):** two AI families acted as installers on 10 batches whose expected answers come from our sealed walkthrough key. Without the rules card, **4 of 20 decisions** sent incomplete or implausible batches toward *"potential reuse"*; with it, **20/20** followed the rules and cross-model agreement rose from `8/10` to `10/10`. This measures whether the card is clear enough to apply, not whether the rules themselves are safe. *(AI stand-ins, not human installers.)*
3. **Runtime number-verification gate (`F3 v2`):** Every number the page renders is typed (`observed`, `calculated`, `assumed`, `illustrative`) and bound to `site/data/facts.json` or the Weibull engine, within the limits listed in `SPEC.md` §12.10. Our headless Chrome verifier checks **216 numbers at load** across **52/52 clicked states** and deliberately plants **31 wrong numbers** — failing unless **31/31** are caught with exact error codes (`0` false alarms; known scope limits documented in `SPEC.md` §12.10).
4. **Adversarial, sealed-before-code engineering (`421/421` at submission, `466/466` now, one command):** **321** sealed checks were fixed from `SPEC.md` before the code existed: answers written blind by another AI family (ChatGPT), disputed cases decided by a blind DeepSeek referee, and a few hash/integrity checks (the walkthrough, outcome and F3 keys are SHA-256 pinned). Plus **100** regression tests from fresh code reviewers, 3 blind AI judges, and PV CYCLE's confirmation. Since 20 Dec, **45** more checks cover the pilot script (28 sealed + 17 fresh-reviewer regressions). Run `sh check.sh` → **exit `0`**, shipping as one offline `200 KB` HTML file (`dist/solarloop.html`) backed by **1,137,152** cleaned Fluvius records.

---

## 30-Second Judge Quickstart

1. Open the **[Live App](https://nexora-copy.github.io/solarloop/dist/solarloop.html)** (or open `dist/solarloop.html` locally — no server, no account, works offline).
2. **Predict:** Toggle *Regular* vs *Early loss* and DC/AC `1.21` vs `1.00`. Hover any number to inspect its type (`observed`, `calculated`, `assumed`, `illustrative`), source, and limitation.
3. **Walkthrough:** Pick **S4 (40 panels)** and step through `Removal → Evidence → Rules (R5) → Route` to see the updated PV CYCLE on-site pickup route (free, per PV CYCLE's website).
4. **Assess:** Click *"Try it yourself"*, change measured power to `105.01`, and submit — watch **R3** catch the implausible reading live (`Insufficient evidence`).
5. **Measure:** Record an outcome with a document reference and click *Export your batches* — **SAMPLE** records never mix with real counts.

---

## Measured Results

| What we measured | Result | Reproduce |
|---|---|---|
| **Real Flemish PV dataset cleaned with a log** | **1,139,531** Fluvius rows read → **1,137,152** solar installations kept; **2,379** dropped with logged reasons (2,215 not solar, 112 bad year, 52 bad kVA); 46 rows with a bad postcode kept as "unknown". | `data/cleaning_log.json`, `pipeline/fetch_fluvius.py` |
| **Scenario model next to observed collection** | 2024 model: **1,218 t** (regular lifetimes, DC/AC 1.21) vs **1,305 t** collected by PV CYCLE in Flanders in 2024. Early-loss stress scenario: **5,994 t**. Plausibility check only — modelled end-of-life mass and collected mass are not the same quantity. | `python3 -I tests/test_results_fresh.py` |
| **Real-world operator confirmations (PV CYCLE Belgium)** | Two direct email confirmations (17 & 18 Dec 2026): (1) clarified the 40-panel rule (`40 or more = pickup`) and said they would review their website wording; (2) confirmed handed-over panels are treated as waste and not tested for whether they still work. Shipped in **v1.19** with 8/8 red→green regressions. | `SPEC.md` (v1.19), `node tests/sealed/pvcycle_40_v119.test.mjs` |
| **Private expert feedback on the checklist** | A Belgian expert answered 5 technical questions by email (20 Dec 2026). At the expert's request, the answers are not published or quoted. The feedback shaped the v2 plan. Not an endorsement. | [`docs/specialist_review.md`](docs/specialist_review.md) |
| **Is the rules card clear enough to apply?** | Two AI families acted as installers on the same 10 batches as F2 below (expected answers from our sealed walkthrough key) twice: without the rules card, **16/20** matched and **4** sent incomplete or implausible batches toward *"potential reuse"*. With the card: **20/20** matched outcome & rule (agreement `8/10 → 10/10`). Measures card clarity, not rule safety. *(AI stand-ins, not human installers.)* | `tests/ux_runs/` |
| **Independent rule reproduction (F2)** | A separate AI family (DeepSeek), given only the printed rules card and 10 sealed cases, matched **10/10** outcomes and rules (pre-registered pass bar: 9/10) and caught two unclear card sentences. The 10 cases cover rules R1, R2, R3, R6 and R7, all with a written report; R4 and R5 have not yet been tested this way. | `node tests/f2_score.mjs tests/f2_runs/deepseek_run1.json` |
| **Runtime number checker (F3 v2)** | **31/31** planted wrong numbers caught with exact error codes; **0** false alarms across **216** numbers at load and **52/52** clicked page states. | `sh tests/f3_page.sh` |
| **Sealed & regression test suite** | **321** sealed checks (fixed from the spec before code) + **100** regression tests = **421/421 passing** at submission (19 Dec). Since 20 Dec, `check.sh` also runs the pilot script's **28** sealed cases and **17** fresh-reviewer regressions: **466/466**. Latest full run with the page check: `tests/runs/check_2026-12-20_v120.txt`. | `sh check.sh` (exit `0`) |
| **Pilot evaluation script (designed, not run)** | `pilot/pilot_rates.py` computes the four Theme Track endpoints (diversion, requalification pass, audited false positives, median screening time) per arm and period with a difference-in-differences estimate, on a balanced panel, failing closed on bad rows (an estimate that assumes parallel trends; see `pilot/README.md`). Tested only on invented fixture data: **no pilot has been run.** | `python3 -I pilot/pilot_rates.py pilot/fixture_INVENTED.csv` |

---

## Architecture

```mermaid
flowchart LR
  A["Fluvius Open Data<br/>(1,137,152 rows)"] --> B["Predict<br/>IRENA Weibull Engine"]
  B --> C["Walkthrough & Assess<br/>Rules R1–R7 + U1 Guard"]
  C --> D["Route<br/>Requalification / PV CYCLE (&lt;40 vs ≥40)"]
  D --> E["Measure<br/>LocalStorage + JSON Export"]
  F["Typed Fact Registry<br/>(site/data/facts.json)"] --> B
  F --> C
  F --> D
  G["F3 v2 Number Check<br/>(31/31 planted errors, 52/52 states)"] -.->|"Checks rendered numbers (limits: SPEC §12.10)"| B
  G -.->|"Verifies citations & rules"| C
  G -.->|"Verifies counts & outcomes"| E
```

---

## Why This Matters

- **PV CYCLE Belgium** collected **1,305 tonnes** of solar panels in Flanders in 2024 (annual report) and confirmed directly (18 Dec 2026) that **all panels handed over to them are treated as waste and go to recycling without reuse testing**.
- Yet in Sirris's Recma project (4 Sep 2026), **around 10%** of incoming panels kept at least **80%** of their original performance.
- Meanwhile, Flanders' reuse decree (**M.B. 23 June 2017, Annex 2**) defines reuse functionality tests for computers, phones, and fridges — **none for solar panels**.
- SolarLoop sits at the exact point before handover: giving installers a transparent, offline, evidence-first check (`Potential reuse assessment`, `Insufficient evidence`, or `Not suitable`) and the verified PV CYCLE route (`<40` collection point, `≥40` free on-site pickup).

*Decision support only: SolarLoop never certifies a panel and gives no legal status.*

---

## Run Locally & Verify

### Open the app
- **Offline single file:** open `dist/solarloop.html` directly in any browser.
- **From source:**
  ```sh
  python3 -m http.server 8765 --directory site
  # then open http://127.0.0.1:8765
  ```
Your batches stay in your browser (`localStorage`) and can be exported as JSON. Nothing is sent to any server.

### Run all 466 tests + headless Chrome check
```sh
sh check.sh
```
- **Exit `0`:** every suite passed, including the headless Chrome F3 v2 page check (**216** numbers at load, **52/52** clicked states, **31/31** planted errors caught).
- **Exit `3`:** all Node and Python suites passed, but Chrome could not start (common inside restricted sandboxes — run `sh tests/f3_page.sh` in a normal terminal).

| Suite | Cases | How expected answers were fixed |
|---|---:|---|
| Engine (Weibull model) | 19 | Sealed before code (`tests/sealed/`) |
| Triage & route rules | 21 | Sealed before code (40-panel cases logged as superseded by PV CYCLE's 17 Dec confirmation; original key untouched) |
| Guided walkthrough | 45 | Sealed before code (SHA-256 verified) |
| Outcome records | 37 | Sealed before code (SHA-256 verified) |
| Number checker F3 v2 | 125 | ChatGPT from spec alone; 5 disputed cases decided by blind DeepSeek referee |
| F3 v2 gaps | 74 | ChatGPT from spec alone; 13 disputed cases decided by blind DeepSeek referee |
| Fresh reviewer regressions | 86 | Written from 3 fresh code reviewers' findings (same AI family as the builder, no shared context) before each fix (`11 + 18 + 40 + 17`) |
| Blind judge regressions | 6 | From 3 AI judges comparing against another entry, committed before fixes |
| PV CYCLE v1.19 regressions | 8 | Written & failed before the 40-panel + pre-handover update (`tests/sealed/pvcycle_40_v119.test.mjs`) |
| Pilot script v1.20 | 28 + 17 | 28 written by hand from the spec and committed before the script existed (`tests/sealed/pilot_v120_sealed.py`; same AI family as the author, so weaker than an outside key) + 17 from two fresh reviewers, committed before the fixes (`tests/sealed/fresh_reviewer/rv5_pilot.py`, `rv6_pilot.py`) |

---

## What Has Not Been Demonstrated (Honest Limits)

- **No human installer field trial yet:** the rules-card test used AI stand-ins, not installers on a roof.
- **Private expert feedback, not an audit:** a Belgian expert gave us private feedback on the checklist (20 Dec 2026; not published, at the expert's request). Screening alone does not guarantee safe recommissioning, and no requalification lab has audited the seven rules.
- **Two known limits (found thanks to the expert feedback):** R1 asks the installer to see "burn marks or hot spots", but a hot spot can exist with no visible burn mark and is found with an infrared camera while the panel operates, so a visual check can **miss** it (a detection gap; the requalification step the route requires is where thermography belongs). R4 rejects any EL crack, but microcracks do not automatically disqualify a panel, so R4 is **stricter** than needed and may reject reusable panels. Both are v2 items below.
- **80% is not a safety threshold:** it is one operator's performance figure (Sirris/Recma), confirmed as a performance criterion by the article's author; safety is screened separately by visual checks, insulation test, and EL imaging.
- **No field pilot yet:** `pilot/pilot_rates.py` is ready, but no installer data exists.
- **Forecast ≠ collected waste:** the IRENA Weibull curves are scenario models, not predictions of future PV CYCLE tonnage.
- **"Documented" ≠ externally verified:** a recorded document reference stays in the browser; the tool cannot inspect external PDFs.
- The number checker's known limits are listed in [`SPEC.md`](SPEC.md) (section 12.10).

---

## What's Next (v2, shaped by private expert feedback)

A Belgian expert took the time to answer our technical questions in detail. Most of this list comes from that feedback, and we are grateful for it. At the expert's request, the answers themselves stay private.

1. Split hot spots from burn marks: a separate infrared (thermography) check.
2. Grade EL microcracks by type, size and location instead of rejecting every crack.
3. Add the full I-V curve shape, a bypass diode check, and an explicit junction box, connector, cabling and frame check.
4. Ask for Pmax at STC (or STC-corrected) with tolerance and measurement uncertainty.
5. Run the 12-week matched-depot pilot with Flemish installers and score it with `pilot/pilot_rates.py`.

Each change goes through the same order of work: spec, sealed cases first, code, `sh check.sh`.

---

## Repository Structure

- `dist/solarloop.html` — self-contained, offline single-file build (`python3 -I build_single.py`).
- `site/` — modular front-end (`index.html`, `style.css`, `app.js`, `triage.js`, `outcome.js`, `walkthrough.js`, `f3.js`) and typed registries (`site/data/facts.json`, `results.json`, `samples.json`).
- `engine/`, `pipeline/` — IRENA Weibull model and Fluvius open-data cleaning pipeline.
- `tests/` — all 466 sealed & regression tests, F2/UX runs, F3 page check, and reviewer reports.
- `pilot/` — pilot evaluation script, invented fixture, and how the pilot would be measured.
- `docs/` — redacted PV CYCLE confirmations, a note on the private expert feedback, screenshots.
- `SPEC.md` — full specification (v1.0 → v1.20) and complete changelog.

---

## How It Was Built

The author designed the project, made all product and verification decisions, and contacted PV CYCLE Belgium and a Belgian expert directly. Code and verification tooling were built with AI coding assistants (Claude Code and Antigravity). Expected test keys were written blind from `SPEC.md` by separate AI model families (ChatGPT, DeepSeek) before code existed, and fresh code reviewers (same AI family as the builder, no shared context) attacked the triage, walkthrough, outcome, number-checker and pilot code before each merge.

## License

MIT License
