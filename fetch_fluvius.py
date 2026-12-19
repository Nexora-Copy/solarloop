"""Fetch Fluvius decentral-production installations and aggregate PV per (year, postcode).

SPEC section 1. One row in the source = one installation. Output: data/pv_cohorts.json
(per year and postcode: n installations, kVA sum) + data/cleaning_log.json.
Written by Claude Code, 14 Dec 2026.
"""
import csv
import io
import json
import re
import sys
import urllib.request
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

DATASET = "1_20-lijst-van-decentrale-productie-installaties-gekoppeld-aan-het-distributiene"
BASE = "https://opendata.fluvius.be/api/explore/v2.1/catalog/datasets/" + DATASET
EXPORT = BASE + "/exports/csv?delimiter=%3B&select=jaartal_in_dienstname,type,postcode,geinstalleerd_productievermogen_kva,peildatum"

PV_TYPES = {"Photovoltaic - Photovoltaic", "Photovoltaic - Classic silicon", "Plug & Play PV"}
PV_HINT = re.compile(r"pv|photovolta|zonne", re.I)


class UnknownPVType(Exception):
    pass


def clean(rows, snapshot_year):
    """Apply the SPEC cleaning rules. rows: iterable of dicts with the source field names.

    Returns (cohorts, log): cohorts[year][postcode] = [n, kva]; log has counts per reason.
    Raises UnknownPVType if a type looks like PV but isn't on the allowlist (fail closed).
    """
    cohorts = defaultdict(lambda: defaultdict(lambda: [0, 0.0]))
    log = {"rows_read": 0, "rows_kept": 0, "not_pv": 0, "bad_year": 0, "bad_kva": 0,
           "bad_postcode": 0, "types_excluded": defaultdict(int)}
    for r in rows:
        log["rows_read"] += 1
        typ = (r.get("type") or "").strip()
        if typ not in PV_TYPES:
            if PV_HINT.search(typ):
                raise UnknownPVType(typ)
            log["not_pv"] += 1
            log["types_excluded"][typ] += 1
            continue
        y = (r.get("jaartal_in_dienstname") or "").strip()
        if not re.fullmatch(r"[0-9]{4}", y) or not (1990 <= int(y) <= snapshot_year):
            log["bad_year"] += 1
            continue
        raw_kva = (r.get("geinstalleerd_productievermogen_kva") or "").strip()
        if not re.fullmatch(r"[0-9]+(?:\.[0-9]+)?", raw_kva):   # ASCII decimal only: no "4_5", no "1e3" (fresh reviewer, finding 5)
            log["bad_kva"] += 1
            continue
        kva = float(raw_kva)
        if not kva > 0 or kva != kva or kva == float("inf"):
            log["bad_kva"] += 1
            continue
        pc = (r.get("postcode") or "").strip()
        if not re.fullmatch(r"[0-9]{4}", pc) or not (1000 <= int(pc) <= 9999):
            log["bad_postcode"] += 1
            pc = "unknown"
        cell = cohorts[int(y)][pc]
        cell[0] += 1
        cell[1] += kva
        log["rows_kept"] += 1
    log["types_excluded"] = dict(log["types_excluded"])
    return cohorts, log


def main(out_dir):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    meta = json.load(urllib.request.urlopen(BASE, timeout=60))
    modified = meta["metas"]["default"]["modified"]
    raw = urllib.request.urlopen(EXPORT, timeout=600).read().decode("utf-8-sig")
    rows = list(csv.DictReader(io.StringIO(raw), delimiter=";"))
    snaps = {r["peildatum"] for r in rows}
    if len(snaps) != 1:
        raise SystemExit(f"expected one snapshot date, got {sorted(snaps)[:5]}")
    snapshot = snaps.pop()
    cohorts, log = clean(rows, int(snapshot[:4]))
    if log["rows_read"] != meta["metas"]["default"]["records_count"]:
        raise SystemExit(f"row count mismatch: read {log['rows_read']} vs API {meta['metas']['default']['records_count']}")
    data = {
        "source": "Fluvius open data, dataset " + DATASET,
        "licence": "Fluvius open data licence: free reuse with attribution (Fluvius + update date)",
        "dataset_modified": modified,
        "snapshot_date": snapshot,
        "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "unit": "kVA (AC inverter power)",
        "cohorts": {str(y): {pc: {"n": v[0], "kva": round(v[1], 3)} for pc, v in sorted(pcs.items())}
                    for y, pcs in sorted(cohorts.items())},
    }
    data["totals_by_year"] = {y: {"n": sum(c["n"] for c in pcs.values()),
                                  "kva": round(sum(c["kva"] for c in pcs.values()), 3)}
                              for y, pcs in data["cohorts"].items()}
    log.update({"dataset_modified": modified, "snapshot_date": snapshot, "fetched_at": data["fetched_at"],
                "pv_types_allowlist": sorted(PV_TYPES)})
    (out / "pv_cohorts.json").write_text(json.dumps(data, ensure_ascii=False, indent=0))
    (out / "cleaning_log.json").write_text(json.dumps(log, ensure_ascii=False, indent=2))
    print(json.dumps(log, indent=2))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else str(Path(__file__).resolve().parent.parent / "data"))
