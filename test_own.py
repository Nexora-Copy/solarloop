"""Claude Code's own tests (the SEALED outside cases are in tests/sealed/). Validation, pipeline cleaning,
the facts registry schema, and a static check that index.html shows no hard-coded number. Exit 1 on failure."""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
sys.path.insert(0, str(ROOT / "pipeline"))
import engine  # noqa: E402
import fetch_fluvius as ff  # noqa: E402

fails = []


def check(name, cond):
    print(("PASS" if cond else "FAIL"), name)
    if not cond:
        fails.append(name)


def raises(fn):
    try:
        fn()
    except (ValueError, ff.UnknownPVType):
        return True
    return False


# engine validation (SPEC v1.1 item 1)
t = engine.tonnes_in_year
check("engine: negative kVA rejected", raises(lambda: t({"2010": -1}, 1.0, "regular", False, 2026, 2030)))
check("engine: r = 0 rejected", raises(lambda: t({"2010": 1}, 0, "regular", False, 2026, 2030)))
check("engine: NaN r rejected", raises(lambda: t({"2010": 1}, float("nan"), "regular", False, 2026, 2030)))
check("engine: unknown scenario rejected", raises(lambda: t({"2010": 1}, 1.0, "Regular", False, 2026, 2030)))
check("engine: boolean survivor flag only", raises(lambda: t({"2010": 1}, 1.0, "regular", 1, 2026, 2030)))
check("engine: year key '20x0' rejected", raises(lambda: t({"20x0": 1}, 1.0, "regular", False, 2026, 2030)))
check("engine: boolean kVA rejected", raises(lambda: t({"2010": True}, 1.0, "regular", False, 2026, 2030)))
check("engine: duplicate year (int + str) rejected", raises(lambda: t({2010: 1, "2010": 1}, 1.0, "regular", False, 2026, 2030)))
check("engine: zero kVA gives 0", t({"2010": 0}, 1.0, "regular", False, 2026, 2030) == 0.0)
# survivor floor: a very old cohort under early loss hits the 0.01 cap, finite result
import warnings
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    v = t({"1950": 1000}, 1.0, "early", True, 2026, 2026)
check("engine: survivor floor warns (SPEC section 2)", len(w) == 1)
check("engine: survivor floor keeps result finite", v == v and v < float("inf"))
# conservation: over a long horizon the sum of dF approaches 1 (no survivor correction)
tot = sum(t({"2000": 1000}, 1.0, "regular", False, 2026, y) for y in range(2000, 2080))
check("engine: mass conserved over 80 years (~110 t for 1 MW of 2000 panels; IRENA 2016 Fig. 4 model data)", abs(tot - 110.0) < 0.01)

# pipeline cleaning (SPEC section 1)
rows = [
    {"type": "Photovoltaic - Photovoltaic", "jaartal_in_dienstname": "2010", "postcode": "2000", "geinstalleerd_productievermogen_kva": "4.5"},
    {"type": "Photovoltaic - Photovoltaic", "jaartal_in_dienstname": "20x0", "postcode": "2000", "geinstalleerd_productievermogen_kva": "4.5"},
    {"type": "Photovoltaic - Photovoltaic", "jaartal_in_dienstname": "2030", "postcode": "2000", "geinstalleerd_productievermogen_kva": "4.5"},
    {"type": "Photovoltaic - Photovoltaic", "jaartal_in_dienstname": "2010", "postcode": "2000", "geinstalleerd_productievermogen_kva": ""},
    {"type": "Photovoltaic - Photovoltaic", "jaartal_in_dienstname": "2010", "postcode": "2000", "geinstalleerd_productievermogen_kva": "0"},
    {"type": "Photovoltaic - Photovoltaic", "jaartal_in_dienstname": "2010", "postcode": "20", "geinstalleerd_productievermogen_kva": "3"},
    {"type": "Windenergie", "jaartal_in_dienstname": "2010", "postcode": "2000", "geinstalleerd_productievermogen_kva": "3000"},
    {"type": "Plug & Play PV", "jaartal_in_dienstname": "2024", "postcode": "9000", "geinstalleerd_productievermogen_kva": "0.8"},
]
coh, log = ff.clean(rows, 2026)
check("pipeline: every row accounted", log["rows_read"] == log["rows_kept"] + log["not_pv"] + log["bad_year"] + log["bad_kva"])
check("pipeline: counts per reason", (log["rows_kept"], log["not_pv"], log["bad_year"], log["bad_kva"], log["bad_postcode"]) == (3, 1, 2, 2, 1))
check("pipeline: bad postcode kept under 'unknown'", coh[2010]["unknown"] == [1, 3.0])
check("pipeline: unknown PV-like type fails closed", raises(lambda: ff.clean([{"type": "PV - bifacial", "jaartal_in_dienstname": "2020", "postcode": "2000", "geinstalleerd_productievermogen_kva": "5"}], 2026)))

# facts registry schema (F3)
facts = json.loads((ROOT / "site/data/facts.json").read_text())["facts"]
need = {"value", "unit", "type", "geography", "period", "source", "transformation", "limitation"}
check("facts: every fact has all 8 fields", all(need <= set(f) and all(f[k] != "" for k in need) for f in facts.values()))
check("facts: types are from the closed list", all(f["type"] in {"observed", "calculated", "assumed", "illustrative"} for f in facts.values()))

# static: index.html visible text has no digits (numbers only come from the registry at runtime)
html = (ROOT / "site/index.html").read_text()
text = re.sub(r"<(script|style)[\s\S]*?</\1>", "", html)
text = re.sub(r"<[^>]+>", " ", text)
check("index.html: no hard-coded numbers in visible text", not re.search(r"\d", text))

print(f"own tests: {'ALL PASS' if not fails else str(len(fails)) + ' FAILED'}")
sys.exit(1 if fails else 0)
