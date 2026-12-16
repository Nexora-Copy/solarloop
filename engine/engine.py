"""SolarLoop engine (SPEC v1.1 section 2): end-of-service tonnes of PV modules per calendar year.

Model: IRENA/IEA-PVPS 2016, "End-of-Life Management: Solar Photovoltaic Panels"
(Weibull loss curves, T = 30 years; mass factors in t/MW). Written by Claude Code, 14 Dec 2026.
Pure functions, no I/O. All validation happens before any calculation (SPEC change log, item 1).
"""
import math
import re
import warnings

T = 30.0
ALPHA = {"regular": 5.3759, "early": 2.4928}
# IRENA/IEA-PVPS 2016, Figure 4, "t/MW - model data" (SPEC v1.5; v1 had 76/63/63 and a flat 98 before 2005: a transcription error)
MASS_POINTS = [(1980, 168.0), (1990, 146.0), (1995, 122.0), (2000, 110.0), (2005, 98.0), (2010, 92.0), (2015, 77.0),
               (2020, 65.0), (2025, 64.0), (2030, 59.0), (2050, 43.0)]
SURVIVOR_FLOOR = 0.01


def _is_num(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


def _year(k):
    """Strict integer year from an int or a string of digits (JSON keys are strings)."""
    if isinstance(k, bool):
        raise ValueError(f"year must be an integer, got {k!r}")
    if isinstance(k, str) and re.fullmatch(r"[0-9]{4}", k):   # ASCII digits only (fresh reviewer, finding 5)
        k = int(k)
    if isinstance(k, int) and 1900 <= k <= 2100:
        return k
    raise ValueError(f"year must be an integer between 1900 and 2100, got {k!r}")


def weibull_F(age, alpha):
    """Cumulative loss fraction at a given age (years). 0 for age <= 0."""
    if age <= 0:
        return 0.0
    return 1.0 - math.exp(-((age / T) ** alpha))


def mass_factor(y):
    """Tonnes per MW for a cohort installed in year y (linear between points, flat outside)."""
    if y <= MASS_POINTS[0][0]:
        return MASS_POINTS[0][1]
    if y >= MASS_POINTS[-1][0]:
        return MASS_POINTS[-1][1]
    for (y0, m0), (y1, m1) in zip(MASS_POINTS, MASS_POINTS[1:]):
        if y0 <= y <= y1:
            return m0 + (m1 - m0) * (y - y0) / (y1 - y0)
    raise AssertionError("unreachable")


def validate(cohorts_kva, r, scenario, survivor_correction, snapshot_year):
    if not isinstance(cohorts_kva, dict):
        raise ValueError("cohorts must be a dict {year: kVA}")
    clean = {}
    for k, v in cohorts_kva.items():
        y = _year(k)
        if y in clean:
            raise ValueError(f"duplicate cohort year {y}")
        if not _is_num(v) or v < 0:
            raise ValueError(f"cohort kVA must be a finite number >= 0, got {v!r} for {y}")
        clean[y] = float(v)
    if not _is_num(r) or r <= 0:
        raise ValueError(f"DC/AC ratio must be a finite number > 0, got {r!r}")
    if scenario not in ALPHA:
        raise ValueError(f"scenario must be one of {sorted(ALPHA)}, got {scenario!r}")
    if not isinstance(survivor_correction, bool):
        raise ValueError("survivor_correction must be a boolean")
    _year(snapshot_year)
    return clean


def tonnes_in_year(cohorts_kva, r, scenario, survivor_correction, snapshot_year, t):
    """Annual tonnes reaching end of service in calendar year t (full precision)."""
    cohorts = validate(cohorts_kva, r, scenario, survivor_correction, snapshot_year)
    t = _year(t)
    S = _year(snapshot_year)
    alpha = ALPHA[scenario]
    total = 0.0
    for y, kva in cohorts.items():
        if y > t:
            continue
        p = kva * r / 1000.0  # MW DC
        if survivor_correction:
            surv = 1.0 - weibull_F(S + 0.5 - y, alpha)
            if surv < SURVIVOR_FLOOR:   # SPEC section 2: cap and warn (fresh reviewer, finding 4)
                warnings.warn(f"survivor divisor {surv:.3g} for cohort {y} capped at {SURVIVOR_FLOOR}", RuntimeWarning, stacklevel=2)
            p = p / max(surv, SURVIVOR_FLOOR)
        dF = weibull_F(t - y + 0.5, alpha) - weibull_F(t - y - 0.5, alpha)
        total += p * mass_factor(y) * dF
    return total


def series(cohorts_kva, r, scenario, survivor_correction, snapshot_year, years):
    return {t: tonnes_in_year(cohorts_kva, r, scenario, survivor_correction, snapshot_year, t) for t in years}
