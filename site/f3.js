// F3 v2: the app's number check, permanent (SPEC section 12). Pure: no DOM. Written by Claude Code, 15 Dec 2026,
// AFTER ChatGPT sealed the answer key (tests/sealed/chatgpt_sealed_f3v2_v1.json, commit f542edc).
// The vault gate keeps its own TEMPORARY number policy B; this file does not touch it.

const RULE_NAME = /(?<![\p{L}\p{N}])R[1-7](?![\p{L}\p{N}])/gu;
const DATE = /(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)/g;
const TOKEN = /\d(?:[\d.,]*\d)?/g;
const VALID = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/;
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
const blank = (m) => " ".repeat(m.length);

// Internal: tokens with their positions in the cleaned text (same length as the input).
function scan(text) {
  const s = String(text);
  const dates = [];
  let clean = s.replace(RULE_NAME, blank).replace(DATE, (m) => { dates.push(m); return blank(m); });
  const tokens = [];
  for (const m of clean.matchAll(TOKEN)) {
    const raw = m[0], start = m.index, end = start + raw.length;
    const before = clean[start - 1], beforeThat = clean[start - 2];
    const minus = (before === "-" || before === "−") && (beforeThat === undefined || !LETTER_OR_DIGIT.test(beforeThat));
    const valid = VALID.test(raw);
    tokens.push({ raw, start: minus ? start - 1 : start, end, valid,
      value: valid ? (minus ? -1 : 1) * Number(raw.replace(/,/g, "")) : undefined,
      decimals: raw.includes(".") ? raw.length - raw.indexOf(".") - 1 : 0 });
  }
  // Non-ASCII digits (Arabic-Indic, fullwidth, …) are never a valid number on this en-GB page (fresh reviewer, finding 13).
  for (const m of clean.matchAll(/\p{Nd}[\p{Nd}.,]*/gu))
    if (/[^0-9.,]/.test(m[0])) tokens.push({ raw: m[0], start: m.index, end: m.index + m[0].length, valid: false, decimals: 0 });
  tokens.sort((a, b) => a.start - b.start);
  return { clean, tokens, dates };
}

export function parseNumbers(text) {
  const { tokens, dates } = scan(text);
  return { numbers: tokens.filter((t) => t.valid).map((t) => t.value), dates,
    errors: tokens.filter((t) => !t.valid).map((t) => ({ code: "AMBIGUOUS_FORMAT", token: t.raw })) };
}

// Decimals of a number written in plain JS (1.21 → 2, 1 → 0, 1.5e-7 → 8).
function jsDecimals(v) {
  const s = String(v);
  const m = /^-?(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(s);
  if (!m) return 0;
  const frac = (m[2] || "").length, exp = m[3] ? Number(m[3]) : 0;
  return Math.max(0, frac - exp);
}

// The parts of a shown number: whether it is approximate, the one token, and the text before/after it.
function shownParts(textIn) {
  const text = String(textIn);
  const approx = text.startsWith("≈");
  const body = approx ? text.slice(1) : text;
  const { clean, tokens, dates } = scan(body);
  const t = tokens.length === 1 && tokens[0].valid && !dates.length ? tokens[0] : null;
  return { approx, body, clean, t, prefix: t ? body.slice(0, t.start) : "", suffix: t ? body.slice(t.end) : "" };
}

// opts.anyPrecision: a calc without declared digits (SPEC 12.3) may show any precision.
function shownCheck(shown, opts = {}) {
  const { approx, body, clean, t } = shownParts(shown.text);
  if (!t) return "SHOWN_FORMAT";
  if (approx) {
    if (shown.approxStep === undefined) return "APPROX_UNDECLARED";
    const want = Math.round(shown.value / shown.approxStep) * shown.approxStep;
    // a float tolerance: 7 * 0.1 is 0.7000000000000001 (fresh reviewer, finding 15)
    if (!(Math.abs(t.value - want) <= 1e-9 * Math.max(1, Math.abs(want)))) return "SHOWN_MISMATCH";
  } else {
    const allowed = shown.digits !== undefined ? shown.digits : opts.anyPrecision ? Infinity : jsDecimals(shown.value);
    if (t.decimals > allowed) return "SHOWN_PRECISION";
    if (!(Math.abs(t.value - shown.value) <= 0.5 * 10 ** -t.decimals + 1e-9)) return "SHOWN_MISMATCH";
  }
  const suffix = body.slice(t.end);
  if (shown.unit !== undefined) {
    if (![" ", "\u00a0", "\u202f", ""].some((sp) => suffix === sp + shown.unit)) return "UNIT_MISMATCH";
  } else if (/\d/.test(suffix) || /\d/.test(clean.slice(t.end))) return "SHOWN_FORMAT";
  return null;
}

export function checkShown(shown) { return shownCheck(shown); }

const FACT_FIELDS = ["value", "unit", "type", "geography", "period", "source", "transformation", "limitation"];
const TYPES = ["observed", "calculated", "assumed", "illustrative"];
const own = (o, k) => o !== null && typeof o === "object" && Object.hasOwn(o, k);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);

function pointer(root, p) {
  if (typeof p !== "string" || !p.startsWith("/")) return undefined;
  let cur = root;
  for (const part of p.slice(1).split("/").map((x) => x.replace(/~1/g, "/").replace(/~0/g, "~"))) {
    if (!own(cur, part)) return undefined;
    cur = cur[part];
  }
  return cur;
}

function calcSource(from, data) {
  if (typeof from !== "string") return null;
  // v1.15: a count names its place in the checker's own recount (data.counts); a bare "count" is no longer a source.
  if (from.startsWith("count:")) { const v = pointer(data.counts, from.slice(6)); return isNum(v) ? { v } : null; }
  if (from.startsWith("res:")) { const v = pointer(data.results, from.slice(4)); return isNum(v) ? { v } : null; }
  // Split at the LAST "|fact:": the page's series keys themselves contain "|".
  const m = /^ratio:res:(\/.*)\|fact:([^|]+)$/.exec(from);
  if (m) {
    const a = pointer(data.results, m[1]);
    const f = own(data.facts, m[2]) ? data.facts[m[2]] : undefined;
    if (!isNum(a) || !f || !isNum(f.value)) return null;
    const v = a / f.value;
    return isNum(v) ? { v } : null;
  }
  return null;
}

const allowedDates = (data) => {
  const inp = own(data.results, "input") ? data.results.input : {};
  return [inp.snapshot_date, typeof inp.dataset_modified === "string" ? inp.dataset_modified.slice(0, 10) : undefined].filter((x) => typeof x === "string");
};
const isYear = (s) => /^\d{4}$/.test(s) && Number(s) >= 1980 && Number(s) <= 2050;

// v1.17 (SPEC 12.9): number words in plain text; unit tokens after a no-unit fact; the chart; SAMPLE form values.
const NUMBER_WORDS = /(?<![\p{L}])(zero|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|twenty|thirty|forty|fifty|hundred|thousand|million|billion)(?![\p{L}])/iu;
const UNIT_SYMBOLS = ["%", "€", "$"];
const UNIT_WORDS = ["tonnes", "tons", "kWh", "MWh", "GWh", "kg", "kW", "MW", "GW", "EUR", "USD", "panels", "modules", "years", "t", "g", "W"];
function unitTokenAt(text) {
  const t = String(text).replace(/^[\s,;:()\[\]\-–]+/, "");
  for (const sym of UNIT_SYMBOLS) if (t.startsWith(sym)) return sym;
  for (const w of UNIT_WORDS) if (t.startsWith(w) && !/\p{L}/u.test(t.charAt(w.length))) return w;
  return null;
}
const near = (a, b) => isNum(a) && isNum(b) && Math.abs(a - b) <= 0.5 + 1e-9;

function checkChart(p, data) {
  const ticks = Array.isArray(p.ticks) ? p.ticks : [];
  if (ticks.length < 2) return "CHART_SCALE_BAD";
  const tv = [];
  for (const tk of ticks) {
    const r = parseNumbers(tk && tk.text);
    if (r.numbers.length !== 1 || r.errors.length || r.dates.length || !isNum(tk.y) || !isNum(tk.gridY)) return "CHART_SCALE_BAD";
    tv.push({ v: r.numbers[0], y: tk.y, g: tk.gridY });
  }
  if (new Set(tv.map((t) => t.v)).size < 2) return "CHART_SCALE_BAD";
  if (tv.some((t) => !near(t.g, t.y - 4))) return "CHART_SCALE_BAD";
  const lo = tv.reduce((a, b) => (b.v < a.v ? b : a)), hi = tv.reduce((a, b) => (b.v > a.v ? b : a));
  const b = (lo.g - hi.g) / (hi.v - lo.v), a = lo.g + b * lo.v;
  if (!(b > 0)) return "CHART_SCALE_BAD";  // v1.18: higher values must be drawn higher (reviewers 2+3, finding 13)
  const Y = (v) => a - b * v;
  if (tv.some((t) => !near(t.g, Y(t.v)))) return "CHART_SCALE_BAD";
  if (p.selected !== undefined && p.selected !== p.key) return "CHART_LINE_MISMATCH";  // v1.18: the chart shows the setting the user picked
  const years = data.results && data.results.years;
  if (!Array.isArray(years) || years.length < 2 || years.some((y, i) => !Number.isInteger(y) || (i && y <= years[i - 1]))) return "CHART_LINE_MISMATCH";
  const ser = data.results.series && own(data.results.series, p.key) ? data.results.series[p.key] : null;
  if (!ser) return "CHART_LINE_MISMATCH";
  const vals = years.map((y) => ser[String(y)]);
  if (vals.some((v) => !isNum(v))) return "CHART_LINE_MISMATCH";
  const pts = Array.isArray(p.points) ? p.points : [];
  if (pts.length !== years.length || pts.some((q) => !Array.isArray(q) || !isNum(q[0]) || !isNum(q[1]))) return "CHART_LINE_MISMATCH";
  const x0 = pts[0][0], xl = pts[pts.length - 1][0], y0 = years[0], yl = years[years.length - 1];
  if (!(xl > x0)) return "CHART_LINE_MISMATCH";  // v1.18: time runs left to right
  const X = (yr) => x0 + (xl - x0) * (yr - y0) / (yl - y0);
  for (let i = 0; i < years.length; i++) if (!near(pts[i][1], Y(vals[i])) || !near(pts[i][0], X(years[i]))) return "CHART_LINE_MISMATCH";
  // v1.18 (finding 3): the drawn year labels sit at their year's x (at least 2), so the line can't be shifted or reversed
  if (Array.isArray(p.xlabels)) {
    if (p.xlabels.length < 2) return "CHART_LINE_MISMATCH";
    for (const l of p.xlabels) { const yr = Number(l && l.text); if (!/^\d{4}$/.test(String(l && l.text)) || !years.includes(yr) || !near(l.x, X(yr))) return "CHART_LINE_MISMATCH"; }
  }
  const o = p.obs;
  if (!o || typeof o !== "object") return "CHART_POINT_MISMATCH";
  const f = own(data.facts || {}, o.fact) ? data.facts[o.fact] : null;
  if (!f || !isNum(f.value)) return "CHART_POINT_MISMATCH";
  if (!near(o.cy, Y(f.value)) || !years.includes(o.year) || !near(o.cx, X(o.year))) return "CHART_POINT_MISMATCH";
  if (/^\d{4}$/.test(String(f.period)) && o.year !== Number(f.period)) return "CHART_POINT_MISMATCH";  // v1.18: at the fact's own year
  return null;
}

function checkOne(p, data) {
  if (p === null || typeof p !== "object") return ["PIECE_UNKNOWN"];
  const facts = data.facts || {};
  switch (p.kind) {
    case "plain": {
      const r = parseNumbers(p.text);
      return r.numbers.length || r.errors.length || r.dates.length || NUMBER_WORDS.test(String(p.text)) ? ["UNTYPED"] : [];
    }
    case "chart": { const c = checkChart(p, data); return c ? [c] : []; }
    case "sample_input": {
      const id = String(p.id), dot = id.lastIndexOf(".");
      const sid = dot < 0 ? id : id.slice(0, dot), field = dot < 0 ? undefined : id.slice(dot + 1);
      const s = (data.samples || []).find((x) => x && x.id === sid);
      if (!s || !["panels", "commissioning_year", "iv_power_pct"].includes(field) || !own(s.record, field)) return ["SAMPLE_UNKNOWN"];
      const v = s.record[field];
      return p.value === (v === null ? "" : String(v)) ? [] : ["SAMPLE_MISMATCH"];
    }
    case "fact": {
      if (!own(facts, p.id)) return ["FACT_UNKNOWN"];
      const f = facts[p.id];
      if (FACT_FIELDS.some((k) => f[k] === undefined || f[k] === null || f[k] === "")) return ["FACT_FIELD"];
      if (!TYPES.includes(f.type)) return ["FACT_TYPE"];
      if (p.cls !== f.type) return ["FACT_CLASS"];
      const c = shownCheck({ text: p.text, value: f.value, digits: f.digits, unit: p.unit_shown ? f.unit : undefined });
      if (c) return [c];
      // v1.15 (fresh reviewer, findings 1 and 7): nothing before the number, no unit text when the unit isn't shown,
      // and exactly the declared decimals (fewer would hide a difference: 1.21 shown as 1).
      const sp = shownParts(p.text);
      if (sp.prefix !== "" || sp.approx) return ["SHOWN_PREFIX"];
      if (!p.unit_shown && sp.suffix !== "") return ["UNIT_MISMATCH"];
      if (sp.t.decimals !== (f.digits !== undefined ? f.digits : jsDecimals(f.value))) return ["SHOWN_DECIMALS"];
      // v1.17 (SPEC 12.9.2): the unit word right after a fact shown without its unit
      if (!p.unit_shown && typeof p.after === "string") {
        const after = p.after.replace(/^[\s,;:()\[\]\-–]+/, "");
        if (String(f.unit).startsWith("%")) { if (!after.startsWith("%")) return ["UNIT_MISMATCH"]; }
        else { const tok = unitTokenAt(after); if (tok && tok !== unitTokenAt(f.unit)) return ["UNIT_MISMATCH"]; }
      }
      return [];
    }
    case "calc": {
      if (p.cls !== "calculated" && p.cls !== "observed") return ["CALC_CLASS"];
      if (!isNum(p.value)) return ["CALC_NO_VALUE"];
      if (p.from === undefined || p.from === null) return ["CALC_NO_SOURCE"];
      const src = calcSource(p.from, data);
      if (!src) return ["CALC_SOURCE_BAD"];
      // v1.15 (finding 3): the key fixes the source, the class and the nearby label (allowlist), not the page.
      const map = Array.isArray(data.calcMap) ? data.calcMap : data.calcMap && Array.isArray(data.calcMap.entries) ? data.calcMap.entries : null;
      if (map) {
        const hit = map.map((e) => ({ e, m: new RegExp(e.key).exec(String(p.key)) })).find((x) => x.m);
        if (!hit) return ["CALC_UNMAPPED"];
        const fill = (tpl) => tpl.replace(/\$(\d)/g, (_, k) => hit.m[Number(k)]);
        if (p.from !== fill(hit.e.from) || p.cls !== hit.e.cls) return ["CALC_MAP_MISMATCH"];
        if (hit.e.near !== undefined && p.near !== fill(hit.e.near)) return ["CALC_LABEL_MISMATCH"];
        // v1.18 (findings 2 and 4): the map also fixes the unit and the setting the number must belong to
        if (hit.e.unit !== undefined && (p.unit === undefined ? "" : p.unit) !== hit.e.unit) return ["CALC_MAP_MISMATCH"];
        // the page reader (tests/f3_page.js) always supplies `selected`, read from the radio buttons on the test side
        if (hit.e.selected !== undefined && p.selected !== undefined && p.selected !== fill(hit.e.selected)) return ["CALC_MAP_MISMATCH"];
        if (hit.e.unit === "" && shownParts(p.text).suffix !== "") return ["CALC_MAP_MISMATCH"];
      }
      const diff = Math.abs(p.value - src.v);
      if (src.v === 0 ? diff !== 0 : diff / Math.abs(src.v) > 1e-9) return ["CALC_SOURCE_MISMATCH"];
      // v1.15 (finding 2): the rounding step is one of the steps calc() uses, not any number the page picks.
      if (p.approxStep !== undefined && p.approxStep !== 1 && p.approxStep !== 10) return ["APPROX_STEP_BAD"];
      const c = shownCheck({ text: p.text, value: p.value, digits: p.digits, approxStep: p.approxStep, unit: p.unit }, { anyPrecision: true });
      if (c) return [c];
      const sp = shownParts(p.text);
      if (sp.prefix !== "") return ["SHOWN_PREFIX"];
      // v1.15 (finding 1): an exact calc declares its decimals and shows exactly that many.
      if (!sp.approx && sp.t.decimals !== p.digits) return ["CALC_DECIMALS"];
      return [];
    }
    case "sample": {
      const out = [];
      if (p.cls !== "illustrative") out.push("SAMPLE_TYPE");
      const id = String(p.id), dot = id.indexOf(".");
      const sid = dot < 0 ? id : id.slice(0, dot), field = dot < 0 ? undefined : id.slice(dot + 1);
      const s = (data.samples || []).find((x) => x && x.id === sid);
      if (!s || field === undefined || !own(s.record, field)) { out.push("SAMPLE_UNKNOWN"); return out; }
      if (p.box !== undefined && p.box !== sid) { out.push("SAMPLE_MISMATCH"); return out; }  // v1.18: another batch's number in this walkthrough
      if (String(p.text).trim() !== String(s.record[field])) out.push("SAMPLE_MISMATCH");
      return out;
    }
    case "sample_box":
      return p.type !== "illustrative" ? ["SAMPLE_TYPE"] : [];
    case "rule": {
      if (p.expected_error === true) return ["RULE_EXPECT_BAD"];  // v1.17: an unresolved walkthrough path
      if (!Array.isArray(p.nums)) return ["RULE_NO_LIST"];
      // v1.15 (finding 6): where the sealed function's own text is known, the shown text must be exactly that.
      if (typeof p.expected === "string" && p.text !== p.expected) return ["RULE_TEXT_MISMATCH"];
      // v1.17: walkthrough text with a number but no exact wording to compare with
      if (p.must_expect === true && typeof p.expected !== "string") {
        const r0 = parseNumbers(p.text);
        if (r0.numbers.length || r0.errors.length || NUMBER_WORDS.test(String(p.text))) return ["RULE_NO_EXPECTED"];
      }
      const r = parseNumbers(p.text), out = [];
      if (r.errors.length) out.push("AMBIGUOUS_FORMAT");
      if (r.dates.length || r.numbers.some((n) => !p.nums.includes(n))) out.push("RULE_NUMBER");
      return out;
    }
    case "axis": {
      const t = String(p.text);
      if (p.axis === "x") return isYear(t) && p.svg !== false ? [] : ["AXIS_BAD"];
      if (p.axis === "y") {
        const { tokens, dates } = scan(t);
        const ok = tokens.length === 1 && tokens[0].valid && !dates.length && tokens[0].value >= 0 && t === tokens[0].raw;
        // v1.15 (finding 8): a y tick lives in the chart, and no tick is far above the plotted series.
        const inChart = p.svg !== false;
        const plausible = !isNum(p.seriesMax) || (ok && tokens[0].value <= 2 * p.seriesMax + 1e-9);
        return ok && inChart && plausible ? [] : ["AXIS_BAD"];
      }
      if (p.axis === "label") return isYear(t) || (/^\d{4}-\d{2}-\d{2}$/.test(t) && allowedDates(data).includes(t)) ? [] : ["AXIS_BAD"];
      return ["AXIS_BAD"];
    }
    case "cite": {
      if (p.key === "user-reference") return [];
      // v1.18 (finding N1): a fact's Sources row must show THAT fact's source; route/triage only their own sources
      if (own(facts, p.key)) { const f = facts[p.key]; return p.text === `${f.source}. ${f.limitation}` ? [] : ["CITE_UNKNOWN"]; }
      let t = String(p.text);
      for (const label of ["Sources: ", "Source: ", "Data: "]) if (t.startsWith(label)) { t = t.slice(label.length); break; }
      const allowed = data.citeTexts || [];
      const parts = t.split(" · ");
      if (Array.isArray(p.expectedParts) && !parts.every((x) => p.expectedParts.includes(x))) return ["CITE_UNKNOWN"];
      return parts.every((part) => allowed.includes(part)) ? [] : ["CITE_UNKNOWN"];
    }
    case "attr": {
      const owner = typeof p.owner === "string" ? p.owner : "";
      if (owner.startsWith("fact:")) {
        const id = owner.slice(5);
        if (!own(facts, id)) return ["ATTR_MISMATCH"];
        const f = facts[id];
        return p.text === `${f.type} · ${f.geography}, ${f.period} · ${f.source} · ${f.limitation}` ? [] : ["ATTR_MISMATCH"];
      }
      const { tokens, dates } = scan(p.text);
      const okNums = tokens.every((t) => t.valid && isYear(t.raw) && t.value > 0);
      const okDates = dates.every((d) => allowedDates(data).includes(d));
      return okNums && okDates ? [] : ["UNTYPED_ATTR"];
    }
    case "list_count":  // v1.18 (finding 6): a list shows exactly as many items as the sealed function returns
      return p.got === p.expected ? [] : ["LIST_COUNT_MISMATCH"];
    case "nested":  // v1.15 (finding 8): a typed element inside another typed element would never be checked itself
      return ["NESTED_TYPED"];
    default:
      return ["PIECE_UNKNOWN"];
  }
}

export function checkPieces(pieces, data = {}) {
  const failures = [];
  (Array.isArray(pieces) ? pieces : []).forEach((p, i) => { for (const code of checkOne(p, data || {})) failures.push({ code, i }); });
  return { ok: failures.length === 0, failures };
}
