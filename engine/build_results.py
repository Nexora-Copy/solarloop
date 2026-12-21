"""Run the engine on the real Fluvius cohorts and write site/data/results.json (SPEC sections 2-3).

Series: scenario {regular, early} x DC/AC r {1.00, 1.21} x survivor correction {off, on}, years 2020-2040,
Flanders totals + per postcode (regular/early at the band edges). Written by Claude Code, 14 Dec 2026.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
import engine  # noqa: E402

YEARS = list(range(2020, 2041))
R_BAND = (1.00, 1.21)  # lower bound; IEA-PVPS NSR Belgium 2024 estimate for Flanders (SPEC v1.3)


def main():
    src = json.loads((ROOT / "data/pv_cohorts.json").read_text())
    snapshot_year = int(src["snapshot_date"][:4])
    totals = {y: v["kva"] for y, v in src["totals_by_year"].items()}
    series = {}
    for scen in ("regular", "early"):
        for r in R_BAND:
            for surv in (False, True):
                key = f"{scen}|r={r:.2f}|survivor={'on' if surv else 'off'}"
                s = engine.series(totals, r, scen, surv, snapshot_year, YEARS)
                series[key] = {str(t): v for t, v in s.items()}
    # per postcode: annual tonnes for 2030 and 2035, regular + early, r band edges, survivor off
    by_pc = {}
    pcs = sorted({pc for pcs in src["cohorts"].values() for pc in pcs})
    for pc in pcs:
        coh = {y: v[pc]["kva"] for y, v in src["cohorts"].items() if pc in v}
        by_pc[pc] = {f"{scen}|{t}": [engine.tonnes_in_year(coh, r, scen, False, snapshot_year, t) for r in R_BAND]
                     for scen in ("regular", "early") for t in (2030, 2035)}
    # Age-convention sensitivity (14 Dec 2026; IRENA 2016 doesn't state its annual age convention in the pages read):
    # mid-year (our choice) vs counting whole years from the end / the start of the installation year.
    def conv(t, lo, hi, alpha=engine.ALPHA["regular"]):
        return sum(k / 1000.0 * engine.mass_factor(int(y)) * (engine.weibull_F(t - int(y) + hi, alpha) - engine.weibull_F(t - int(y) + lo, alpha))
                   for y, k in totals.items() if int(y) <= t)
    sens = {"setting": "regular|r=1.00|survivor=off", "year": 2024,
            "mid_year": conv(2024, -0.5, 0.5), "whole_years_low": conv(2024, -1, 0), "whole_years_high": conv(2024, 0, 1)}
    assert abs(sens["mid_year"] - series["regular|r=1.00|survivor=off"]["2024"]) < 1e-9
    out = {
        "age_convention_sensitivity": sens,
        "model": "IRENA/IEA-PVPS 2016 Weibull (T=30; regular alpha 5.3759, early alpha 2.4928), mass factors 98/92/76/63/63 t/MW (2005/10/15/20/25)",
        "cleaning": json.loads((ROOT / "data/cleaning_log.json").read_text()),
        "input": {"source": src["source"], "dataset_modified": src["dataset_modified"], "snapshot_date": src["snapshot_date"],
                  "installations": sum(v["n"] for v in src["totals_by_year"].values()),
                  "kva_total": round(sum(totals.values()), 1)},
        "dcac_band": list(R_BAND),
        "years": YEARS,
        "series": series,
        "by_postcode": by_pc,
        "cohort_totals": src["totals_by_year"],
    }
    (ROOT / "site/data").mkdir(parents=True, exist_ok=True)
    (ROOT / "site/data/results.json").write_text(json.dumps(out, separators=(",", ":")))
    for k, s in series.items():
        print(k, {t: round(s[str(t)]) for t in (2023, 2024, 2025, 2030, 2035, 2040)})


if __name__ == "__main__":
    main()
