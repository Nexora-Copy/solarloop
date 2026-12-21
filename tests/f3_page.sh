#!/bin/sh
# F3 v2 page check (SPEC 12.4 + v1.15), headless. Rebuilds the test copy first (fresh reviewer, finding 12), opens it in the
# installed Chrome (no download), reads <pre id="f3-result">, prints one line.
# Exit 0 = pass: no failures, every planted error caught with its expected code, enough pieces read, page restored.
# Exit 1 = fail (incl. Chrome ran but no result). Exit 2 = could not run (no Chrome, or Chrome could not start).
# F3_CHROME overrides the browser path (used by the regression tests). Written by Claude Code, 15 Dec 2026.
cd "$(dirname "$0")/.." || exit 2
CHROME="${F3_CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
[ -x "$CHROME" ] || { echo "F3 PAGE: NOT RUN (Chrome not found)"; exit 2; }
python3 -I build_single.py --f3 >/dev/null || { echo "F3 PAGE: FAIL (the test copy did not build)"; exit 1; }
D=$(mktemp -d "${TMPDIR:-/tmp}/f3page.XXXXXX") || { echo "F3 PAGE: NOT RUN (no temp dir)"; exit 2; }
# v1.18 (reviewers 2+3, finding 14): a watchdog stops a hung Chrome after 120 s; a hang then counts as FAIL, not "not run"
"$CHROME" --headless=new --disable-gpu --no-first-run --no-default-browser-check --user-data-dir="$D/profile" \
  --virtual-time-budget=20000 --dump-dom "file://$PWD/dist/solarloop_f3check.html" >"$D/dom.html" 2>"$D/err.txt" &
cpid=$!
( sleep 120; kill "$cpid" 2>/dev/null && touch "$D/timeout" ) </dev/null >/dev/null 2>&1 &
wpid=$!
wait "$cpid"; code=$?
kill "$wpid" 2>/dev/null
if [ -f "$D/timeout" ]; then echo "F3 PAGE: FAIL (Chrome did not finish within 120 s)"; exit 1; fi
if [ ! -s "$D/dom.html" ]; then echo "F3 PAGE: NOT RUN (Chrome could not start, exit $code; e.g. a sandbox)"; exit 2; fi
python3 -I - "$D/dom.html" tests/sealed/fresh_reviewer/rv_f3v2_page.json tests/f3_gaps_planted.json tests/sealed/fresh_reviewer/rv3_page.json <<'PY'
import html, json, re, sys
dom = open(sys.argv[1], encoding="utf-8", errors="replace").read()
spec = json.load(open(sys.argv[2], encoding="utf-8"))
spec["planted"] += json.load(open(sys.argv[3], encoding="utf-8"))["planted"]  # v1.17: the five new checks
rv3 = json.load(open(sys.argv[4], encoding="utf-8"))  # v1.18: reviewers 2+3
spec["planted"] += rv3["planted"]
m = re.search(r'<pre id="f3-result"[^>]*>(.*?)</pre>', dom, re.S)
if not m:
    print("F3 PAGE: FAIL (Chrome ran, but the page check wrote no result)"); sys.exit(1)
r = json.loads(html.unescape(m.group(1)))
problems = []
if r.get("error"): problems.append("the page check threw: " + str(r["error"]))
if not r.get("ok"): problems.append(f'{len(r.get("failures", []))} failure(s) on the page')
if r.get("checked", 0) < spec["min_pieces"]: problems.append(f'only {r.get("checked", 0)} pieces read (minimum {spec["min_pieces"]})')
if not r.get("restored"): problems.append("the page did not check clean after the planted errors were undone")
got = {t.get("name"): t for t in r.get("selfTest", [])}
for p in spec["planted"]:
    t = got.get(p["name"])
    if not t: problems.append("planted error missing: " + p["name"])
    elif not t.get("caught") or p["code"] not in t.get("codes", []): problems.append(f'planted error not caught with {p["code"]}: {p["name"]} (got {t.get("codes")})')
states = r.get("states", [])
if len(states) < rv3["min_states"]: problems.append(f'only {len(states)} clicked states checked (minimum {rv3["min_states"]})')
for st in states:
    if not st.get("ok"): problems.append(f'state not clean: {st.get("name")}: {st.get("failures")}')
caught = sum(1 for p in spec["planted"] if got.get(p["name"], {}).get("caught") and p["code"] in got.get(p["name"], {}).get("codes", []))
print(f'F3 PAGE: {"PASS" if not problems else "FAIL"} ({r.get("checked", 0)} pieces at load, {len(r.get("failures", []))} failures, {sum(1 for x in states if x.get("ok"))}/{len(states)} clicked states clean, planted errors caught {caught}/{len(spec["planted"])})')
for f in r.get("failures", [])[:10]: print("  ", f.get("code"), json.dumps(f.get("piece"))[:160])
for x in problems[:12]: print("   -", x)
sys.exit(0 if not problems else 1)
PY
