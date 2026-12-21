// SolarLoop verified outcomes (SPEC v1.11 section 11). Pure functions. A batch's outcome only counts as VERIFIED when
// the right party confirms it with a document reference; reuse of a batch the rules did not clear is a conflict.
// Written by Claude Code, 15 Dec 2026, after ChatGPT sealed the answer key (35df426).
import { InputError } from "./triage.js";

const DECISIONS = ["potential_reuse", "insufficient_evidence", "not_suitable"];
const KINDS = ["recycled", "reused", "stored", "unknown"];
const CONFIRMERS = ["pv_cycle", "requalifying_operator", null];
const REPORT_FIELDS = ["kind", "confirmed_by", "evidence_ref"];
const BATCH_FIELDS = ["decision", "panels", "sample", "report"];

// SPEC v1.12 (second fresh reviewer, finding 9): plain objects only; exactly the listed OWN keys, counting
// non-enumerable and symbol keys; every value read ONCE into a plain copy (a getter can't change its answer later).
const isPlainObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x)
  && [Object.prototype, null].includes(Object.getPrototypeOf(x));
function plainCopy(o, fields, name) {
  if (!isPlainObject(o)) throw new InputError(`${name} must be a plain object`);
  const keys = Reflect.ownKeys(o);
  if (keys.length !== fields.length || !fields.every((f) => keys.includes(f))) throw new InputError(`${name} must have exactly: ${fields.join(", ")}`);
  return Object.fromEntries(fields.map((f) => [f, o[f]]));
}
function oneOf(name, value, allowed) {
  if (!allowed.includes(value)) throw new InputError(`${name} must be one of ${allowed.map(String).join(", ")}; got ${JSON.stringify(value)}`);
}

function readReport(report) {
  const r = plainCopy(report, REPORT_FIELDS, "report");
  oneOf("report.kind", r.kind, KINDS);
  oneOf("report.confirmed_by", r.confirmed_by, CONFIRMERS);
  if (r.evidence_ref !== null && typeof r.evidence_ref !== "string") throw new InputError("report.evidence_ref must be a string or null");
  return r;
}

// A document reference counts only if 1..100 characters remain after removing invisible format characters
// (Unicode Cf, e.g. zero-width spaces) and trimming (SPEC 11.1, v1.12).
export const cleanRef = (ref) => (typeof ref === "string" ? ref.replace(/\p{Cf}/gu, "").trim() : "");
const refLength = (ref) => [...cleanRef(ref)].length;

// The status "verified" is the sealed internal name. It means: RECORDED here as confirmed by the right party with a
// document reference. This tool never sees the document, so the page shows it as "documented", never "verified".
export function checkOutcome(decision, report) {
  oneOf("decision", decision, DECISIONS);
  const { kind, confirmed_by, evidence_ref } = readReport(report);
  const len = refLength(evidence_ref);
  const ref = len >= 1 && len <= 100;
  if (kind === "unknown") return { status: "unknown", reason: "Nobody has recorded what happened to this batch." };
  if (kind === "reused" && decision !== "potential_reuse")
    return { status: "conflict", reason: "Reuse was recorded for a batch the rules did not clear for reuse, so it is flagged and never counted as a success." };
  if (kind === "stored") return { status: "reported", reason: "Storage is not an end outcome, so it is recorded but never counted as documented." };
  if (kind === "recycled" && confirmed_by === "pv_cycle" && ref)
    return { status: "verified", reason: "Recorded here as confirmed by PV CYCLE, with a document reference; this tool has not seen the document." };
  if (kind === "reused" && confirmed_by === "requalifying_operator" && ref)
    return { status: "verified", reason: "Recorded here as confirmed by the requalifying operator, with a document reference; this tool has not seen the document." };
  const need = kind === "recycled" ? "PV CYCLE" : "the requalifying operator";
  if (len > 100) return { status: "reported", reason: "The document reference is longer than 100 characters, so it doesn't count; use the receipt or report number." };
  return { status: "reported", reason: `Recorded but not documented: it needs ${need} as the confirmer and a document reference.` };
}

const emptyBlock = () => ({
  decided: Object.fromEntries(DECISIONS.map((d) => [d, { n: 0, panels: 0 }])),
  verified: { recycled: { n: 0, panels: 0 }, reused: { n: 0, panels: 0 } },
  reported: 0, conflict: 0, unknown: 0, no_report: 0,
});

export function summarize(batches) {
  if (!Array.isArray(batches)) throw new InputError("batches must be a list");
  // validate everything first (into plain copies), then count (no half-counted result on bad input)
  const list = batches.map((raw) => {
    const b = plainCopy(raw, BATCH_FIELDS, "batch");
    oneOf("batch.decision", b.decision, DECISIONS);
    if (!(Number.isSafeInteger(b.panels) && b.panels >= 1)) throw new InputError("batch.panels must be a whole number >= 1");
    if (typeof b.sample !== "boolean") throw new InputError("batch.sample must be true or false");
    if (b.report !== null) b.report = readReport(b.report);
    return b;
  });
  const out = { real: emptyBlock(), sample: emptyBlock() };
  for (const b of list) {
    const blk = b.sample ? out.sample : out.real;
    blk.decided[b.decision].n += 1;
    blk.decided[b.decision].panels += b.panels;
    if (b.report === null) { blk.no_report += 1; continue; }
    const { status } = checkOutcome(b.decision, b.report);
    if (status === "verified") { const v = blk.verified[b.report.kind]; v.n += 1; v.panels += b.panels; }
    else blk[status] += 1;
  }
  return out;
}
