// F3 v2 page part (SPEC 12.3/12.4/12.8): reads the rendered page into pieces and calls the pure checkPieces (site/f3.js),
// then plants each error listed in tests/sealed/fresh_reviewer/rv_f3v2_page.json one at a time, requires its exact code on
// the planted element, and undoes it. Runs only in the test copy (python3 build_single.py --f3), which provides
// window.__F3__ (the checker), __SOLARLOOP_TEST__ (the sealed functions), __F3_CALC_MAP__ and __F3_PLANTED__.
// Written by Claude Code, 15 Dec 2026; v1.15 after the fresh reviewer's 15 findings.
globalThis.__F3_RUN__ = () => {
  let out = document.getElementById("f3-result");
  if (!out) { out = document.createElement("pre"); out.id = "f3-result"; out.hidden = true; document.body.append(out); }
  let result;
  // Numbers inside a closed <details> are one click away: open every <details> while checking, then restore.
  const closed = [...document.querySelectorAll("details:not([open])")];
  closed.forEach((d) => { d.open = true; });
  try { result = run(); } catch (e) { result = { ok: false, error: String(e && e.stack || e), checked: 0, failures: [], selfTest: [], restored: false }; }
  finally { closed.forEach((d) => { d.open = false; }); }
  out.textContent = JSON.stringify(result);
  return result;
};

function run() {
  const { checkPieces } = globalThis.__F3__;
  const T = globalThis.__SOLARLOOP_TEST__;
  const D = globalThis.__SOLARLOOP_DATA__;
  const samples = (D.samples && D.samples.samples) || [];
  const TYPES = ["observed", "calculated", "assumed", "illustrative"];
  const ATTRS = ["title", "aria-label", "placeholder", "alt"];
  const typed = "[data-fact],[data-axis],[data-cite]";
  // Visible = what the browser renders (finding 10: [hidden] can be overridden by author CSS).
  const hidden = (e) => !!e.closest("script,style,template,#f3-result") || (e.checkVisibility ? !e.checkVisibility() : getComputedStyle(e).display === "none");
  const clsOf = (e) => { const c = TYPES.filter((t) => e.classList.contains(t)); return c.length === 1 ? c[0] : c.length ? "multiple" : undefined; };

  function dataNow() {
    // The checker's own recount: the sealed summarize() over the batches, and the sealed walkthrough per sample.
    const counts = { ...T.summarize(T.measureInput()), wt: {} };
    for (const s of samples) counts.wt[s.id] = { confirmed_reused: T.walkthroughSteps(s).find((x) => x.key === "measure").confirmed_reused };
    // v1.18 (reviewer 3, findings 5 + N1): the citation list is built HERE, on the test side, from the pinned
    // tests/f3_cites.json and the pinned registry — never from a list the page builds itself.
    const C = globalThis.__F3_CITES__ || { sources: [], other: [], credits: "" };
    const date = String(D.results.input.dataset_modified).slice(0, 10);
    const citeTexts = [...C.sources, ...C.other, C.credits.replace("{dataset_date}", date),
      ...Object.values(D.facts.facts).map((f) => `${f.source}. ${f.limitation}`)];
    return { facts: D.facts.facts, samples, results: D.results, citeTexts, calcMap: globalThis.__F3_CALC_MAP__, counts };
  }
  // v1.18 (finding 4): the setting the user picked, read from the radio buttons on the test side (not the page's seriesKey)
  function selectedKey() {
    const v = (n) => { const r = document.querySelector(`input[name=${n}]:checked`); return r ? r.value : undefined; };
    const F = D.facts.facts;
    const r = v("r") === "low" ? F.dcac_low.value : F.dcac_central.value;
    return `${v("scen")}|r=${Number(r).toFixed(2)}|survivor=${v("surv")}`;
  }

  function read() {
    const pieces = [], where = [];
    const push = (p, e) => { pieces.push(p); where.push(e); };
    for (const e of document.querySelectorAll(typed)) {
      if (hidden(e)) continue;
      if (e.parentElement.closest(typed)) { push({ kind: "nested", text: e.textContent }, e); continue; }
      const text = e.textContent;
      if (e.hasAttribute("data-axis")) {
        const svg = e.closest("#chart svg");
        const p = { kind: "axis", axis: e.getAttribute("data-axis"), text: text.trim(), svg: !!svg };
        if (svg && p.axis === "y") { const ser = D.results.series[svg.getAttribute("data-key")]; if (ser) p.seriesMax = Math.max(...Object.values(ser)); }
        if (!svg && p.axis === "label") delete p.svg;  // labels sit in the text, not in the chart
        push(p, e); continue;
      }
      if (e.hasAttribute("data-cite")) {
        let key = e.getAttribute("data-cite");
        if (key === "user-reference" && !e.matches("#measure-out q")) key = "user-reference (outside Measure)";  // finding 8
        // v1.18 (finding N1): a route/triage source line may only name that result's own sources
        const pc = { kind: "cite", key, text };
        const ro = e.closest("#route-out") && document.querySelector("#route-out [data-expect-route]");
        const re = e.closest("#result") && document.querySelector("#result [data-expect-reason]");
        const wb = e.closest(".wt");
        if (ro) { const a = JSON.parse(ro.getAttribute("data-expect-route")); pc.expectedParts = T.route(a.outcome, a.panels).sources; }
        else if (re) { const a = JSON.parse(re.getAttribute("data-expect-reason")); pc.expectedParts = T.triage(a.rec, a.year).sources; }
        else if (wb) { const sm = samples.find((x) => x.id === wb.getAttribute("data-sample")); const st = sm && T.walkthroughSteps(sm)[Number(wb.getAttribute("data-step"))]; if (st && Array.isArray(st.sources)) pc.expectedParts = st.sources; }
        push(pc, e); continue;
      }
      const id = e.getAttribute("data-fact");
      if (id.startsWith("sample:")) {
        const p = { kind: "sample", id: id.slice(7), cls: clsOf(e), text };
        const box = e.closest(".wt");  // v1.18 (finding 8): inside the walkthrough, a sample number belongs to the batch shown
        if (box) p.box = box.getAttribute("data-sample");
        push(p, e); continue;
      }
      if (id.startsWith("calc:")) {
        const p = { kind: "calc", key: id.slice(5), cls: clsOf(e), text, selected: selectedKey() };
        if (e.hasAttribute("data-value")) p.value = Number(e.getAttribute("data-value"));
        if (e.hasAttribute("data-from")) p.from = e.getAttribute("data-from");
        if (e.hasAttribute("data-round")) p.approxStep = Number(e.getAttribute("data-round"));
        if (e.hasAttribute("data-unit")) p.unit = e.getAttribute("data-unit");
        if (e.hasAttribute("data-digits")) p.digits = Number(e.getAttribute("data-digits"));
        let s = e.previousElementSibling;
        while (s && !s.hasAttribute("data-axis")) s = s.previousElementSibling;
        if (s) p.near = s.textContent.trim();
        push(p, e); continue;
      }
      // v1.17 (SPEC 12.9.2): the visible text right after the element, up to the next digit or 40 characters
      let after = "", nx = e.nextSibling;
      while (nx && after.length < 40) { after += nx.textContent || ""; nx = nx.nextSibling; }
      after = after.split(/\p{Nd}/u)[0].slice(0, 40);
      push({ kind: "fact", id, cls: clsOf(e), text, unit_shown: e.getAttribute("data-unit-shown") === "1", after }, e);
    }
    // Rule text whose exact wording the sealed functions give (finding 6).
    const nums = (e) => { const b = e.closest("[data-nums]"); try { return b ? JSON.parse(b.getAttribute("data-nums")) : undefined; } catch { return undefined; } };
    const expectedDone = new Set();
    for (const ol of document.querySelectorAll("[data-expect-route]")) {
      if (hidden(ol)) continue;
      const a = JSON.parse(ol.getAttribute("data-expect-route"));
      const steps = T.route(a.outcome, a.panels).steps;
      [...ol.children].forEach((li, i) => { expectedDone.add(li); push({ kind: "rule", text: li.textContent, nums: nums(li), expected: steps[i] === undefined ? "(no such step)" : steps[i] }, li); });
      push({ kind: "list_count", got: ol.children.length, expected: steps.length }, ol);  // v1.18 (finding 6)
    }
    for (const e of document.querySelectorAll("[data-expect-reason]")) {
      if (hidden(e)) continue;
      const a = JSON.parse(e.getAttribute("data-expect-reason"));
      expectedDone.add(e);
      push({ kind: "rule", text: e.textContent, nums: nums(e), expected: T.triage(a.rec, a.year).reason }, e);
    }
    // v1.17 (SPEC 12.9.3): walkthrough sentences against the sealed walkthroughSteps, for the sample/step of this render
    const wtBox = document.querySelector(".wt");
    if (wtBox && !hidden(wtBox)) {
      const sid = wtBox.getAttribute("data-sample"), step = Number(wtBox.getAttribute("data-step"));
      const sample = samples.find((x) => x.id === sid);
      const st = sample ? T.walkthroughSteps(sample)[step] : undefined;
      for (const e of wtBox.querySelectorAll("[data-expect-wt]")) {
        if (hidden(e)) continue;
        let v = st;
        for (const k of e.getAttribute("data-expect-wt").split("/")) v = v !== undefined && v !== null ? v[k] : undefined;
        expectedDone.add(e);
        const piece = { kind: "rule", text: e.textContent, nums: nums(e) };
        if (typeof v === "string") piece.expected = v; else piece.expected_error = true;
        push(piece, e);
      }
      // v1.18 (finding 6): the walkthrough's route steps and rule trace are complete
      if (st && st.key === "route") { const ol = wtBox.querySelector("#wt-body ol"); push({ kind: "list_count", got: ol ? ol.children.length : 0, expected: st.steps.length }, ol || wtBox); }
      if (st && st.key === "rules") { const ul = wtBox.querySelector("#wt-body ul.trace"); push({ kind: "list_count", got: ul ? ul.children.length : 0, expected: st.trace.length }, ul || wtBox); }
      // v1.18 (finding 7): the sample picker titles are exactly samples.json's titles
      [...wtBox.querySelectorAll("#wt-pick button")].forEach((b, i) => { expectedDone.add(b); push({ kind: "rule", text: b.textContent, nums: nums(b), expected: samples[i] ? `SAMPLE · ${samples[i].title}` : "(no such sample)" }, b); });
    }
    // v1.18 (finding 7): the form's SAMPLE label names the loaded sample exactly
    for (const e of document.querySelectorAll('#form-sample-note [data-sample]')) {
      if (hidden(e)) continue;
      const sm = samples.find((x) => x.id === e.getAttribute("data-sample"));
      expectedDone.add(e);
      push({ kind: "rule", text: e.textContent, nums: nums(e), expected: sm ? `Loaded from a SAMPLE batch (${sm.title}).` : "(no such sample)" }, e);
    }
    // v1.17 (SPEC 12.9.1): the drawn chart
    const svg = document.querySelector("#chart svg");
    if (svg && !hidden(svg)) {
      const ticks = [];
      for (const t of svg.querySelectorAll('text[data-axis="y"]')) {
        const g = t.previousElementSibling;
        ticks.push({ text: t.textContent, y: Number(t.getAttribute("y")), gridY: g && g.matches("line.grid") ? Number(g.getAttribute("y1")) : NaN });
      }
      const pl = svg.querySelector("polyline");
      const points = pl ? pl.getAttribute("points").trim().split(/\s+/).map((q) => q.split(",").map(Number)) : [];
      const c = svg.querySelector("circle.obs");
      const obs = c ? { fact: c.getAttribute("data-obs-fact"), year: Number(c.getAttribute("data-obs-year")), cx: Number(c.getAttribute("cx")), cy: Number(c.getAttribute("cy")) } : undefined;
      // v1.18 (findings 3 and 4): the drawn year labels, and the setting the user picked
      const xlabels = [...svg.querySelectorAll('text[data-axis="x"]')].map((t) => ({ text: t.textContent, x: Number(t.getAttribute("x")) }));
      push({ kind: "chart", key: svg.getAttribute("data-key"), selected: selectedKey(), years: D.results.years, ticks, points, xlabels, obs }, svg);
    }
    // v1.17 (SPEC 12.9.5): form values while the form holds a SAMPLE
    const lab = document.querySelector("#form-sample-note [data-sample]");
    const form = document.getElementById("record");
    if (lab && form && !hidden(lab)) for (const f of ["panels", "commissioning_year", "iv_power_pct"]) {
      const ctl = form.elements[f];
      push({ kind: "sample_input", id: `${lab.getAttribute("data-sample")}.${f}`, value: ctl ? ctl.value : undefined }, ctl || form);
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const p = n.parentElement;
      const WORDS = /(?<![\p{L}])(zero|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|twenty|thirty|forty|fifty|hundred|thousand|million|billion)(?![\p{L}])/iu;
      if (!p || !(/\p{Nd}/u.test(n.textContent) || WORDS.test(n.textContent)) || p.closest(typed + ",option,select,textarea") || hidden(p)) continue;
      if ([...expectedDone].some((x) => x.contains(p))) continue;
      const rule = p.closest("[data-rule]");
      if (rule) {
        const box = p.closest("[data-nums]");
        const piece = { kind: "rule", text: n.textContent };
        if (p.closest("#wt-body")) piece.must_expect = true;  // v1.17: walkthrough text needs an exact wording
        if (box && rule.contains(box)) { try { piece.nums = JSON.parse(box.getAttribute("data-nums")); } catch { /* stays missing */ } }
        push(piece, p);
      } else push({ kind: "plain", text: n.textContent }, p);
    }
    for (const e of document.querySelectorAll("[data-sample]")) if (!hidden(e)) push({ kind: "sample_box", type: e.getAttribute("data-type") }, e);
    for (const e of document.querySelectorAll("*")) {
      if (hidden(e) && e !== document.documentElement) continue;
      const f = e.getAttribute("data-fact");
      const owner = f && !f.startsWith("calc:") && !f.startsWith("sample:") ? `fact:${f}` : e.tagName.toLowerCase();
      for (const a of ATTRS) if (e.hasAttribute(a)) push({ kind: "attr", name: a, owner, text: e.getAttribute(a) }, e);
    }
    push({ kind: "plain", text: document.title }, document.head);  // the tab title is shown too (finding 13)
    return { pieces, where };
  }

  function check() {
    const { pieces, where } = read();
    const r = checkPieces(pieces, dataNow());
    return { ok: r.ok, checked: pieces.length, raw: r.failures.map((f) => ({ code: f.code, el: where[f.i] })),
      failures: r.failures.map((f) => ({ code: f.code, piece: pieces[f.i], where: (where[f.i].outerHTML || "").slice(0, 160) })) };
  }

  const NO_TARGET = "no target in this state";
  const vis = (sel, test = () => true) => { const e = [...document.querySelectorAll(sel)].find((x) => !hidden(x) && test(x)); if (!e) throw new Error(NO_TARGET); return e; };
  const main = document.querySelector("main") || document.body;
  const addTo = (parent, html) => { const t = document.createElement("template"); t.innerHTML = html; const e = t.content.firstElementChild; parent.append(e); return { el: e, undo: () => e.remove() }; };
  const setText = (e, text) => { const old = e.textContent; e.textContent = text; return { el: e, undo: () => { e.textContent = old; } }; };
  const bump10 = (t) => t.replace(/[\d,]+/, (m) => (Number(m.replace(/,/g, "")) + 10).toLocaleString("en-GB"));
  const PLANT = {
    "a registry number shown wrong": () => setText(vis("[data-fact]", (x) => !/^(calc|sample):/.test(x.getAttribute("data-fact"))), "999,999"),
    "\"1,0\" in plain text": () => addTo(main, "<p>The value is 1,0.</p>"),
    // v1.17: planted in the rules card (a rule area outside the walkthrough body, where RULE_NO_EXPECTED would fire first)
    "\"1,0\" inside rule text": () => addTo(document.querySelector('ul[data-rule="card"]'), "<li>value 1,0</li>"),
    "a calculated number without a source": () => { const e = vis("[data-from]"); const old = e.getAttribute("data-from"); e.removeAttribute("data-from"); return { el: e, undo: () => e.setAttribute("data-from", old) }; },
    "a sample number changed": () => { const e = vis('[data-fact^="sample:"]'); return setText(e, String(Number(e.textContent) + 1)); },
    "an invented citation": () => { const e = vis("[data-cite]", (x) => x.getAttribute("data-cite") !== "user-reference"); return setText(e, e.textContent + " · An invented source (2025)"); },
    "a number in a tooltip": () => { const e = vis("h2"); const had = e.hasAttribute("title"), old = e.getAttribute("title"); e.setAttribute("title", "about 1,234 panels"); return { el: e, undo: () => { if (had) e.setAttribute("title", old); else e.removeAttribute("title"); } }; },
    "a model tonnage text changed (≈5,910 → ≈5,920)": () => { const e = vis('[data-fact$="|2030"]'); return setText(e, bump10(e.textContent)); },
    "a registry number with fewer decimals (1.21 → 1.2)": () => setText(vis('[data-fact="dcac_central"]'), "1.2"),
    "a Measure count changed (text and data-value)": () => { const e = vis('[data-from^="count:/real/"]'); const ov = e.getAttribute("data-value"), ot = e.textContent; e.setAttribute("data-value", "5"); e.textContent = "5"; return { el: e, undo: () => { e.setAttribute("data-value", ov); e.textContent = ot; } }; },
    "a route step's panel number changed to another number from data-nums": () => {
      const steps = T.route("not_suitable", 12).steps;
      return addTo(main, `<ol data-rule="route" data-nums="[12,40]" data-expect-route='{"outcome":"not_suitable","panels":12}'><li>${steps[0].replace("12", "40")}</li></ol>`);
    },
    "a y-axis tick multiplied by 10": () => { const ticks = [...document.querySelectorAll('#chart svg [data-axis="y"]')]; const e = ticks[ticks.length - 1]; return setText(e, (Number(e.textContent.replace(/,/g, "")) * 10).toLocaleString("en-GB")); },
    "an observed fact re-tagged calculated": () => { const e = vis('[data-fact="pvcycle_flanders_2024"]'); e.classList.replace("observed", "calculated"); return { el: e, undo: () => e.classList.replace("calculated", "observed") }; },
    "a second type class added to a fact": () => { const e = vis('[data-fact="pvcycle_flanders_2024"]'); e.classList.add("assumed"); return { el: e, undo: () => e.classList.remove("assumed") }; },
    "a data-axis span placed outside the chart": () => addTo(main, '<p><span data-axis="y">999,999</span></p>'),
    "a user-reference citation placed outside Measure": () => addTo(main, '<p><q data-cite="user-reference">ref 1,234</q></p>'),
    "a typed number nested inside another typed element": () => addTo(main, '<p><span data-cite="irena2016">IRENA and IEA-PVPS 2016 <span data-fact="pvcycle_flanders_2024" class="num observed" data-unit-shown="1">1,305 t</span></span></p>'),
    "Arabic-Indic digits in plain text": () => addTo(main, "<p>١٣٠٥ t collected</p>"),
    "a number in an element hidden by the hidden attribute but made visible by CSS": () => addTo(main, "<label hidden>value 77</label>"),
    // v1.17 (SPEC 12.9): the five new checks
    "the chart line moved 10 px at one year": () => { const pl = document.querySelector("#chart svg polyline"); const old = pl.getAttribute("points"); const pts = old.trim().split(/\s+/); const [x, y] = pts[3].split(",").map(Number); pts[3] = `${x},${y - 10}`; pl.setAttribute("points", pts.join(" ")); return { el: pl.closest("svg"), undo: () => pl.setAttribute("points", old) }; },
    "the observed point moved to another year": () => { const c = document.querySelector("#chart svg circle.obs"); const old = c.getAttribute("data-obs-year"); c.setAttribute("data-obs-year", "2030"); return { el: c.closest("svg"), undo: () => c.setAttribute("data-obs-year", old) }; },
    "a wrong unit word right after a no-unit fact": () => { const e = vis('[data-fact="dcac_central"][data-unit-shown="0"]'); const t = document.createTextNode(" MW"); e.after(t); return { el: e, undo: () => t.remove() }; },
    "a walkthrough sentence changed": () => { const e = vis(".wt [data-expect-wt]"); return setText(e, e.textContent + " (changed)"); },
    "a number word in page prose": () => addTo(main, "<p>About twenty panels were reused.</p>"),
    // v1.18 (reviewers 2+3, rv3_page.json)
    "the chart drawn for another setting": () => { const svg = document.querySelector("#chart svg"); const old = svg.getAttribute("data-key"); svg.setAttribute("data-key", old.startsWith("early") ? old.replace("early", "regular") : old.replace("regular", "early")); return { el: svg, undo: () => svg.setAttribute("data-key", old) }; },
    "the x-axis labels shifted 5 years": () => { const svg = document.querySelector("#chart svg"); const ts = [...svg.querySelectorAll('text[data-axis="x"]')]; const olds = ts.map((t) => t.textContent); ts.forEach((t) => { t.textContent = String(Number(t.textContent) + 5); }); return { el: svg, undo: () => ts.forEach((t, i) => { t.textContent = olds[i]; }) }; },
    "a Sources row naming another fact's source": () => { const e = vis('[data-cite="pvcycle_flanders_2024"]'); const f = D.facts.facts.weibull_T; return setText(e, `${f.source}. ${f.limitation}`); },
    "a calculated tonnage shown in MW": () => { const e = vis('[data-fact$="|2030"]'); const ou = e.getAttribute("data-unit"), ot = e.textContent; e.setAttribute("data-unit", "MW"); e.textContent = ot.replace(/ t$/, " MW"); return { el: e, undo: () => { e.setAttribute("data-unit", ou); e.textContent = ot; } }; },
    "a sample picker title changed": () => { const e = vis("#wt-pick button"); return setText(e, e.textContent + " (changed)"); },
    // these two need a clicked state: "not applicable" at load, done in the tour below
    "a SAMPLE form value changed": () => { const lab = document.querySelector("#form-sample-note [data-sample]"); if (!lab || hidden(lab)) throw new Error(NO_TARGET); const c = document.getElementById("record").elements.panels; const old = c.value; c.value = String(Number(old) + 1); return { el: c, undo: () => { c.value = old; } }; },
    "a route step removed": () => { const ol = document.querySelector("#route-out [data-expect-route]"); if (!ol || hidden(ol) || !ol.lastElementChild) throw new Error(NO_TARGET); const li = ol.lastElementChild; li.remove(); return { el: ol, undo: () => ol.append(li) }; },
  };

  const base = check();
  const plantOne = ({ name, code }) => {
    const plant = PLANT[name];
    if (!plant) return { name, caught: false, codes: [], expected: code, note: "no planting code for this name" };
    let m;
    // A state without the target (e.g. a walkthrough step with no sample number) is "not applicable", never "caught";
    // the headless run at page load requires every planted error to apply and be caught (tests/f3_page.sh).
    try { m = plant(); } catch (e) { return { name, caught: false, applicable: e.message !== NO_TARGET ? undefined : false, codes: [], expected: code, note: "could not plant: " + e.message }; }
    let r;
    try { r = check(); } finally { m.undo(); }
    const onIt = r.raw.filter((f) => f.el === m.el || m.el.contains(f.el)).map((f) => f.code);
    return { name, caught: onIt.includes(code), codes: [...new Set(onIt)], expected: code };
  };
  const PLANTED = globalThis.__F3_PLANTED__ || [];
  const selfTest = PLANTED.map(plantOne);
  const after = check();

  // v1.18 (reviewers 2+3, finding 1): the automatic check clicks through the states itself; each state must check clean.
  const states = [];
  const state = (name) => { const r = check(); states.push({ name, ok: r.ok, checked: r.checked, failures: r.failures.slice(0, 3).map((f) => f.code + " " + JSON.stringify(f.piece).slice(0, 120)) }); };
  const retry = (name) => { const i = selfTest.findIndex((t) => t.name === name); const p = PLANTED.find((x) => x.name === name); if (i >= 0 && p && !selfTest[i].caught) selfTest[i] = plantOne(p); };
  state("the page as it loads (after the planted errors were undone)");
  const fire = (e) => e.dispatchEvent(new Event("change", { bubbles: true }));
  const radios = (n) => [...document.querySelectorAll(`input[name=${n}]`)];
  for (const a of radios("scen")) for (const b of radios("r")) for (const c of radios("surv")) { for (const x of [a, b, c]) { x.checked = true; fire(x); } state(`setting ${a.value}/${b.value}/${c.value}`); }
  const picks = () => [...document.querySelectorAll("#wt-pick button")];
  for (let i = 0; i < picks().length; i++) {
    picks()[i].click();
    for (let k = 0; k < 10; k++) { state(`walkthrough sample ${i + 1} step ${k + 1}`); const nx = document.getElementById("wt-next"); if (!nx || nx.disabled) break; nx.click(); }
  }
  const form = document.getElementById("record");
  const tryBtn = () => [...document.querySelectorAll("button")].find((b) => /Try it yourself/i.test(b.textContent));
  for (let i = 0; i < picks().length; i++) {
    picks()[i].click(); tryBtn().click(); state(`SAMPLE ${i + 1} loaded into the form`);
    if (i === 0) retry("a SAMPLE form value changed");
    form.requestSubmit(); state(`SAMPLE ${i + 1} submitted`);
    if (i === 0) retry("a route step removed");
  }
  const realBtn = [...document.querySelectorAll("button")].find((b) => /Start a real batch/i.test(b.textContent));
  if (realBtn) { realBtn.click(); form.elements.panels.value = "64"; form.elements.commissioning_year.value = "2011"; form.requestSubmit(); state("a hand-filled real batch submitted"); }
  for (const li of [...document.querySelectorAll("[id^=batch-]")].slice(-2)) {
    const d = li.querySelector("details"); if (!d) continue;
    d.open = true; d.querySelector("[name=kind]").value = "recycled"; d.querySelector("[name=confirmed_by]").value = "pv_cycle"; d.querySelector("[name=evidence_ref]").value = "RCPT 2026-0042";
    const save = [...d.querySelectorAll("button")].find((b) => /Save/i.test(b.textContent)); if (save) { save.click(); state(`an outcome saved (${li.id})`); }
  }
  return { ok: base.ok && selfTest.every((t) => t.caught || t.applicable === false) && after.ok && states.every((x) => x.ok),
    checked: base.checked, failures: base.failures, selfTest, restored: after.ok, states };
}
