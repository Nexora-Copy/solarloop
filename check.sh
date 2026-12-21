#!/bin/sh
# One command, pass/fail (SPEC section 8). Exit 0 = everything passes.
# Run: sh check.sh   (from the D-app folder). Exit 0 = all pass incl. the F3 v2 page check; exit 3 = all Node checks
# pass but the page check could not run here (Chrome could not start, e.g. inside a sandbox): run it in your own terminal.
cd "$(dirname "$0")" || exit 1
fail=0
# Each test runs once; its exit code is kept (a pipe would hide it: fresh reviewer, finding 3).
run() { out=$("$@" 2>&1); code=$?; printf '%s\n' "$out" | tail -1; [ "$code" -eq 0 ] || fail=1; }
run python3 -I tests/test_engine_sealed.py
run node tests/triage_sealed.test.mjs
run node tests/walkthrough_sealed.test.mjs
run node tests/sealed/fresh_reviewer/rv_walkthrough.test.mjs
run node tests/outcome_sealed.test.mjs
run node tests/sealed/fresh_reviewer/rv_outcome.test.mjs
run python3 -I tests/test_own.py
run node tests/consistency.test.mjs
run node tests/f3_sealed.test.mjs
run node tests/sealed/fresh_reviewer/rv_f3v2.test.mjs
run node tests/f3_pins.test.mjs
run node tests/f3_gaps_sealed.test.mjs
run node tests/sealed/fresh_reviewer/rv3_f3.test.mjs
run python3 -I tests/test_results_fresh.py
run node tests/sealed/compare_judges/rv4_judges.test.mjs
run node tests/sealed/pvcycle_40_v119.test.mjs
run python3 -I tests/sealed/pilot_v120_sealed.py
run python3 -I tests/sealed/fresh_reviewer/rv5_pilot.py
run python3 -I tests/sealed/fresh_reviewer/rv6_pilot.py
python3 -I build_single.py --f3 >/dev/null || fail=1
# F3 v2 page check (SPEC 12.4): headless Chrome on the test copy; prints one line, exit 0 pass, 1 fail, 2 could not run.
page=0; [ "$fail" -eq 0 ] && { sh tests/f3_page.sh; page=$?; }
if [ "$fail" -ne 0 ] || [ "$page" -eq 1 ]; then echo "CHECK: FAILED"; exit 1; fi
if [ "$page" -eq 2 ]; then echo "CHECK: NODE CHECKS PASS, F3 PAGE CHECK NOT RUN HERE (run: sh tests/f3_page.sh in your own terminal)"; exit 3; fi
echo "CHECK: ALL PASS (incl. the F3 v2 page check and all its planted errors)"
exit 0
