# SolarLoop — Which Solar Panels Shouldn't Become Waste

> **Live App (offline-ready single HTML file):** [https://nexora-copy.github.io/solarloop/dist/solarloop.html](https://nexora-copy.github.io/solarloop/dist/solarloop.html)  
> **Built for Arbiter Hacks V1** (Theme: *Rethinking Waste*) by a high-school student in Belgium.

SolarLoop is a zero-server, offline-capable decision-support tool for solar installers in Flanders (Belgium). It combines **1,137,152** real Flemish PV installation records (`Fluvius` open data) with **seven explicit, safety-first triage rules**, **verified PV CYCLE Belgium routing**, and a **build-time + runtime number checker (F3 v2)** so installers can screen removed panels *before* they are handed over as waste.

> **Real-world operator confirmations (PV CYCLE Belgium, Dec 2026):**
> 1. **Pre-handover screening is essential (18 Dec 2026):** PV CYCLE Belgium — Belgium's collective management body for discarded solar panels — confirmed by email that **all panels handed over to them are treated as waste and go straight to recycling without testing whether they still work**. Once a working panel enters collection, reuse is lost.
> 2. **40-panel routing conflict caught & resolved (17 Dec 2026):** SolarLoop's typed fact registry flagged that PV CYCLE's website gave two conflicting rules at exactly 40 panels (`"vanaf 40"` on the FAQ vs `"meer dan 40"` on the pickup page). Within 12 hours, PV CYCLE Belgium confirmed both mean the same (**40 or more = free on-site pickup; under 40 = collection point**) and stated they will align their website wording. Shipped in **SPEC v1.19** via our test-first process.

![SolarLoop live interface showing the PV CYCLE operator confirmation and Predict scenario chart](docs/solarloop_hero_predict.png)

| Guided Walkthrough (`S1`–`S5` with step-by-step "Why") | Seven Safety-First Rules (`R1`–`R7`) & U1 Guard |
|---|---|
| ![SolarLoop guided walkthrough](docs/solarloop_walkthrough.png) | ![SolarLoop rules card and evidence form](docs/solarloop_assess_rules.png) |

---

## Most Valuable Things We Built & Proved (Top 4)

1. **Real-world proof from Belgium's official PV take-back body (PV CYCLE Belgium):** Not a survey or a plan — two direct email confirmations (17 & 18 Dec 2026, redacted verbatim record in [`docs/pvcycle_confirmations.md`](docs/pvcycle_confirmations.md)). First, SolarLoop's typed fact registry caught a contradiction on PV CYCLE's own website at 40 panels (`"vanaf 40"` vs `"meer dan 40"`); PV CYCLE replied in under 12 hours confirming **40+ = free on-site pickup** and stating **they will align their website wording**. Second, they confirmed in writing that **all panels handed over to them are treated as waste and never tested for reuse** — proving why SolarLoop's pre-handover screening matters.
2. **Measured safety impact (`4 unsafe calls → 0 unsafe calls`):** When two separate AI families acted as installers on 10 sealed batches without SolarLoop's rules card, **4 of 20 decisions** sent unsafe or incomplete batches toward *"potential reuse"* (`16/20` match). With the rules card: **20/20** matched outcome and rule, **0** unsafe calls, and cross-model agreement rose from `8/10` to `10/10`. *(AI stand-ins, not human installers.)*
3. **Runtime number-verification gate (`F3 v2`):** Every single number on the page is typed (`observed`, `calculated`, `assumed`, `illustrative`) and bound to `site/data/facts.json` or the Weibull engine. Our headless Chrome verifier checks **216 numbers at load** across **52/52 clicked states** and deliberately plants **31 wrong numbers** — failing unless **31/31** are caught with exact error codes (`0` false alarms; known scope limits documented in `SPEC.md` §12.10).
4. **Adversarial, sealed-before-code engineering (`421/421` passing in one command):** **321** expected test answers were written blind from `SPEC.md` by other AI families and SHA-256 hashed *before* the code existed, plus **100** regression tests from 3 independent code reviewers, 3 blind judges, and PV CYCLE's confirmation. Run `sh check.sh` → **exit `0`**, shipping as one offline `200 KB` HTML file (`dist/solarloop.html`) backed by **1,137,152** cleaned Fluvius records.

---

## 30-Second Judge Quickstart

1. Open the **[Live App](https://nexora-copy.github.io/solarloop/dist/solarloop.html)** (or open `dist/solarloop.html` locally — no server, no account, works offline).
2. **Predict:** Toggle *Regular* vs *Early loss* and DC/AC `1.21` vs `1.00`. Hover any number to inspect its type (`observed`, `calculated`, `assumed`, `illustrative`), source, and limitation.
3. **Walkthrough:** Pick **S4 (40 panels)** and step through `Removal → Evidence → Rules (R5) → Route` to see the updated PV CYCLE free on-site pickup route.
4. **Assess:** Click *"Try it yourself"*, change measured power to `105.01`, and submit — watch **R3** catch the implausible reading live (`Insufficient evidence`).
5. **Measure:** Record an outcome with a document reference and click *Export your batches* — **SAMPLE** records never mix with real counts.

---

## Measured Results

| What we measured | Result | Reproduce |
|---|---|---|
| **Real Flemish PV dataset cleaned with a log** | **1,139,531** Fluvius rows read → **1,137,152** solar installations kept; **2,379** dropped with logged reasons (not solar, bad year, bad kVA, bad postcode). | `data/cleaning_log.json`, `pipeline/fetch_fluvius.py` |
| **Scenario model next to observed collection** | 2024 model: **1,218 t** (regular lifetimes, DC/AC 1.21) vs **1,305 t** collected by PV CYCLE in Flanders in 2024. Early-loss stress scenario: **5,994 t**. Plausibility check only — modelled end-of-life mass and collected mass are not the same quantity. | `python3 -I tests/test_results_fresh.py` |
| **Real-world operator confirmations (PV CYCLE Belgium)** | Two direct email confirmations (17 & 18 Dec 2026): (1) clarified the 40-panel rule (`40+ = free pickup`) and stated they will align their website; (2) confirmed handed-over panels are treated as waste and never tested for reuse. Shipped in **v1.19** with 8/8 red→green regressions. | `SPEC.md` (v1.19), `node tests/sealed/pvcycle_40_v119.test.mjs` |
| **Does the rules card prevent unsafe calls?** | Two AI families acted as installers on 10 sealed batches twice: without the rules card, **16/20** matched and **4** marked unsafe/incomplete batches as *"potential reuse"*. With the card: **20/20** matched outcome & rule, **0** unsafe calls (agreement `8/10 → 10/10`). *(AI stand-ins, not human installers.)* | `tests/ux_runs/` |
| **Independent rule reproduction (F2)** | A separate AI family (DeepSeek), given only the printed rules card and 10 sealed cases, matched **10/10** outcomes and rules (pre-registered pass bar: 9/10) and caught two unclear card sentences. | `node tests/f2_score.mjs tests/f2_runs/deepseek_run1.json` |
| **Runtime number checker (F3 v2)** | **31/31** planted wrong numbers caught with exact error codes; **0** false alarms across **216** numbers at load and **52/52** clicked page states. | `sh tests/f3_page.sh` |
| **Sealed & regression test suite** | **321** sealed tests (expected answers hashed before code) + **100** regression tests = **421/421 passing**. | `sh check.sh` (exit `0`) |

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
  G["F3 v2 Truth Gate<br/>(31/31 planted errors, 52/52 states)"] -.->|"Verifies every rendered number"| B
  G -.->|"Verifies citations & rules"| C
  G -.->|"Verifies counts & outcomes"| E
```

---

## Why This Matters

- **PV CYCLE Belgium** collected **1,305 tonnes** of solar panels in Flanders in 2024 (annual report) and confirmed directly (18 Dec 2026) that **all panels handed over to them are treated as waste and go straight to recycling without reuse testing**.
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

### Run all 421 tests + headless Chrome check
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
| Fresh reviewer regressions | 86 | Written from 3 independent code reviewers' findings before each fix (`11 + 18 + 40 + 17`) |
| Blind judge regressions | 6 | From 3 AI judges comparing against another entry, committed before fixes |
| PV CYCLE v1.19 regressions | 8 | Written & failed before the 40-panel + pre-handover update (`tests/sealed/pvcycle_40_v119.test.mjs`) |

---

## What Has Not Been Demonstrated (Honest Limits)

- **No human installer field trial yet:** the rules-card test used AI stand-ins, not installers on a roof.
- **Specialist review pending:** the seven rules have not yet been audited by a qualified PV requalification specialist.
- **80% is not a safety threshold:** it is one operator's performance figure (Sirris/Recma); safety is screened separately by visual checks, insulation test, and EL imaging.
- **Forecast ≠ collected waste:** the IRENA Weibull curves are scenario models, not predictions of future PV CYCLE tonnage.
- **"Documented" ≠ externally verified:** a recorded document reference stays in the browser; the tool cannot inspect external PDFs.
- Full technical limits are listed in [`SPEC.md`](SPEC.md) (section 12.10).

---

## Repository Structure

- `dist/solarloop.html` — self-contained, offline single-file build (`python3 -I build_single.py`).
- `site/` — modular front-end (`index.html`, `style.css`, `app.js`, `triage.js`, `outcome.js`, `walkthrough.js`, `f3.js`) and typed registries (`site/data/facts.json`, `results.json`, `samples.json`).
- `engine/`, `pipeline/` — IRENA Weibull model and Fluvius open-data cleaning pipeline.
- `tests/` — all 421 sealed & regression tests, F2/UX runs, F3 page check, and reviewer reports.
- `SPEC.md` — full specification (v1.0 → v1.19) and complete changelog.

---

## How It Was Built

The author designed the project, made all product and verification decisions, and contacted PV CYCLE Belgium directly. Code and verification tooling were built with AI coding assistants (Claude Code and Antigravity). Expected test keys were written blind from `SPEC.md` by separate AI model families (ChatGPT, DeepSeek) before code existed, and independent code reviewers attacked every module before merge.

## License

MIT License
