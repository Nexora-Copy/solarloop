"""Run ChatGPT's sealed engine cases (tests/sealed/chatgpt_sealed_v1.json) against engine.py.

Relative tolerance check: |got - expected| <= tolerance OR relative error <= 1e-9
(the sealed tolerances are absolute; tiny values are also compared relatively).
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
import engine  # noqa: E402


def main():
    # v2 (sealed aacc9ab) supersedes v1 for the mass table; v1 cases that don't touch the changed mass values still run.
    v2 = json.loads((ROOT / "tests/sealed/chatgpt_sealed_engine_v2.json").read_text())["engine_cases"]
    superseded = {"ENG-03-same-year-age-half", "ENG-05-mass-interpolation-2012", "ENG-06-pre-2005-cohort", "ENG-07-post-2025-cohort"}
    v1 = [c for c in json.loads((ROOT / "tests/sealed/chatgpt_sealed_v1.json").read_text())["engine_cases"] if c["id"] not in superseded]
    cases = v2 + v1
    fails = 0
    for c in cases:
        got = engine.tonnes_in_year(c["cohorts_kva_by_year"], c["dcac_r"], c["scenario"],
                                    c["survivor_correction"], c["snapshot_year"], c["year_t"])
        exp = c["expected_tonnes"]
        ok = abs(got - exp) <= c["tolerance"] or (exp != 0 and abs(got - exp) / abs(exp) <= 1e-9)
        if not ok:
            fails += 1
        print(("PASS" if ok else "FAIL"), c["id"], f"got={got!r} expected={exp!r}")
    print(f"engine sealed: {len(cases) - fails}/{len(cases)}")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
