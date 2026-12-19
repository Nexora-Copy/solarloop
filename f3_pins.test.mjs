// Pins (fresh reviewer, finding 9): numbers inside source and limitation strings are only "approved" because the
// strings come from reviewed places. This pins them: any change to a source string, a fact's value, digits, source or
// limitation fails here until the new hash is written in on purpose (and the source re-checked). Claude Code, 15 Dec 2026.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { SOURCE_TEXTS } from "../site/triage.js";
const facts = JSON.parse(readFileSync(new URL("../site/data/facts.json", import.meta.url), "utf8")).facts;
import { RULE_CARD } from "../site/triage.js";
// v1.18 (reviewers 2+3, findings 5 and N5): also the test-side citation list (incl. the credits line), every fact's
// period and geography (shown in tooltips), and the rules card's wording (its number words are not checked elsewhere).
const cites = JSON.parse(readFileSync(new URL("./f3_cites.json", import.meta.url), "utf8"));
if (JSON.stringify(cites.sources) !== JSON.stringify(SOURCE_TEXTS)) { console.log("F3 pins: 0/1 — triage.js SOURCE_TEXTS differs from tests/f3_cites.json"); process.exit(1); }
const pinned = JSON.stringify({ SOURCE_TEXTS, cites, RULE_CARD, facts: Object.entries(facts).map(([id, f]) => [id, f.value, f.digits ?? null, f.unit, f.type, f.geography, f.period, f.source, f.limitation]) });
const h = createHash("sha256").update(pinned).digest("hex");
// v1.19 (18 Dec 2026): updated SRC_PVCYCLE, tests/f3_cites.json, and facts.route_panel_limit for PV CYCLE Belgium's
// direct email confirmations (17 Dec: 40 or more = pickup; 18 Dec: handed-over panels are waste and not tested for reuse).
const PIN = process.argv[2] === "--print" ? h : "9c91c5c33e87a0ec05d3e19258fb6bf96a5cf3f219fb8144b4145967d56e2193";
if (process.argv[2] === "--print") { console.log(h); process.exit(0); }
const ok = h === PIN;
console.log(`F3 pins (sources + facts): ${ok ? "1/1" : "0/1 — a source or fact changed; re-check it, then update PIN"}`);
process.exit(ok ? 0 : 1);
