// Runs ChatGPT's sealed key for SPEC §12.9 v1.17 (the five residual gaps) against site/f3.js. Claude Code, 16 Dec 2026.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { checkPieces } from "../site/f3.js";
const raw = readFileSync(new URL("./sealed/chatgpt_sealed_f3v2_gaps_v1.json", import.meta.url), "utf8");
const HASH = "0709f4b58d3d43a6a981a2008827049e79a21edd05efcd586d3fb7ebc7772cca";
const fails = []; let pass = 0, total = 1;
if (createHash("sha256").update(raw).digest("hex") === HASH) pass++; else fails.push("the sealed key changed");
const key = JSON.parse(raw);
let disputes = []; try { disputes = JSON.parse(readFileSync(new URL("./sealed/f3v2_gaps_disputes.json", import.meta.url), "utf8")).cases; } catch { /* none yet */ }
const decided = new Map(disputes.map((d) => [d.case, d]));
let agree = 0, disputed = 0;
for (const c of key.cases) {
  total++;
  let want = c.expect;
  if (decided.has(c.id)) { disputed++; if (JSON.stringify(decided.get(c.id).sealed) !== JSON.stringify(c.expect)) { fails.push(`dispute ${c.id} does not quote the sealed answer`); continue; } want = decided.get(c.id).decided; } else agree++;
  let got; try { got = checkPieces(c.pieces, c.data); } catch (e) { got = "THREW " + e.message; }
  if (JSON.stringify(got) === JSON.stringify(want)) pass++; else fails.push(`${c.id}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
}
// The supplementary key (16 unit-word cases with complete facts; written without seeing code, committed before the run).
const raw2 = readFileSync(new URL("./sealed/chatgpt_sealed_f3v2_gaps_v2.json", import.meta.url), "utf8");
total++; if (createHash("sha256").update(raw2).digest("hex") === "d3c5793f960c21e1e0c3992b05a872ce1e4690490bd516dd577fee1ce39e73c4") pass++; else fails.push("the supplementary key changed");
for (const c of JSON.parse(raw2).cases) {
  total++; agree++;
  let got; try { got = checkPieces(c.pieces, c.data); } catch (e) { got = "THREW " + e.message; }
  if (JSON.stringify(got) === JSON.stringify(c.expect)) pass++; else fails.push(`${c.id}: got ${JSON.stringify(got)} want ${JSON.stringify(c.expect)}`);
}
const DISP_HASH = "ac1a2be965d1b00d97d48651054b02246749f357765f34c059973d3973abbde9";
let dispRaw = ""; try { dispRaw = readFileSync(new URL("./sealed/f3v2_gaps_disputes.json", import.meta.url), "utf8"); } catch {}
total++; if (createHash("sha256").update(dispRaw).digest("hex") === DISP_HASH && disputes.length === 13) pass++; else fails.push("the disputes file changed or its count isn't 13 (pinned)");
for (const f of fails) console.log("FAIL " + f);
console.log(`F3 v2 gaps sealed: ${pass}/${total} (${agree} = ChatGPT's keys; ${disputed} disputed, decided by a blind DeepSeek referee)`);
process.exit(pass === total ? 0 : 1);
