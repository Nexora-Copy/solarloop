import { readFileSync } from "node:fs";
const D = process.argv[2]; const { triage, LABELS } = await import(D + "/site/triage.js");
const app = readFileSync(D + "/site/app.js", "utf8");
const SAMPLES = new Function("return " + app.match(/const SAMPLES = (\[[\s\S]*?\n\]);/)[1])();
const recs = SAMPLES.map((s) => ({ ...triage(s), panels: s.panels, sample: true }));
for (const o of Object.keys(LABELS)) { const c = recs.filter((r) => r.outcome === o); console.log(`Measure table row (no SAMPLE tag): ${LABELS[o]} | batches ${c.length} | panels ${c.reduce((a, r) => a + r.panels, 0)}`); }
