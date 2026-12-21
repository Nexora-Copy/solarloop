// Regression cases from the fresh reviewer of piece 1 (Claude Opus, no shared context, 15 Dec 2026), written down by
// Claude Code from the reviewer's own reproductions and COMMITTED BEFORE THE FIXES (rule 19c). Exit 1 on any failure.
// Findings covered here: 1 (bundle must parse), 6 (trace must not claim a check passed when it wasn't done),
// 10 (inherited fields), 11 (error cases must be InputError, insufficient_evidence's FIRST step).
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { explain, applyU1, route, InputError } from "../../../site/triage.js";
import { walkthroughSteps } from "../../../site/walkthrough.js";

let fails = 0, n = 0;
const report = (ok, id, msg = "") => { n++; if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"} ${id} ${ok ? "" : msg}`); };
const samples = JSON.parse(readFileSync(new URL("../../../site/data/samples.json", import.meta.url), "utf8")).samples;
const S = (id) => samples.find((s) => s.id === id);

// Finding 1: the single-file page's script must parse (a name used in two modules once killed it silently).
{
  const html = readFileSync(new URL("../../../dist/solarloop.html", import.meta.url), "utf8");
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const dir = mkdtempSync(join(tmpdir(), "rvwt-"));
  let ok = scripts.length >= 2;
  for (const [i, s] of scripts.entries()) {
    const f = join(dir, `s${i}.js`); writeFileSync(f, s);
    try { execFileSync(process.execPath, ["--check", f], { stdio: "pipe" }); } catch (e) { ok = false; console.log(String(e.stderr).slice(0, 200)); }
  }
  report(ok, "RV1-bundle-parses", "dist/solarloop.html has a script that does not parse");
  // and the build must keep modules apart: a top-level name that exists in two modules must not break the bundle
  const build = readFileSync(new URL("../../../build_single.py", import.meta.url), "utf8");
  report(/node.*--check|--check/.test(build), "RV1-build-checks-syntax", "build_single.py does not syntax-check the bundle");
}

// Finding 6: a rule that wasn't really checked must not read like a passed check.
{
  const t3 = explain(applyU1(S("S3").record, S("S3").attested), 2026).trace; // EL not done, backsheet not checked
  const r4 = t3.find((x) => x.rule === "R4").detail, r1 = t3.find((x) => x.rule === "R1").detail;
  report(!/did not record cracks/i.test(r4) && /not (done|recorded)|no el/i.test(r4), "RV6-R4-el-not-done", `R4 says: ${r4}`);
  report(/not checked|not all|some visual/i.test(r1), "RV6-R1-backsheet-unchecked", `R1 says: ${r1}`);
  const t5 = explain(applyU1(S("S5").record, S("S5").attested), 2026).trace;
  report(!/did not record cracks/i.test(t5.find((x) => x.rule === "R4").detail), "RV6-R4-S5", "");
  const r3 = t3.find((x) => x.rule === "R3").detail;
  report(!/sources agree/i.test(r3), "RV6-R3-no-claim-sources-agree", `R3 says: ${r3}`);
}

// Finding 10: an object whose fields are inherited must be refused (own fields only), not half-copied.
{
  const base = { ...S("S1").record };
  let res;
  try { res = applyU1(Object.create(base), true); } catch (e) { res = e; }
  report(res instanceof InputError, "RV10-inherited-fields-refused", `got ${res instanceof Error ? res.message : JSON.stringify(res)}`);
}

// Finding 11: walkthrough error cases must fail with InputError (not any crash); visual must be a copy.
{
  let e1; try { walkthroughSteps({ id: "X", title: "t", story: "s", attested: "yes", record: S("S1").record }, 2026); } catch (e) { e1 = e; }
  report(e1 instanceof InputError, "RV11-error-is-InputError", String(e1));
  let e2; try { walkthroughSteps(null, 2026); } catch (e) { e2 = e; }
  report(e2 instanceof InputError, "RV11-null-sample-InputError", String(e2));
  const rec = S("S1").record, out = applyU1(rec, true);
  report(out.visual !== rec.visual, "RV11-visual-copied", "");
  report(route("insufficient_evidence", 12).steps[0].includes("complete the missing tests"), "RV11-first-step", "");
}

console.log(`fresh reviewer walkthrough regressions: ${n - fails}/${n}`);
process.exit(fails ? 1 : 0);
