"""SolarLoop pilot evaluation (SPEC v1.20, section 13). Python standard library only.

Reads one CSV row per screened batch from a matched-depot pilot (SolarLoop crews vs control crews, before and after)
and prints four endpoints per arm and period plus a difference-in-differences estimate:
  E1 diversion        = panels diverted to requalification / panels removed
  E2 requal pass      = panels that passed requalification / panels diverted
  E3 false positive   = batches a specialist audit found unsafe or incomplete / batches routed toward reuse
  E4 screening time   = median minutes per batch
DiD = (SolarLoop post - SolarLoop pre) - (control post - control pre).

Rules: balanced panel (a crew counts only with rows in both periods); a rate with a zero denominator is None
("not computable"), never 0; any bad row stops the run (fail closed). Rates are pooled (sum/sum), so larger crews
weigh more; E4's DiD is a difference of medians, not the median change. DiD is an estimate that assumes parallel
trends between arms. Point estimates only: no p-values or intervals, because a pilot with a handful of crews would
make them misleading. E3 is the share of reuse-routed batches the audit found unsafe (a false discovery rate).

No pilot has been run. pilot/fixture_INVENTED.csv is invented demo data.
Usage: python3 -I pilot/pilot_rates.py <batches.csv>
"""
import csv
import json
import re
import statistics
import sys

COLUMNS = ["crew_id", "arm", "period", "panels_removed", "panels_diverted", "panels_passed_requal",
           "unsafe_routed", "screening_minutes"]
ARMS = ("solarloop", "control")
PERIODS = ("pre", "post")
COUNTS = ("panels_removed", "panels_diverted", "panels_passed_requal", "unsafe_routed", "screening_minutes")
# Upper bounds (fresh reviewer 5): a batch of more than a million panels or 100,000 minutes is a typo, not data.
MAX = {"panels_removed": 10**6, "panels_diverted": 10**6, "panels_passed_requal": 10**6, "unsafe_routed": 1,
       "screening_minutes": 100000}
CREW_ID = re.compile(r"[A-Za-z0-9_.-]{1,64}")
DIGITS = re.compile(r"[0-9]{1,7}")


def _int(value, name, line):
    # ASCII digits only, no spaces (fresh reviewer 5: str.isdigit() accepted Arabic-Indic and fullwidth digits)
    if not DIGITS.fullmatch(str(value)) or int(value) > MAX[name]:
        raise ValueError(f"line {line}: {name} must be a whole number from 0 to {MAX[name]}, got {str(value)[:20]!r}")
    return int(value)


def load(path):
    try:
        return _load(path)
    except csv.Error as e:  # e.g. a field over the csv module's size limit (fresh reviewer 5)
        raise ValueError(f"unreadable CSV: {e}") from None


def _load(path):
    # utf-8-sig: Excel saves CSV files with a byte-order mark (fresh reviewer 5)
    with open(path, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        if reader.fieldnames != COLUMNS:
            raise ValueError(f"columns must be exactly {COLUMNS}, got {reader.fieldnames}")
        rows, seen = [], set()
        for line, raw in enumerate(reader, start=2):
            if None in raw or any(v is None for v in raw.values()):
                raise ValueError(f"line {line}: wrong number of fields")
            crew = raw["crew_id"]
            if not CREW_ID.fullmatch(crew):
                raise ValueError(f"line {line}: crew_id must be 1-64 characters A-Z, a-z, 0-9, _ . - (no spaces)")
            if raw["arm"] not in ARMS:
                raise ValueError(f"line {line}: arm must be one of {ARMS}, got {raw['arm']!r}")
            if raw["period"] not in PERIODS:
                raise ValueError(f"line {line}: period must be one of {PERIODS}, got {raw['period']!r}")
            r = {"crew_id": crew, "arm": raw["arm"], "period": raw["period"]}
            for name in COUNTS:
                r[name] = _int(raw[name], name, line)
            if r["panels_removed"] == 0:
                raise ValueError(f"line {line}: a batch must have at least one panel removed")
            # duplicate check on parsed values, so 5 and 05 are the same (final audit); without a batch id an exact
            # copy is far more likely a paste error than a real batch
            key = tuple(r[c] for c in COLUMNS)
            if key in seen:
                raise ValueError(f"line {line}: duplicate of an earlier row")
            seen.add(key)
            if r["panels_diverted"] > r["panels_removed"]:
                raise ValueError(f"line {line}: panels_diverted > panels_removed")
            if r["panels_passed_requal"] > r["panels_diverted"]:
                raise ValueError(f"line {line}: panels_passed_requal > panels_diverted")
            if r["unsafe_routed"] == 1 and r["panels_diverted"] == 0:
                raise ValueError(f"line {line}: unsafe_routed = 1 but nothing was routed toward reuse")
            rows.append(r)
    spelling = {}
    for r in rows:  # crew ids that differ only in case are almost certainly the same crew typed twice (final audit)
        if spelling.setdefault(r["crew_id"].lower(), r["crew_id"]) != r["crew_id"]:
            raise ValueError(f"crew ids {spelling[r['crew_id'].lower()]!r} and {r['crew_id']!r} differ only in case")
    arms = {}
    for r in rows:
        if arms.setdefault(r["crew_id"], r["arm"]) != r["arm"]:
            raise ValueError(f"crew {r['crew_id']} appears in both arms")
    return rows


def _rate(num, den):
    return num / den if den else None


def _did(cell):
    parts = (cell["solarloop"]["post"], cell["solarloop"]["pre"], cell["control"]["post"], cell["control"]["pre"])
    if any(p is None for p in parts):
        return None
    return (parts[0] - parts[1]) - (parts[2] - parts[3])


def evaluate(path):
    rows = load(path)
    periods_by_crew = {}
    for r in rows:
        periods_by_crew.setdefault(r["crew_id"], set()).add(r["period"])
    kept = {c for c, p in periods_by_crew.items() if p == set(PERIODS)}
    dropped = sorted(set(periods_by_crew) - kept)
    rows = [r for r in rows if r["crew_id"] in kept]
    for arm in ARMS:
        if not any(r["arm"] == arm for r in rows):
            raise ValueError(f"no {arm} crew has rows in both periods: nothing to compare")

    def group(arm, period):
        return [r for r in rows if r["arm"] == arm and r["period"] == period]

    def endpoint(fn):
        cell = {arm: {period: fn(group(arm, period)) for period in PERIODS} for arm in ARMS}
        cell["did"] = _did(cell)
        return cell

    return {
        "dropped_crews": dropped,
        "crews_kept": {arm: sorted({r["crew_id"] for r in rows if r["arm"] == arm}) for arm in ARMS},
        "E1_diversion": endpoint(lambda g: _rate(sum(r["panels_diverted"] for r in g), sum(r["panels_removed"] for r in g))),
        "E2_requal_pass": endpoint(lambda g: _rate(sum(r["panels_passed_requal"] for r in g), sum(r["panels_diverted"] for r in g))),
        "E3_false_positive": endpoint(lambda g: _rate(sum(r["unsafe_routed"] for r in g if r["panels_diverted"] > 0),
                                                      sum(1 for r in g if r["panels_diverted"] > 0))),
        "E4_median_minutes": endpoint(lambda g: float(statistics.median([r["screening_minutes"] for r in g])) if g else None),
        "note": "Point estimates only (no p-values or intervals). null = not computable (zero denominator or no rows).",
    }


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: python3 -I pilot/pilot_rates.py <batches.csv>")
    try:
        print(json.dumps(evaluate(sys.argv[1]), indent=2))
    except (ValueError, OSError) as e:
        sys.exit(f"PILOT: input rejected: {e}")
