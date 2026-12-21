"""Build dist/solarloop.html: one self-contained file (CSS, JS and data inlined) that opens with no server.

Written by Claude Code, 14 Dec 2026; module scopes + syntax check added 15 Dec 2026 (fresh reviewer, finding 1:
joining the modules into one scope let a name defined in two modules kill the page while check.sh passed).
Each ES module becomes its own function scope that returns its exports; the imports become destructuring.
Fails loudly if the wiring it rewrites ever changes, or if node can't parse the result.
"""
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE = ROOT / "site"
IMPORT = re.compile(r'^import \{ ([^}]+) \} from "\./([a-z]+)\.js";\n', flags=re.M)
EXPORT = re.compile(r"^export (?:const|class|function) ([A-Za-z_$][\w$]*)", flags=re.M)
MODULES = ["triage", "outcome", "walkthrough", "app"]  # dependency order


def as_scope(name, src):
    """An ES module -> `const __mod_<name> = (() => { <body>; return { exports }; })();`."""
    deps = []
    for names, dep in IMPORT.findall(src):
        if dep not in MODULES[: MODULES.index(name)]:
            raise SystemExit(f"{name}.js imports {dep}.js, which isn't built before it; update build_single.py")
        deps.append(f"const {{ {names} }} = __mod_{dep};")
    body = IMPORT.sub("", src)
    exports = EXPORT.findall(body)
    body = re.sub(r"^export (const|class|function) ", r"\1 ", body, flags=re.M)
    if re.search(r"^\s*(import|export)\b", body, flags=re.M):
        raise SystemExit(f"unexpected import/export left in {name}.js")
    return (f"const __mod_{name} = (() => {{\n" + "\n".join(deps) + "\n" + body
            + f"\nreturn {{ {', '.join(exports)} }};\n}})();\n")


def node_check(js):
    """Refuse to write a page whose script doesn't parse."""
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, dir=os.environ.get("TMPDIR")) as f:
        f.write(js)
    try:
        r = subprocess.run(["node", "--check", f.name], capture_output=True, text=True)
    finally:
        os.unlink(f.name)
    if r.returncode != 0:
        raise SystemExit("the bundled script does not parse:\n" + r.stderr[:800])


def main():
    html = (SITE / "index.html").read_text()
    css = (SITE / "style.css").read_text()
    code = "".join(as_scope(m, (SITE / f"{m}.js").read_text()) for m in MODULES)
    data = {"facts": json.loads((SITE / "data/facts.json").read_text()),
            "results": json.loads((SITE / "data/results.json").read_text()),
            "samples": json.loads((SITE / "data/samples.json").read_text())}
    blob = json.dumps(data, separators=(",", ":")).replace("</", "<\\/")
    js = "(() => {\n" + code + "})();"
    node_check(js)
    if "</script" in js:
        raise SystemExit("a module contains '</script'; it would end the inline script early")
    script = "<script>window.__SOLARLOOP_DATA__ = " + blob + ";</script>\n<script>" + js + "</script>"
    link = '<link rel="stylesheet" href="style.css">'
    tag = '<script type="module" src="app.js"></script>'
    if link not in html or tag not in html:
        raise SystemExit("index.html wiring changed; update build_single.py")
    html = html.replace(link, "<style>\n" + css + "\n</style>").replace(tag, script)
    (ROOT / "dist").mkdir(exist_ok=True)
    (ROOT / "dist/solarloop.html").write_text(html)
    print("wrote dist/solarloop.html", len(html), "bytes; bundle parses (node --check)")
    if "--f3" in sys.argv:
        # A test copy for the F3 v2 page check (SPEC 12.4): the same page + the pure checker + the page part, which
        # writes its result into <pre id="f3-result"> after the page has rendered. Never shipped.
        f3 = as_scope("f3", (SITE / "f3.js").read_text())
        page_part = (ROOT / "tests/f3_page.js").read_text()
        calc_map = json.loads((ROOT / "tests/f3_calc_map.json").read_text())["entries"]
        planted = (json.loads((ROOT / "tests/sealed/fresh_reviewer/rv_f3v2_page.json").read_text())["planted"]
                   + json.loads((ROOT / "tests/f3_gaps_planted.json").read_text())["planted"]
                   + json.loads((ROOT / "tests/sealed/fresh_reviewer/rv3_page.json").read_text())["planted"])
        cites = json.loads((ROOT / "tests/f3_cites.json").read_text())
        conf = ("window.__F3_CALC_MAP__ = " + json.dumps(calc_map, ensure_ascii=False) + ";\nwindow.__F3_PLANTED__ = "
                + json.dumps(planted, ensure_ascii=False) + ";\nwindow.__F3_CITES__ = " + json.dumps(cites, ensure_ascii=False) + ";\n")
        extra = ("(() => {\n" + f3 + "window.__F3__ = __mod_f3;\n})();\n" + conf + page_part
                 + '\nwindow.addEventListener("load", () => setTimeout(() => globalThis.__F3_RUN__(), 300));\n')
        node_check(extra)
        # The sealed functions, reachable from the test copy only, so the check can recount and re-derive rule text.
        hook = ("globalThis.__SOLARLOOP_TEST__ = { summarize: __mod_outcome.summarize, walkthroughSteps: __mod_walkthrough.walkthroughSteps, "
                "measureInput: __mod_app.measureInput, route: __mod_triage.route, triage: __mod_triage.triage };\n")
        test_js = "(() => {\n" + code + hook + "})();"
        node_check(test_js)
        if "</script" in extra or "</script" in test_js or "</body>" not in html or js not in html:
            raise SystemExit("cannot add the F3 check script safely")
        test_html = html.replace(js, test_js).replace("</body>", "<script>" + extra + "</script>\n</body>")
        (ROOT / "dist/solarloop_f3check.html").write_text(test_html)
        print("wrote dist/solarloop_f3check.html (test copy with the F3 v2 check)")


if __name__ == "__main__":
    sys.exit(main())
