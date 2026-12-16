// Regressions from the blind CellSpot comparison (16 Dec 2026, file 23 §4): written and committed BEFORE the fixes.
// Source-level checks (weaker than behaviour tests: they show the guard exists, the F3 page tour shows the page still works).
import { readFileSync } from "node:fs";
const app = readFileSync(new URL("../../../site/app.js", import.meta.url), "utf8");
const outcome = readFileSync(new URL("../../../site/outcome.js", import.meta.url), "utf8");
let fails = 0;
const check = (name, ok) => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"} ${name}`); };
// J1 (Gemini, high): entered batches survive a reload and can be exported.
check("J1a batches are saved in this browser (localStorage)", /localStorage\.setItem\(/.test(app) && /localStorage\.getItem\(/.test(app));
check("J1b an export button for your batches exists", /export-batches/.test(app));
check("J1c storage errors never break the page (try/catch around storage)", /try\s*{[^}]*localStorage/.test(app));
// J2 (ChatGPT, low): the reference box accepts exactly what checkOutcome counts (<= 100 characters).
const lim = Number((outcome.match(/len <= (\d+)/) || [])[1]);
check(`J2 reference maxlength equals the checker's limit (${lim})`, new RegExp(`maxlength: "${lim}"`).test(app) && !/maxlength: "120"/.test(app));
// J3 (DeepSeek, low): the chart's y-step can never be 0 (endless loop when the max is 0).
check("J3 chart y-step guarded against maxV <= 0", /maxV\s*>\s*0\s*\?/.test(app));
// J4 (DeepSeek, low): walkthrough Next is clamped to the real number of steps, not a hard-coded 5.
check("J4 no hard-coded last walkthrough step", !/Math\.min\(5,/.test(app));
console.log(fails ? `JUDGES REGRESSIONS: ${fails} FAILED` : "JUDGES REGRESSIONS: 4/4 groups PASS (6 checks)");
process.exit(fails ? 1 : 0);
