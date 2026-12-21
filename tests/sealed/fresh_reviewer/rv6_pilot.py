"""Regressions from the final audit (fresh reviewer 6, Opus, 20 Dec 2026) on pilot/pilot_rates.py, committed BEFORE the fix.
Run: python3 -I tests/sealed/fresh_reviewer/rv6_pilot.py"""
import importlib.util, os, sys, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
spec = importlib.util.spec_from_file_location("pilot_rates", os.path.join(ROOT, "pilot", "pilot_rates.py"))
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
HEAD = "crew_id,arm,period,panels_removed,panels_diverted,panels_passed_requal,unsafe_routed,screening_minutes"
BASE = ["A,solarloop,pre,10,1,1,0,5", "A,solarloop,post,10,2,1,0,5", "C,control,pre,10,1,1,0,5", "C,control,post,10,1,1,0,5"]
def run(rows):
    fd, p = tempfile.mkstemp(suffix=".csv"); os.close(fd)
    open(p, "w", encoding="utf-8").write(HEAD + "\n" + "\n".join(rows) + "\n")
    return m.evaluate(p)
cases = {
    "duplicate written with a leading zero (5 vs 05)": BASE + ["A,solarloop,post,10,2,1,0,05"],
    "batch with zero panels removed": BASE + ["A,solarloop,post,0,0,0,0,5"],
    "same crew id in both arms, different case (A vs a)": BASE + ["a,control,pre,10,1,1,0,5", "a,control,post,10,1,1,0,5"],
}
passed = failed = 0
for name, rows in cases.items():
    try: run(rows); ok = False
    except ValueError: ok = True
    except Exception as e: ok = False; name += f" (crashed: {type(e).__name__})"
    if ok: passed += 1
    else: failed += 1; print("FAIL: should reject:", name)
print(f"FRESH REVIEWER 6 (pilot) REGRESSIONS: {passed}/{passed + failed}" + (" PASS" if failed == 0 else " FAIL"))
sys.exit(0 if failed == 0 else 1)
