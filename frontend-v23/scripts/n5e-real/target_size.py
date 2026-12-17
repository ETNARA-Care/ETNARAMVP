"""N5E · L5 — Reproduce las 3 incidencias de target-size de N5D (Central › Organizaciones): axe solo con la regla
target-size, en 5 tamaños, con la página arriba y desplazada hasta abajo (backend ficticio de N4).

  python3 scripts/n5e-real/target_size.py http://127.0.0.1:4185 > /tmp/n5e-ts/resultado.json
"""
import sys, json, re
URL_ = sys.argv[1]; sys.argv = ["x", "saltos", "/tmp/n5e-ts/o", URL_]
src = open(__import__("os").path.join(__import__("os").path.dirname(__import__("os").path.abspath(__file__)), "..", "n5d-capturas", "ejecutar.py")).read().rsplit("\n{\"medir\"", 1)[0]
g = {"__file__": "/home/claude/etnara-care/etnaramvp/frontend-v23/scripts/n5d-capturas/ejecutar.py", "__name__": "ej"}
exec(compile(src, "ejecutar.py", "exec"), g)
from playwright.sync_api import sync_playwright
AXE = open("/tmp/axe/package/axe.min.js").read()
out = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=g["CHROME"], args=["--no-sandbox"])
    for vp in ((320, 568), (375, 667), (390, 844), (768, 1024), (1280, 800)):
        ctx, pg, errs = g["opener"]("central", "/platform/organizations")(b, vp)
        pg.wait_for_timeout(800)
        res = []
        for label, scroll in (("arriba", "0"), ("abajo", "document.documentElement.scrollHeight")):
            pg.evaluate(f"window.scrollTo(0, {scroll})"); pg.wait_for_timeout(400)
            pg.add_script_tag(content=AXE)
            r = pg.evaluate("async () => (await axe.run(document, {runOnly: {type:'rule', values:['target-size']}})).violations.flatMap(v => v.nodes.map(n => ({html: n.html.slice(0,140), why: n.failureSummary.slice(0,260), rect: (()=>{const e=document.querySelector(n.target[0]); if(!e) return null; const r=e.getBoundingClientRect(); return [Math.round(r.top),Math.round(r.bottom),Math.round(r.width),Math.round(r.height)]})()})))")
            res.append({"posicion": label, "scrollY": pg.evaluate("scrollY"), "fallos": r})
        out[f"{vp[0]}"] = res
        ctx.close()
    b.close()
print(json.dumps(out, ensure_ascii=False, indent=1))
