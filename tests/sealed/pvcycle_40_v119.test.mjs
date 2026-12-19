// Regressions for SPEC v1.19 (PV CYCLE Belgium direct email confirmations, 17 & 18 Dec 2026).
// Written BEFORE the code fix (rule 19c): must fail on v1.18 and pass on v1.19.
import { readFileSync } from "node:fs";
import { route } from "../../site/triage.js";
import { walkthroughSteps } from "../../site/walkthrough.js";

const samples = JSON.parse(readFileSync(new URL("../../site/data/samples.json", import.meta.url), "utf8")).samples;
const facts = JSON.parse(readFileSync(new URL("../../site/data/facts.json", import.meta.url), "utf8")).facts;
const triageSrc = readFileSync(new URL("../../site/triage.js", import.meta.url), "utf8");
const factsSrc = readFileSync(new URL("../../site/data/facts.json", import.meta.url), "utf8");

let fails = 0;
const check = (name, ok, detail = "") => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok || !detail ? "" : " — " + detail}`);
};

const r40ns = route("not_suitable", 40).steps.join(" | ");
check(
  "PVC-01 route(not_suitable, 40) = pickup only",
  r40ns.includes("free on-site pickup") && !r40ns.includes("collection point") && !r40ns.includes("pages differ"),
  r40ns
);

const r40ie = route("insufficient_evidence", 40).steps;
check(
  "PVC-02 route(insufficient_evidence, 40) = complete tests first, then pickup only",
  r40ie[0].includes("complete the missing tests") && r40ie[1].includes("free on-site pickup") && !r40ie[1].includes("collection point"),
  r40ie.join(" | ")
);

const r39 = route("not_suitable", 39).steps.join(" | ");
check(
  "PVC-03 route(not_suitable, 39) = collection point only",
  r39.includes("collection point") && !r39.includes("pickup"),
  r39
);

const r41 = route("not_suitable", 41).steps.join(" | ");
check(
  "PVC-04 route(not_suitable, 41) = pickup only",
  r41.includes("free on-site pickup") && !r41.includes("collection point"),
  r41
);

const rReuse = route("potential_reuse", 40).steps.join(" | ");
check(
  "PVC-05 route(potential_reuse, 40) cites pre-handover non-testing fact without pickup/collection point",
  rReuse.includes("requalification") && rReuse.includes("AREI")
    && rReuse.includes("treated as waste") && rReuse.includes("not tested")
    && !rReuse.includes("collection point") && !rReuse.includes("pickup"),
  rReuse
);

const s4 = samples.find((s) => s.id === "S4");
const s4Route = walkthroughSteps(s4, 2026).find((s) => s.key === "route").steps.join(" | ");
check(
  "PVC-06 walkthrough S4 (40 panels) = pickup only",
  s4Route.includes("pickup") && !s4Route.includes("collection point"),
  s4Route
);

const lim = facts.route_panel_limit;
check(
  "PVC-07 facts.route_panel_limit cites 17 Dec 2026 confirmation and drops old ambiguity",
  lim.source.includes("17 Dec 2026") && !lim.limitation.includes("own pages differ"),
  `${lim.source} | ${lim.limitation}`
);

check(
  "PVC-08 privacy: no personal contact titles or private email addresses in triage.js or facts.json",
  !/account manager|@pvcycle\.org/i.test(triageSrc + factsSrc)
);

console.log(fails ? `PVCYCLE v1.19 REGRESSIONS: ${fails} FAILED` : "PVCYCLE v1.19 REGRESSIONS: 8/8 PASS");
process.exit(fails ? 1 : 0);
