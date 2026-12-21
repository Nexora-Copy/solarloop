# Pilot evaluation (designed, not yet run)

**No pilot has been run.** `fixture_INVENTED.csv` is invented demo data that shows the input format; its numbers mean nothing.

The Theme Track asks how we would measure whether SolarLoop works. This is how we would estimate it. The plan is a 12-week matched-depot pilot: Flemish installer crews using SolarLoop against control crews, measured before and after. `pilot_rates.py` (Python standard library only) turns one CSV row per screened batch into four endpoints, each per arm and period plus a difference-in-differences estimate, `(SolarLoop after − before) − (control after − before)`:

| Endpoint | What it measures |
|---|---|
| E1 diversion | panels sent to qualified requalification ÷ panels removed |
| E2 requalification pass | panels that passed requalification ÷ panels diverted |
| E3 audited false positives | batches a specialist audit found unsafe or incomplete ÷ batches routed toward reuse (strictly, a false discovery rate) |
| E4 screening time | median minutes per batch |

Rules the script enforces (SPEC v1.20, v1.20b and v1.20c): only crews measured in both periods count, and dropped crews are listed. A rate with a zero denominator is `null` (not computable), never 0. Any bad row stops the run, including duplicate rows (all eight values equal, with 5 and 05 counted as the same; two real batches with exactly the same values would also be rejected until v2 adds a batch id), batches with zero panels, crew ids that differ only in case, impossible counts and an unsafe flag on a batch that was not routed toward reuse.

What the numbers can and cannot say: the difference-in-differences is an estimate that assumes both arms would have moved in parallel without SolarLoop. Rates are pooled (sum ÷ sum), so crews that handle more panels weigh more. E4 compares medians, not the median change. E3 assumes every batch routed toward reuse was audited: an unaudited batch would count as safe, so E3 can only be read when the audit covers all of them. There are no p-values or intervals: with a few crews they would mislead. The "12-week, matched-depot" design is the plan; the script does not check it.

```sh
python3 -I pilot/pilot_rates.py pilot/fixture_INVENTED.csv
python3 -I tests/sealed/pilot_v120_sealed.py
python3 -I tests/sealed/fresh_reviewer/rv5_pilot.py
python3 -I tests/sealed/fresh_reviewer/rv6_pilot.py
```
