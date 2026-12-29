"""
N5P · pruebas en navegador con datos FICTICIOS (N5P_FICTICIO; backends simulados fuera de src/).

  python3 ejecutar.py interaccion   <salida> <url>
  python3 ejecutar.py accesibilidad <salida> <url> <axe.js>

Central: el backend ficticio de N4 con N5B_PAGED=1 y {"n5p": True} (reportes solo por fecha, como la 216) o sin él (antes).
Organización: el de N5C (oferta retenida por reportes).
"""
import importlib.util
import json
import os
import re
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).parent
os.environ["N5B_PAGED"] = "1"
MODE, OUT, BASE = sys.argv[1], Path(sys.argv[2]), sys.argv[3]
AXE = sys.argv[4] if len(sys.argv) > 4 else "/tmp/axe/package/axe.min.js"
OUT.mkdir(parents=True, exist_ok=True)


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


central = load("n4_fake_backend", HERE.parent / "n4-capturas" / "fake_backend.py")
sys.path.insert(0, str(HERE.parent / "n5c-capturas"))
org = load("n5c_fake_backend", HERE.parent / "n5c-capturas" / "fake_backend_n5c.py")
CHROME = "/usr/bin/google-chrome"
MOBILE, DESKTOP = (390, 844), (1280, 800)
TIME = re.compile(r"\b\d{1,2}:\d{2}\s?(a\.|p\.)", re.I)


def open_with(browser, be, token, url, viewport):
    ctx = browser.new_context(viewport={"width": viewport[0], "height": viewport[1]}, device_scale_factor=1, service_workers="block",
                              locale="es-PR", timezone_id="America/Puerto_Rico", is_mobile=viewport[0] < 700, has_touch=viewport[0] < 1000)
    ctx.add_init_script(f"sessionStorage.setItem('etnara.session.token', '{token}'); try {{ localStorage.setItem('etnara.lang', 'es'); }} catch (e) {{}}")
    page = ctx.new_page(); errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "capturas.invalid" not in m.text and "Failed to load resource" not in m.text else None)
    page.route("https://api.capturas.invalid/**", be.handle)
    page.goto(BASE + url); page.wait_for_load_state("networkidle")
    return ctx, page, errors


def reports(browser, n5p, viewport=MOBILE):
    be = central.Backend({"n5p": True} if n5p else {})
    return open_with(browser, be, central.TOKEN, "/platform/network/reportes", viewport) + (be,)


def paused(browser, viewport=MOBILE):
    be = org.Backend()
    return open_with(browser, be, org.TOKEN, f"/agency/network/ofertas/{org.uid(103)}", viewport) + (be,)


def interaccion():
    results = []

    def flow(name, fn):
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
            try:
                results.append({"flujo": name, "resultado": "OK", "pasos": fn(b)})
            except Exception as e:  # noqa: BLE001
                results.append({"flujo": name, "resultado": "FALLA", "error": str(e)[:600]})
            b.close()

    def f1(b):
        """Central con la 216: reportes solo por fecha, aviso de privacidad, ninguna hora en las tarjetas."""
        ctx, pg, errs, be = reports(b, True)
        expect(pg.get_by_text("cada reporte lleva solo su fecha (no la hora)")).to_be_visible()
        cards = pg.locator("[data-testid='report-group']")
        groups = cards.count()
        assert groups > 0, "hay reportes"
        txt = " ".join(cards.all_inner_texts())
        assert not TIME.search(txt), TIME.search(txt)
        assert "14 dic 2026" in txt or "14 dic. 2026" in txt, txt[:300]
        pg.screenshot(path=str(OUT / "p01_central_reportes_por_fecha.png"))
        ctx.close(); assert not errs, errs
        return ["copia de privacidad", "fechas sin hora en las tarjetas", f"{groups} grupos"]

    def f2(b):
        """Compatibilidad: con un backend sin la 216 (hora real) la pantalla también muestra solo fechas."""
        ctx, pg, errs, be = reports(b, False)
        txt = " ".join(pg.locator("[data-testid='report-group']").all_inner_texts())
        assert txt and not TIME.search(txt), txt[:300]
        ctx.close(); assert not errs, errs
        return ["sin la 216: misma pantalla, sin horas"]

    def f3(b):
        """Organización: la pausa por reportes explica que el aviso llega en la ventana; no se ofrece reanudar."""
        ctx, pg, errs, be = paused(b)
        expect(pg.get_by_test_id("offer-status")).to_have_text("En pausa")
        expect(pg.get_by_text("el aviso de esta pausa llega en la siguiente ventana (7:00 a. m. o 5:00 p. m.), no en el momento")).to_be_visible()
        expect(pg.get_by_role("button", name=re.compile("Reanudar"))).to_have_count(0)
        pg.screenshot(path=str(OUT / "p02_org_pausa_reportes.png"))
        ctx.close(); assert not errs, errs
        return ["nota con la ventana", "sin reanudar"]

    for i, f in enumerate((f1, f2, f3), 1):
        flow(f"F{i:02d} {f.__doc__.strip()}", f)
    (OUT / "interaccion.json").write_text(json.dumps(results, ensure_ascii=False, indent=1))
    for r in results:
        print(r["resultado"], r["flujo"], r.get("error", ""))
    print(f"{sum(r['resultado'] == 'OK' for r in results)}/{len(results)}")
    return all(r["resultado"] == "OK" for r in results)


CHECK_JS = (HERE.parent / "n2-capturas" / "accesibilidad.py").read_text().split('CHECK_JS = r"""')[1].split('"""')[0]
CHECK_JS = CHECK_JS.replace("""document.querySelectorAll('dialog[open], [role="dialog"]')""", """document.querySelectorAll('dialog[open], [role="dialog"], [role="menu"]')""")
CHECK_JS = CHECK_JS.replace("""const nav = [...document.querySelectorAll("nav")].find((n) =>""", """const nav = [...document.querySelectorAll("nav")].filter((n) => n.getBoundingClientRect().height > 0).find((n) =>""")


def accesibilidad():
    sizes = [(320, 568), (375, 667), (390, 844), (768, 1024), (1280, 800)]
    problems, agg = [], {}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        for name, opener in (("central_reportes", lambda vp: reports(b, True, vp)), ("org_pausa_reportes", lambda vp: paused(b, vp))):
            for w, h in sizes:
                ctx, pg, errs, _ = opener((w, h))
                r = pg.evaluate(CHECK_JS)
                if r["overflowX"] or r["covered"] or r["small"] or errs or (r["lastBelowNav"] is not None and r["lastBelowNav"] > 0):
                    problems.append((name, f"{w}x{h}", r["overflowX"], r["covered"], r["small"], r["lastBelowNav"], errs))
                if (w, h) == (390, 844):
                    pg.add_script_tag(path=AXE)
                    for v in pg.evaluate("""async () => (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa'] } })).violations
                                          .map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(' ')) }))"""):
                        for node in v["nodes"]:
                            agg.setdefault(f"{v['id']} ({v['impact']})", set()).add(f"{name}: {node[-80:]}")
                ctx.close()
        b.close()
    print("pantallas x tamaños con algún problema:", len(problems))
    for pr in problems:
        print(" ", pr)
    print("axe:", json.dumps({k: sorted(v) for k, v in agg.items()}, ensure_ascii=False, indent=1) if agg else "sin infracciones")
    return not problems


sys.exit(0 if {"interaccion": interaccion, "accesibilidad": accesibilidad}[MODE]() else 1)
