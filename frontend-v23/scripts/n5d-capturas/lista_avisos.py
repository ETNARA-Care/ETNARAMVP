import sys, re, json, copy
sys.argv = ["x", "saltos", "/tmp/n5d-lista", sys.argv[1]]
import importlib.util
spec = importlib.util.spec_from_file_location("ej", __import__("os").path.join(__import__("os").path.dirname(__import__("os").path.abspath(__file__)), "ejecutar.py"))
# avoid running main dispatch: load source without last line
src = open(spec.origin).read().rsplit("\n{\"medir\"", 1)[0]
g = {"__file__": spec.origin, "__name__": "ej"}
exec(compile(src, spec.origin, "exec"), g)
opener, n3, CHROME = g["opener"], g["n3"], g["CHROME"]
from playwright.sync_api import sync_playwright
base = g["care_notifs"] if "care_notifs" in g else None
items = []
for i in range(14):
    it = copy.deepcopy(n3.care_notifs()["items"][i % 2]); it["id"] = f"m{i}"; it["summary"] = f"Aviso número {i}"; it["readAt"] = None if i%2==0 else it["readAt"]
    items.append(it)
many = {"notifs": {"items": items, "nextCursor": None}}
VIS = """() => { const a = document.activeElement; const sc = a.closest('.overflow-y-auto'); const r = a.getBoundingClientRect(); const s = sc.getBoundingClientRect();
 return {t: a.textContent.trim().slice(0,20), top: Math.round(r.top - s.top), bottom: Math.round(s.bottom - r.bottom), scroll: sc.scrollTop}; }"""
out = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    for kind, url, vp in (("org", "/agency/network", (390, 700)), ("org", "/agency/network", (1280, 800)), ("family", "/family/today", (390, 700))):
        ctx, pg, errs = opener(kind, url, many)(b, vp)
        bell = pg.get_by_role("button", name=re.compile("^Notificaciones")).first
        bell.focus(); pg.keyboard.press("Enter"); pg.wait_for_timeout(300)
        rows = []
        for i in range(16):
            pg.keyboard.press("Tab"); pg.wait_for_timeout(60)
            if pg.evaluate("!!document.activeElement.closest('.overflow-y-auto')"):
                rows.append(pg.evaluate(VIS))
        out[f"{kind}{vp[0]}"] = [r for r in rows if r["top"] < 0 or r["bottom"] < 0] or ("all visible", len(rows))
        # Marcar todas
        ctx.close(); continue
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200); bell.click(); pg.wait_for_timeout(300)
        mk = pg.get_by_role("button", name="Marcar todas")
        if mk.count():
            mk.focus(); pg.keyboard.press("Enter"); pg.wait_for_timeout(500)
            out[f"{kind}{vp[0]}_markall"] = pg.evaluate("() => ({role: document.activeElement.getAttribute('role'), inPanel: !!document.activeElement.closest('[role=dialog]'), stillMark: !!document.querySelector('button') && [...document.querySelectorAll('button')].some(b=>b.textContent.includes('Marcar todas'))})")
        ctx.close()
    b.close()
print(json.dumps(out, ensure_ascii=False, indent=1))
