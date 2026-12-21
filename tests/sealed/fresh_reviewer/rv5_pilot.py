"""Regressions from the fresh reviewer of pilot/pilot_rates.py (Opus, no shared context, 20 Dec 2026, 10 findings).
Committed BEFORE the fixes (must fail first). Run: python3 -I tests/sealed/fresh_reviewer/rv5_pilot.py"""
import importlib.util, os, sys, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
spec = importlib.util.spec_from_file_location("pilot_rates", os.path.join(ROOT, "pilot", "pilot_rates.py"))
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
HEAD = "crew_id,arm,period,panels_removed,panels_diverted,panels_passed_requal,unsafe_routed,screening_minutes"
BASE = ["A,solarloop,pre,10,1,1,0,5", "A,solarloop,post,10,2,1,0,5", "C,control,pre,10,1,1,0,5", "C,control,post,10,1,1,0,5"]
def write(text, enc="utf-8"):
    fd, p = tempfile.mkstemp(suffix=".csv"); os.close(fd)
    with open(p, "w", encoding=enc, newline="") as f: f.write(text)
    return p
def csvtext(rows, head=HEAD): return head + "\n" + "\n".join(rows) + "\n"
def sub(i, field, value):
    rows = list(BASE); parts = rows[i].split(","); parts[field] = value; rows[i] = ",".join(parts); return rows
REJECT = {
    "dup_batch (exact duplicate row)": csvtext(BASE + [BASE[1], BASE[1]]),
    "unsafe flag on a batch with nothing diverted": csvtext(BASE + ["C,control,post,10,0,0,1,5"]),
    "arabic-indic digits": csvtext(sub(0, 3, "١٠")),
    "fullwidth digits": csvtext(sub(0, 3, "１０")),
    "field too large": csvtext(sub(0, 0, "A" * 200000)),
    "huge minutes": csvtext(sub(1, 7, "9" * 400)),
    "huge panel count": csvtext(sub(1, 3, "9" * 30)),
    "NUL in crew_id": csvtext(sub(0, 0, "A\x00")),
    "newline in crew_id": csvtext(sub(0, 0, '"A\nX"')),
    "space in crew_id": csvtext(sub(1, 0, "A ")),
    "header only": HEAD + "\n",
    "every crew dropped": csvtext(["A,solarloop,pre,10,1,1,0,5"]),
    "fractional minutes": csvtext(sub(1, 7, "7.5")),
}
passed = failed = 0
for name, text in REJECT.items():
    try:
        m.evaluate(write(text)); ok = False
    except ValueError:
        ok = True
    except Exception as e:  # any other exception type is a crash, not a clean rejection
        ok = False; name += f" (crashed with {type(e).__name__})"
    if ok: passed += 1
    else: failed += 1; print("FAIL: should reject:", name)
try:  # Excel saves CSV with a byte-order mark: must be read, not rejected
    r = m.evaluate(write("﻿" + csvtext(BASE)))
    ok = r["crews_kept"] == {"solarloop": ["A"], "control": ["C"]}
except Exception as e:
    ok = False
if ok: passed += 1
else: failed += 1; print("FAIL: BOM file not read")
print(f"FRESH REVIEWER 5 (pilot) REGRESSIONS: {passed}/{passed + failed}" + (" PASS" if failed == 0 else " FAIL"))
sys.exit(0 if failed == 0 else 1)
