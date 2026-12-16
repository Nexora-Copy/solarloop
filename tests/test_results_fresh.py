"""Reviewer 3, finding N3 (16 Dec 2026), written BEFORE the fix: results.json must equal what the engine computes now
from data/pv_cohorts.json, and the engine's parameters must equal the facts the page shows. Claude Code."""
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
import engine  # noqa: E402
fails = []
facts = json.loads((ROOT / "site/data/facts.json").read_text())["facts"]
if engine.T != facts["weibull_T"]["value"]: fails.append(f"engine T {engine.T} != fact {facts['weibull_T']['value']}")
for scen, fid in (("regular", "weibull_alpha_regular"), ("early", "weibull_alpha_early")):
    if engine.ALPHA[scen] != facts[fid]["value"]: fails.append(f"engine alpha {scen} {engine.ALPHA[scen]} != fact {facts[fid]['value']}")
res = json.loads((ROOT / "site/data/results.json").read_text())
src = json.loads((ROOT / "data/pv_cohorts.json").read_text())
snap = int(src["snapshot_date"][:4]); totals = {y: v["kva"] for y, v in src["totals_by_year"].items()}
years = res["years"]; n = 0
for key, ser in res["series"].items():
    scen, r, surv = key.split("|"); r = float(r[2:]); surv = surv.endswith("on")
    fresh = engine.series(totals, r, scen, surv, snap, years)
    for t in years:
        n += 1
        if abs(fresh[t] - ser[str(t)]) > 1e-9 * max(1, abs(fresh[t])): fails.append(f"{key} {t}: results.json {ser[str(t)]} != engine {fresh[t]}")
for f in fails[:10]: print("FAIL", f)
print(f"results fresh + engine = facts: {'ALL PASS' if not fails else 'FAILED'} ({n} series values, 3 parameters)")
sys.exit(1 if fails else 0)
