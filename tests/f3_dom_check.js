// F3 typed-number check, run inside the rendered page (browser). Returns {ok, checked, failures}.
// Every digit in visible text must sit inside: [data-fact] (registry, calculated or SAMPLE number, with type + source),
// [data-axis] (chart axis / year label), [data-cite] (source citations), or [data-rule] (triage/route output).
// Tightened 15 Dec 2026 after the fresh reviewer's finding 3/4:
//  - rule text may only contain the numbers its own container lists in data-nums (the record's values + the rule
//    constants), not "any registry value or anything typed anywhere"; rule names R1..R7 are removed first;
//    thousands separators are read as one number (1,305 is 1305, not 1 and 305);
//  - a SAMPLE number must equal samples.json exactly (not a substring), and a [data-sample] box must be typed illustrative.
// Still NOT checked (known gaps, logged): the values of "calc:" numbers, and the text inside [data-cite].
(() => {
  const data = globalThis.__SOLARLOOP_DATA__;
  const facts = data.facts.facts;
  const need = ["value", "unit", "type", "geography", "period", "source", "transformation", "limitation"];
  const types = ["observed", "calculated", "assumed", "illustrative"];
  const failures = [];
  const samples = (data.samples && data.samples.samples) || [];
  const sampleVal = (id) => { const [sid, field] = id.slice(7).split("."); const s = samples.find((x) => x.id === sid); return s ? s.record[field] : undefined; };
  const numbersIn = (t) => (t.replace(/\bR[1-7]\b/g, " ").match(/-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+(?:\.\d+)?/g) || []).map((x) => Number(x.replace(/,/g, "")));
  let checked = 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.textContent;
    if (!/\d/.test(t)) continue;
    const p = n.parentElement;
    if (!p || p.closest("script,style,option,select,textarea")) continue;
    if (p.closest("[hidden]") || getComputedStyle(p).display === "none") continue;
    checked++;
    if (p.closest("[data-fact],[data-axis],[data-cite]")) continue;
    if (p.closest("[data-rule]")) {
      const box = p.closest("[data-nums]");
      if (!box || !box.closest("[data-rule]")) { failures.push(`rule text without a data-nums list: "${t.trim().slice(0, 80)}"`); continue; }
      const allowed = JSON.parse(box.getAttribute("data-nums"));
      const bad = numbersIn(t).filter((x) => !allowed.includes(x));
      if (bad.length) failures.push(`rule text has number(s) ${bad.join(",")} not in its record/constants: "${t.trim().slice(0, 80)}"`);
      continue;
    }
    failures.push(`untyped number: "${t.trim().slice(0, 80)}"`);
  }
  for (const b of document.querySelectorAll("[data-sample]"))
    if (b.getAttribute("data-type") !== "illustrative") failures.push("a [data-sample] box is not typed illustrative");
  for (const e of document.querySelectorAll("[data-fact]")) {
    const id = e.getAttribute("data-fact");
    if (id.startsWith("sample:")) {
      const v = sampleVal(id);
      if (!e.classList.contains("illustrative")) failures.push(`sample number without the illustrative type: ${id}`);
      if (v === undefined || e.textContent.trim() !== String(v)) failures.push(`sample number not equal to samples.json: ${id} shows "${e.textContent}"`);
      continue;
    }
    if (id.startsWith("calc:")) { if (!e.classList.contains("calculated") && !e.classList.contains("observed")) failures.push(`calc number without a type class: ${id}`); continue; }
    const f = facts[id];
    if (!f) { failures.push(`unknown fact id: ${id}`); continue; }
    for (const k of need) if (f[k] === undefined || f[k] === "") failures.push(`fact ${id} missing ${k}`);
    if (!types.includes(f.type)) failures.push(`fact ${id} has bad type ${f.type}`);
  }
  return { ok: failures.length === 0, checked, failures };
})();
