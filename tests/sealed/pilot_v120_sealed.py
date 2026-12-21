"""Sealed cases for SPEC v1.20 (pilot/pilot_rates.py), written by Claude Code from the spec paragraph
BEFORE the script existed (20 Dec 2026). Expected values computed by hand. Same family as the author: weaker
than an outside key. Run: python3 -I tests/sealed/pilot_v120_sealed.py   (prints one line; exit 0 = pass)."""
import csv, importlib.util, io, os, sys, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HEAD = ["crew_id", "arm", "period", "panels_removed", "panels_diverted", "panels_passed_requal", "unsafe_routed", "screening_minutes"]
ROWS = [
    ["A", "solarloop", "pre", 40, 0, 0, 0, 10], ["A", "solarloop", "post", 40, 8, 6, 0, 12],
    ["B", "solarloop", "pre", 20, 2, 1, 0, 8], ["B", "solarloop", "post", 20, 6, 4, 1, 14],
    ["C", "control", "pre", 30, 1, 1, 0, 5], ["C", "control", "post", 30, 2, 1, 0, 6],
    ["D", "control", "pre", 10, 0, 0, 0, 4], ["D", "control", "post", 10, 1, 0, 0, 5],
    ["E", "solarloop", "pre", 50, 5, 5, 0, 9],  # no post row: must be dropped (balanced panel)
]
passed = failed = 0
def check(name, cond):
    global passed, failed
    if cond: passed += 1
    else: failed += 1; print("FAIL:", name)
def near(a, b): return a is not None and b is not None and abs(a - b) < 1e-6
def write(rows, head=HEAD):
    fd, p = tempfile.mkstemp(suffix=".csv"); os.close(fd)
    with open(p, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f); w.writerow(head); w.writerows(rows)
    return p
path = os.path.join(ROOT, "pilot", "pilot_rates.py")
if not os.path.exists(path):
    print("PILOT SEALED: 0/1 (pilot/pilot_rates.py does not exist yet)"); sys.exit(1)
spec = importlib.util.spec_from_file_location("pilot_rates", path); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
r = m.evaluate(write(ROWS))
check("dropped crews", r["dropped_crews"] == ["E"])
e1 = r["E1_diversion"]
check("E1 T pre", near(e1["solarloop"]["pre"], 2 / 60)); check("E1 T post", near(e1["solarloop"]["post"], 14 / 60))
check("E1 C pre", near(e1["control"]["pre"], 1 / 40)); check("E1 C post", near(e1["control"]["post"], 3 / 40))
check("E1 DiD", near(e1["did"], 0.15))
e2 = r["E2_requal_pass"]
check("E2 T post", near(e2["solarloop"]["post"], 10 / 14)); check("E2 C pre", near(e2["control"]["pre"], 1.0))
check("E2 DiD", near(e2["did"], (10 / 14 - 0.5) - (1 / 3 - 1.0)))
e3 = r["E3_false_positive"]
check("E3 T post", near(e3["solarloop"]["post"], 0.5)); check("E3 T pre", near(e3["solarloop"]["pre"], 0.0))
check("E3 DiD", near(e3["did"], 0.5))
e4 = r["E4_median_minutes"]
check("E4 T post", near(e4["solarloop"]["post"], 13.0)); check("E4 C post", near(e4["control"]["post"], 5.5))
check("E4 DiD", near(e4["did"], 3.0))
# zero denominator -> None, never 0 (control arm diverts nothing in both periods)
z = [row[:] for row in ROWS[:4]] + [["C", "control", "pre", 30, 0, 0, 0, 5], ["C", "control", "post", 30, 0, 0, 0, 6]]
rz = m.evaluate(write(z))
check("E2 C zero denominator is None", rz["E2_requal_pass"]["control"]["pre"] is None)
check("E2 DiD None when a part is None", rz["E2_requal_pass"]["did"] is None)
check("E3 C no reuse batches is None", rz["E3_false_positive"]["control"]["post"] is None)
# fail closed
bad = {
    "diverted > removed": [["A", "solarloop", "pre", 5, 6, 0, 0, 1]],
    "passed > diverted": [["A", "solarloop", "pre", 5, 2, 3, 0, 1]],
    "unknown arm": [["A", "treatment", "pre", 5, 1, 0, 0, 1]],
    "unknown period": [["A", "solarloop", "during", 5, 1, 0, 0, 1]],
    "negative count": [["A", "solarloop", "pre", -1, 0, 0, 0, 1]],
    "non-integer count": [["A", "solarloop", "pre", "4.5", 0, 0, 0, 1]],
    "unsafe not 0/1": [["A", "solarloop", "pre", 5, 1, 0, 2, 1]],
    "negative minutes": [["A", "solarloop", "pre", 5, 1, 0, 0, -3]],
}
for name, rows in bad.items():
    try: m.evaluate(write(rows)); check("rejects " + name, False)
    except ValueError: check("rejects " + name, True)
try: m.evaluate(write(ROWS, HEAD[:-1])); check("rejects missing column", False)
except ValueError: check("rejects missing column", True)
try: m.evaluate(write([r_ + ["x"] for r_ in ROWS], HEAD + ["extra"])); check("rejects extra column", False)
except ValueError: check("rejects extra column", True)
print(f"PILOT SEALED (v1.20): {passed}/{passed + failed}" + (" PASS" if failed == 0 else " FAIL"))
sys.exit(0 if failed == 0 else 1)
