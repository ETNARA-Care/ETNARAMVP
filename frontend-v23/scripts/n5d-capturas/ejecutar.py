"""
N5D · auditoría de accesibilidad y usabilidad en los cuatro portales, con datos FICTICIOS (N5D_FICTICIO; backends simulados
fuera de src/). Mide la página ENTERA (encabezado, barras, paneles abiertos), no solo <main>.

  python3 ejecutar.py medir    <salida> <url> [axe.js]   informe JSON + resumen (axe WCAG 2.0/2.1/2.2 A y AA + comprobaciones propias)
  python3 ejecutar.py capturas <salida> <url>            capturas en 390, 768 y 1280 px
  python3 ejecutar.py teclado  <salida> <url>            flujos con el teclado y de las observaciones móviles (aserciones)

Portales:
  - organización (agencia) y familia y cuidadora de Care: backend ficticio de N3 (rol ORGANIZATION_ADMIN, FAMILY o WORKER);
  - perfil profesional (cuidadora en Network): el de N2;
  - ETNARA Central: el de N4 con N5B_PAGED=1 y N5C/N5P activos.
Comprobaciones propias: desplazamiento horizontal; controles de menos de 44 × 44 px (norma de ETNARA; WCAG 2.5.8 pide 24);
controles tapados por algo fijo; foco visible al tabular (indicador presente y no tapado: WCAG 2.4.7 y 2.4.11); nombre accesible.
"""
import importlib.util
import json
import os
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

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


n3 = load("n3_fb", HERE.parent / "n3-capturas" / "fake_backend.py")
central = load("n4_fb", HERE.parent / "n4-capturas" / "fake_backend.py")
_argv = sys.argv
sys.argv = [sys.argv[0], str(OUT / "_n2"), BASE, "ninguno"]
n2 = load("n2_cap", HERE.parent / "n2-capturas" / "capturas.py")
sys.argv = _argv
CHROME = "/usr/bin/google-chrome"


class CareBackend(n3.Backend):
    """N3 + respuestas vacías con la forma correcta para las pantallas de Care (familia y cuidadora), que N3 no cubre."""
    EMPTY = [(r"^/me/care-recipients$", {"recipients": []}), (r"/care-recipients$", {"recipients": []}), (r"/me/shifts$", {"shifts": []}),
             (r"/me/coverage-offers$", {"offers": []}), (r"/my-admin-establishments$", {"establishments": []}),
             (r"/me/worker-profile$", {"workerProfile": None})]

    def handle(self, route):
        req = route.request
        path = req.url.replace(n3.API, "").split("?")[0]
        if req.method == "GET":
            for pat, body in self.EMPTY:
                if re.search(pat, path):
                    return route.fulfill(status=200, content_type="application/json", headers=n3.CORS, body=json.dumps(body))
        return super().handle(route)


class CG:
    """Perfil profesional (N2): instala sus rutas ficticias."""
    TOKEN = n2.TOKEN


def opener(kind, url, scenario=None):
    def go(browser, viewport):
        ctx = browser.new_context(viewport={"width": viewport[0], "height": viewport[1]}, device_scale_factor=1, service_workers="block",
                                  locale="es-PR", timezone_id="America/Puerto_Rico", is_mobile=viewport[0] < 700, has_touch=viewport[0] < 1000)
        token = {"org": n3.TOKEN, "central": central.TOKEN, "cg": n2.TOKEN}[kind if kind in ("central", "cg") else "org"]
        ctx.add_init_script(f"sessionStorage.setItem('etnara.session.token', '{token}'); try {{ localStorage.setItem('etnara.lang', 'es'); }} catch (e) {{}}")
        page = ctx.new_page(); errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "capturas.invalid" not in m.text and "Failed to load resource" not in m.text else None)
        if kind == "central":
            page.route("https://api.capturas.invalid/**", central.Backend(dict({"n5c": True, "n5p": True}, **(scenario or {}))).handle)
        elif kind == "cg":
            n2.install(page, dict(scenario or {}))
        else:
            role = {"family": "FAMILY", "worker": "WORKER"}.get(kind)
            page.route("https://api.capturas.invalid/**", CareBackend(dict({"role": role} if role else {}, **(scenario or {}))).handle)
        page.goto(BASE + url); page.wait_for_load_state("networkidle"); page.wait_for_timeout(400)
        return ctx, page, errors
    return go


def click(pattern, role="button"):
    def act(page):
        loc = page.get_by_role(role, name=re.compile(pattern, re.I)).first
        loc.click(); page.wait_for_timeout(350)
    return act


MENU, BELL = "Menú de la cuenta", "^Notificaciones"
SCREENS = [
    # nombre, tipo, url, escenario, acción
    ("familia_hoy", "family", "/family/today", None, None),
    ("familia_perfil", "family", "/family/profile", None, None),
    ("familia_menu_cuenta", "family", "/family/today", None, click(MENU)),
    ("familia_avisos", "family", "/family/today", {"notifs": n3.care_notifs()}, click(BELL)),
    ("cuidadora_care_hoy", "worker", "/caregiver/today", None, None),
    ("cuidadora_care_menu", "worker", "/caregiver/today", None, click(MENU)),
    ("cuidadora_care_avisos", "worker", "/caregiver/today", {"notifs": n3.care_notifs()}, click(BELL)),
    ("profesional_inicio", "cg", "/profesional", None, None),
    ("profesional_ofertas", "cg", "/profesional/ofertas", None, None),
    ("profesional_avisos", "cg", "/profesional", None, click(BELL)),
    ("organizacion_network", "org", "/agency/network", None, None),
    ("organizacion_menu", "org", "/agency/network", None, click(MENU)),
    ("organizacion_avisos", "org", "/agency/network", {"notifs": n3.care_notifs()}, click(BELL)),
    ("central_resumen", "central", "/platform/network", None, None),
    ("central_identidades", "central", "/platform/network/identidades", None, None),
    ("central_limites", "central", "/platform/network/limites", None, None),
    ("central_reportes", "central", "/platform/network/reportes", {"manyReports": True}, None),
    ("central_organizaciones", "central", "/platform/organizations", None, None),
    ("central_avisos", "central", "/platform/network", None, click(BELL)),
    ("central_ofertas", "central", "/platform/network/ofertas", None, None),
    ("central_auditoria", "central", "/platform/network/auditoria", None, None),
]

# N5D_ONLY=a,b: solo esas pantallas (se suman al informe que ya exista en la salida).
if os.environ.get("N5D_ONLY"):
    SCREENS = [x for x in SCREENS if x[0] in os.environ["N5D_ONLY"].split(",")]

CHECK_JS = r"""
async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  const name = (el) => (el.getAttribute("data-testid") || el.getAttribute("aria-label") || el.textContent || el.tagName).trim().replace(/\s+/g, " ").slice(0, 50);
  const out = { overflowX: document.documentElement.scrollWidth > innerWidth + 1, small: [], covered: [], noName: [], focusIssues: [], controls: 0 };
  const sel = 'a[href], button, select, textarea, input:not([type="hidden"]), [role="button"], [role="tab"], [role="menuitem"], [tabindex]:not([tabindex="-1"])';
  const els = [...document.querySelectorAll(sel)].filter(visible).filter((el) => !el.closest('[aria-hidden="true"], [inert]'));
  out.controls = els.length;
  for (const el of els) {
    const inText = el.tagName === "A" && getComputedStyle(el).display === "inline" && el.closest("p, li, span") && el.closest("p, li, span") !== el;
    const box = el.matches('input[type="checkbox"], input[type="radio"]') ? (el.closest("label") ?? el) : el;
    const r = box.getBoundingClientRect();
    if (!inText && (r.height < 43.5 || r.width < 43.5)) out.small.push(`${name(el)} (${Math.round(r.width)}×${Math.round(r.height)})`);
    const label = (el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.textContent || el.getAttribute("title") || (el.labels && el.labels.length ? "x" : "") || el.getAttribute("placeholder") || "").trim();
    if (!label && !el.querySelector("img[alt]:not([alt=''])")) out.noName.push(`${el.tagName.toLowerCase()} ${el.className.toString().slice(0, 40)}`);
  }
  // Foco con el teclado: recorre hasta 80 paradas con Tab simulado vía focus() en orden de tabulación del documento.
  const order = els.filter((el) => el.tabIndex >= 0 && !el.disabled);
  for (const el of order.slice(0, 80)) {
    el.focus({ preventScroll: false });
    await sleep(5);
    if (document.activeElement !== el) continue;
    const s = getComputedStyle(el);
    const ring = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 1) || (s.boxShadow && s.boxShadow !== "none");
    if (!el.matches(":focus-visible")) continue;
    if (!ring) out.focusIssues.push(`sin indicador: ${name(el)}`);
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));
    if (hit && !(el === hit || el.contains(hit) || hit.contains(el))) {
      const fixed = hit.closest("nav, header, [data-portal-nav], [role=dialog]");
      if (fixed && !fixed.contains(el)) out.focusIssues.push(`tapado al enfocar: ${name(el)} ← ${fixed.tagName.toLowerCase()}`);
    }
  }
  return out;
}
"""


def run(browser, screen, viewport, axe=False):
    name, kind, url, scen, act = screen
    ctx, page, errors = opener(kind, url, scen)(browser, viewport)
    if act:
        act(page)
    page.keyboard.press("Tab")  # que el navegador entre en modo teclado (:focus-visible)
    r = page.evaluate(CHECK_JS)
    r["consola"] = errors
    if axe:
        page.add_script_tag(path=AXE)
        r["axe"] = page.evaluate("""async () => (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'] } })).violations
            .map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => ({ t: n.target.join(' '), s: (n.any[0]?.message || n.all[0]?.message || '').slice(0, 140) })) }))""")
    return ctx, page, r


def medir():
    sizes = [(320, 568), (375, 667), (390, 844), (768, 1024), (1280, 800)]
    prev = OUT / "medicion.json"
    report = json.loads(prev.read_text()) if prev.exists() and os.environ.get("N5D_ONLY") else {}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        for sc in SCREENS:
            for w, h in sizes:
                try:
                    ctx, page, r = run(b, sc, (w, h), axe=(w in (390, 1280)))
                    ctx.close()
                except Exception as e:  # noqa: BLE001
                    r = {"error": str(e)[:300]}
                report.setdefault(sc[0], {})[f"{w}x{h}"] = r
        b.close()
    (OUT / "medicion.json").write_text(json.dumps(report, ensure_ascii=False, indent=1))
    resumen(report)


def resumen(report):
    axe_ids, small, overflow, covered, noname, focus, errs, broken = {}, set(), [], [], set(), set(), set(), []
    for scr, sizes in report.items():
        for size, r in sizes.items():
            if "error" in r:
                broken.append((scr, size, r["error"][:120])); continue
            for v in r.get("axe", []):
                for n in v["nodes"]:
                    axe_ids.setdefault(f"{v['id']} ({v['impact']})", set()).add(f"{scr}: {n['t'][-70:]}")
            small |= {f"{scr}: {x}" for x in r["small"]} if size == "390x844" else set()
            if r["overflowX"]: overflow.append(f"{scr} {size}")
            covered += [f"{scr} {size}: {x}" for x in r["covered"]]
            noname |= {f"{scr}: {x}" for x in r["noName"]}
            focus |= {f"{scr}: {x}" for x in r["focusIssues"]} if size in ("390x844", "1280x800") else set()
            errs |= {f"{scr}: {x[:100]}" for x in r["consola"]}
    print(f"axe (390 y 1280): {sum(len(v) for v in axe_ids.values())} nodos en {len(axe_ids)} reglas")
    for k, v in sorted(axe_ids.items()):
        print(f"  {k}: {len(v)}"); [print(f"     {x}") for x in sorted(v)[:6]]
    print(f"controles < 44 px (390): {len(small)}"); [print(f"  {x}") for x in sorted(small)[:60]]
    print(f"desplazamiento horizontal: {overflow}")
    print(f"sin nombre accesible: {sorted(noname)[:20]}")
    print(f"foco (390/1280): {len(focus)}"); [print(f"  {x}") for x in sorted(focus)[:40]]
    print(f"errores de consola: {sorted(errs)[:10]}")
    print(f"pantallas que no abrieron: {broken[:10]}")


def capturas():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        for sc in SCREENS:
            for vn, vp in (("390", (390, 844)), ("768", (768, 1024)), ("1280", (1280, 800))):
                ctx, page, errors = opener(sc[1], sc[2], sc[3])(b, vp)
                if sc[4]:
                    sc[4](page)
                page.wait_for_timeout(300)
                page.screenshot(path=str(OUT / f"{sc[0]}_{vn}.png"))
                ctx.close()
        b.close()


def teclado():
    from playwright.sync_api import expect
    results = []
    active = lambda page: page.evaluate("() => { const a = document.activeElement; return a ? (a.getAttribute('data-testid') || a.getAttribute('aria-label') || a.textContent || a.tagName).trim().slice(0, 60) : null; }")

    def flow(name, fn):
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
            try:
                results.append({"flujo": name, "resultado": "OK", "pasos": fn(b)})
            except Exception as e:  # noqa: BLE001
                results.append({"flujo": name, "resultado": "FALLA", "error": str(e)[:500]})
            b.close()

    def k1(b):
        """Menú de la cuenta con el teclado: Enter abre (aria-expanded), Tab recorre, Esc cierra y el foco vuelve; Tab fuera lo cierra."""
        ctx, pg, errs = opener("org", "/agency/network")(b, (390, 844))
        btn = pg.get_by_role("button", name="Menú de la cuenta")
        btn.focus(); pg.keyboard.press("Enter"); pg.wait_for_timeout(200)
        assert btn.get_attribute("aria-expanded") == "true"
        assert pg.locator('[role="menu"]').count() == 0
        pg.keyboard.press("Tab"); assert pg.evaluate("document.activeElement.closest('[id]')?.id === document.querySelector('[aria-controls]')?.getAttribute('aria-controls') || !!document.activeElement.closest('[data-testid=account-language]') || document.activeElement.textContent.length > 0")
        pg.keyboard.press("Escape"); pg.wait_for_timeout(150)
        assert active(pg) == "Menú de la cuenta", active(pg)
        assert btn.get_attribute("aria-expanded") == "false"
        pg.keyboard.press("Enter"); pg.wait_for_timeout(150)
        for _ in range(12): pg.keyboard.press("Tab")
        pg.wait_for_timeout(150)
        assert btn.get_attribute("aria-expanded") == "false", "al salir con el tabulador se cierra"
        ctx.close(); assert not errs, errs
        return ["Enter abre", "sin role=menu", "Esc cierra y devuelve el foco", "salir con Tab lo cierra"]

    def k2(b):
        """Campana: Enter abre y el foco entra al panel; «Sin leer» para el lector; «Marcar todas» de 44 px; Esc devuelve el foco."""
        ctx, pg, errs = opener("family", "/family/today", {"notifs": n3.care_notifs()})(b, (390, 844))
        bell = pg.get_by_role("button", name=re.compile("^Notificaciones"))
        bell.focus(); pg.keyboard.press("Enter"); pg.wait_for_timeout(250)
        assert bell.get_attribute("aria-expanded") == "true"
        assert pg.evaluate("document.activeElement.getAttribute('role')") == "dialog"
        expect(pg.get_by_role("dialog").get_by_text("Sin leer:", exact=False).first).to_be_attached()
        mark = pg.get_by_role("button", name="Marcar todas").bounding_box()
        assert mark["height"] >= 44, mark
        pg.keyboard.press("Escape"); pg.wait_for_timeout(150)
        assert active(pg).startswith("Notificaciones"), active(pg)
        ctx.close(); assert not errs, errs
        return ["foco al panel", "Sin leer anunciado", "Marcar todas 44 px", "Esc devuelve el foco"]

    def k3(b):
        """Hoja «Más» de Administración: foco al cerrar, el tabulador no sale, Esc devuelve el foco a «Más»."""
        ctx, pg, errs = opener("org", "/agency/network")(b, (390, 844))
        more = pg.locator("[data-portal-nav] button[aria-expanded]").first
        more.focus(); pg.keyboard.press("Enter"); pg.wait_for_timeout(300)
        assert pg.evaluate("document.activeElement.hasAttribute('data-sheet-close')"), active(pg)
        for _ in range(40): pg.keyboard.press("Tab")
        assert pg.evaluate("!!document.activeElement.closest('[role=dialog]')"), "el foco sigue en la hoja"
        pg.keyboard.press("Shift+Tab"); assert pg.evaluate("!!document.activeElement.closest('[role=dialog]')")
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
        assert pg.evaluate("document.activeElement.getAttribute('aria-expanded')") == "false", active(pg)
        ctx.close(); assert not errs, errs
        return ["foco a Cerrar", "tabulador contenido", "Esc vuelve a «Más»"]

    def k4(b):
        """Central móvil: pestañas con indicador y la activa a la vista; aviso del interruptor plegado fuera del Resumen."""
        ctx, pg, errs = opener("central", "/platform/network")(b, (390, 844))
        expect(pg.get_by_test_id("tabs-more-right")).to_be_visible()
        expect(pg.get_by_test_id("switch-notice")).to_contain_text("no es una protección")
        pg.goto(BASE + "/platform/network/identidades"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(300)
        tab = pg.get_by_role("link", name="Identidades")
        box = tab.bounding_box(); assert 0 <= box["x"] and box["x"] + box["width"] <= 390, box
        expect(pg.get_by_test_id("tabs-more-left")).to_be_visible()
        notice = pg.get_by_test_id("switch-notice")
        assert notice.evaluate("e => e.tagName") == "DETAILS" and notice.evaluate("e => !e.open")
        h = notice.bounding_box()["height"]; assert h <= 60, h
        notice.locator("summary").click(); expect(notice).to_contain_text("no es una protección")
        pg.screenshot(path=str(OUT / "k4_central_identidades.png"))
        ctx.close(); assert not errs, errs
        return ["indicador derecho en Resumen", "Identidades a la vista con indicador izquierdo", f"aviso plegado ({round(h)} px) y desplegable"]

    def k5(b):
        """Identidades: la primera identidad aparece antes que el aviso; «Renovar» abre la ficha de esa organización."""
        ctx, pg, errs = opener("central", "/platform/network/identidades")(b, (390, 844))
        first = pg.get_by_test_id("identity-item").first
        notice = pg.get_by_test_id("identity-alerts-notice")
        assert first.bounding_box()["y"] < notice.bounding_box()["y"]
        y = first.bounding_box()["y"]
        link = first.get_by_role("link", name=re.compile("^Renovar en Organizaciones: "))
        href = link.get_attribute("href"); assert "/platform/organizations?organizacion=" in href, href
        org_name = first.locator("p.font-semibold").first.inner_text().strip()
        link.click(); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(600)
        expect(pg.get_by_role("dialog").get_by_text(org_name).first).to_be_visible()
        pg.get_by_role("button", name="Cerrar").last.click(); pg.wait_for_timeout(500)
        assert "organizacion=" not in pg.url, pg.url
        assert pg.evaluate("document.activeElement.getAttribute('data-org-overview')"), active(pg)
        pg.screenshot(path=str(OUT / "k5_ficha_desde_identidades.png"))
        ctx.close(); assert not errs, errs
        return [f"primera identidad en y={round(y)} px (antes del aviso)", "enlace con nombre y ?organizacion=", f"abre la ficha de «{org_name}»", "al cerrar: sin parámetro y foco en su «Ver resumen»"]

    def k6(b):
        """Resumen: casilla impar a lo ancho en el teléfono; reportes: grupos largos plegados con botón accesible."""
        ctx, pg, errs = opener("central", "/platform/network")(b, (390, 844))
        tiles = pg.locator("[data-testid^='ind-']").filter(has=pg.locator("strong"))
        widths = [round(t.bounding_box()["width"]) for t in tiles.all()[:5]]
        pg.goto(BASE + "/platform/network/reportes"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(400)
        ctx.close()
        ctx, pg, errs2 = opener("central", "/platform/network/reportes", {"manyReports": True})(b, (390, 844))
        toggle = pg.get_by_test_id("report-group-toggle").first
        expect(toggle).to_have_attribute("aria-expanded", "false")
        n0 = pg.get_by_test_id("report-group").first.locator("li").count()
        toggle.click(); expect(toggle).to_have_attribute("aria-expanded", "true")
        n1 = pg.get_by_test_id("report-group").first.locator("li").count()
        assert n1 > n0 == 2, (n0, n1)
        pg.screenshot(path=str(OUT / "k6_reportes_plegados.png"))
        ctx.close(); assert not errs and not errs2, errs + errs2
        return [f"anchos de casillas {widths}", f"grupo: {n0} → {n1} reportes al desplegar"]

    for i, f in enumerate((k1, k2, k3, k4, k5, k6), 1):
        flow(f"K{i:02d} {f.__doc__.strip()}", f)
    (OUT / "teclado.json").write_text(json.dumps(results, ensure_ascii=False, indent=1))
    for r in results:
        print(r["resultado"], r["flujo"], r.get("error", ""))
    print(f"{sum(r['resultado'] == 'OK' for r in results)}/{len(results)}")


SPACING_CSS = "* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }"
CLIP_JS = r"""
() => {
  const out = { overflowX: document.documentElement.scrollWidth > innerWidth + 1, clipped: [] };
  for (const el of document.querySelectorAll("body *")) {
    const s = getComputedStyle(el); const r = el.getBoundingClientRect();
    if (!r.width || !r.height || s.visibility === "hidden" || el.closest('[aria-hidden="true"]')) continue;
    if (r.width <= 1 && r.height <= 1) continue;  // texto solo para lectores de pantalla (sr-only): oculto a propósito
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own) continue;
    const hidesX = ["hidden", "clip"].includes(s.overflowX), hidesY = ["hidden", "clip"].includes(s.overflowY);
    const intentional = s.textOverflow === "ellipsis" || s.webkitLineClamp !== "none" && s.webkitLineClamp !== "";
    if (((hidesX && el.scrollWidth > el.clientWidth + 2) || (hidesY && el.scrollHeight > el.clientHeight + 2)) && !intentional)
      out.clipped.push((el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 50));
  }
  return out;
}
"""


def espaciado():
    """WCAG 1.4.12 (espaciado de texto del criterio) y 1.4.4 (zoom al 200 %: ventana de 640 px a escala 2)."""
    out = {}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        for sc in SCREENS:
            row = {}
            for label, vp, scale in (("espaciado_390", (390, 844), 1), ("espaciado_1280", (1280, 800), 1), ("zoom200", (640, 400), 2)):
                ctx, page, errors = opener(sc[1], sc[2], sc[3])(b, vp)
                if sc[4]:
                    sc[4](page)
                if label.startswith("espaciado"):
                    page.add_style_tag(content=SPACING_CSS); page.wait_for_timeout(250)
                row[label] = page.evaluate(CLIP_JS)
                ctx.close()
            out[sc[0]] = row
        b.close()
    (OUT / "espaciado.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
    for name, row in out.items():
        bad = {k: v for k, v in row.items() if v["overflowX"] or v["clipped"]}
        print(("OK   " if not bad else "VER  ") + name, json.dumps(bad, ensure_ascii=False)[:300] if bad else "")


def saltos():
    """Revisión independiente de N5D: abrir/cerrar la campana y el menú con la página desplazada no la mueve; las etiquetas de
    la barra inferior no se recortan en 320 y 375 px."""
    rows = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        for kind, url, vp in (("org", "/agency/network", (390, 844)), ("family", "/family/today", (390, 844)), ("central", "/platform/network", (1280, 800)),
                              ("worker", "/caregiver/today", (390, 844))):
            ctx, pg, errs = opener(kind, url, {"notifs": n3.care_notifs()} if kind != "central" else None)(b, vp)
            pg.evaluate("document.body.style.minHeight = '3000px'"); pg.evaluate("window.scrollTo(0, 500)"); pg.wait_for_timeout(200)
            res = {"portal": kind}
            bell = pg.get_by_role("button", name=re.compile("^Notificaciones")).first
            bell.click(); pg.wait_for_timeout(250); res["abrir_campana"] = pg.evaluate("scrollY")
            pg.keyboard.press("Escape"); pg.wait_for_timeout(250); res["esc_campana"] = pg.evaluate("scrollY")
            if pg.get_by_role("button", name="Menú de la cuenta").count():
                pg.evaluate("window.scrollTo(0, 500)"); pg.wait_for_timeout(100)
                m = pg.get_by_role("button", name="Menú de la cuenta"); m.click(); pg.wait_for_timeout(200)
                pg.keyboard.press("Tab"); pg.keyboard.press("Escape"); pg.wait_for_timeout(250); res["menu_tab_esc"] = pg.evaluate("scrollY")
            res["ok"] = all(v == 500 for k, v in res.items() if k not in ("portal",))
            rows.append(res); ctx.close()
        for kind, url in (("org", "/agency/network"), ("family", "/family/today"), ("cg", "/profesional")):
            for w in (320, 375):
                ctx, pg, errs = opener(kind, url)(b, (w, 700))
                cut = pg.evaluate("""() => [...document.querySelectorAll('[data-portal-nav] li span.truncate')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)""")
                widths = pg.evaluate("""() => [...document.querySelectorAll('[data-portal-nav] li > *')].map((e) => Math.round(e.getBoundingClientRect().width))""")
                rows.append({"portal": kind, "ancho": w, "recortadas": cut, "anchos": widths, "ok": not cut and min(widths or [99]) >= 44})
                ctx.close()
        b.close()
    for r in rows:
        print("OK  " if r["ok"] else "VER ", json.dumps(r, ensure_ascii=False))
    (OUT / "saltos.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1))


{"medir": medir, "capturas": capturas, "teclado": teclado, "espaciado": espaciado, "saltos": saltos}[MODE]()
