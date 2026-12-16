import json, sys, math, logging, warnings, io
D = sys.argv[1]
sys.path.insert(0, D + "/engine"); sys.path.insert(0, D + "/pipeline")
import engine, fetch_fluvius as ff
# A. results.json freshness vs engine on data/pv_cohorts.json
src = json.load(open(D + "/data/pv_cohorts.json")); res = json.load(open(D + "/site/data/results.json"))
S = int(src["snapshot_date"][:4]); tot = {y: v["kva"] for y, v in src["totals_by_year"].items()}
print("series keys:", sorted(res["series"]))
mx = 0
for k, s in res["series"].items():
    scen, r, surv = k.split("|"); r = float(r[2:]); surv = surv.endswith("on")
    for t, v in s.items(): mx = max(mx, abs(engine.tonnes_in_year(tot, r, scen, surv, S, int(t)) - v))
print("max |results.json - engine|:", mx)
# B. survivor floor: does the engine log/warn?
buf = io.StringIO(); logging.basicConfig(stream=buf, level=logging.DEBUG)
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    v = engine.tonnes_in_year({"1950": 1000}, 1.0, "early", True, 2026, 2026)
print("floor hit: divisor raw =", 1 - engine.weibull_F(2026.5 - 1950, 2.4928), "| warnings:", len(w), "| log:", repr(buf.getvalue()))
# C. year validation holes
for k in ["２０２０", "٢٠٢٠"]:
    print("engine accepts key", repr(k), "->", engine.validate({k: 1}, 1.0, "regular", False, 2026))
print("engine accepts year 99999 / -5:", engine.validate({99999: 1, -5: 1}, 1.0, "regular", False, 2026))
for y in (10**200,):
    try: engine.tonnes_in_year({-y: 1}, 1.0, "regular", False, 2026, 2026)
    except Exception as e: print("cohort year -10**200 ->", type(e).__name__, e)
# D. pipeline parsing holes
rows = [{"type": "Photovoltaic - Photovoltaic", "jaartal_in_dienstname": "2010", "postcode": "2000", "geinstalleerd_productievermogen_kva": "4_5"},
        {"type": "Photovoltaic - Photovoltaic", "jaartal_in_dienstname": "٢٠١٠", "postcode": "٢٠٠٠", "geinstalleerd_productievermogen_kva": "3"}]
coh, log = ff.clean(rows, 2026)
print("pipeline:", {y: dict(v) for y, v in coh.items()}, "kept", log["rows_kept"], "bad_year", log["bad_year"], "bad_postcode", log["bad_postcode"])
cl = json.load(open(D + "/data/cleaning_log.json"))
print("cleaning log:", {k: cl[k] for k in ("rows_read","rows_kept","not_pv","bad_year","bad_kva","bad_postcode")},
      "sum ok:", cl["rows_read"] == cl["rows_kept"] + cl["not_pv"] + cl["bad_year"] + cl["bad_kva"])
