"""
N4 · pruebas en navegador con datos FICTICIOS (N4_FICTICIO; backend simulado en fake_backend.py, fuera de src/).

  python3 ejecutar.py interaccion   <salida> <url>            flujos reales con clics y aserciones; registra cada petición
  python3 ejecutar.py capturas      <salida> <url>            pantallas en móvil (390), tablet (820) y escritorio (1280)
  python3 ejecutar.py regresion     <salida> <url>            portal de Central existente (para comparar con main: ../n3-capturas/comparar.py)
  python3 ejecutar.py accesibilidad <salida> <url> <axe.js>   5 tamaños: nada tapado, 44 px, sin desplazamiento horizontal, axe-core

La app se construye con VITE_API_URL=https://api.capturas.invalid (dominio reservado que no existe).
"""
import json
import re
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
from fake_backend import DEFAULT_AUDIT, DEFAULT_N5B, ORG_A, ORG_B, ORG_C, ORG_I, ORG_K, TOKEN, Backend, uid  # noqa: E402

AUDIT = DEFAULT_AUDIT  # N5A_AUDIT=1: backend con auditV2 (212/213, fase 2); si no, contrato de 198 (N4)
N5B = DEFAULT_N5B  # N5B_PAGED=1: además 214 (categorías, listas paginadas, identidades por vencer, auditoría con asOf)
REASON = "Revisión de ETNARA Central por reportes ficticios."


def fill_reason(pg, text):
    """Texto libre (N5A) o, con categorías (N5B), la primera categoría admitida y el texto como nota."""
    code = pg.get_by_test_id("confirm-reason-code")
    if code.count():
        code.select_option(index=1)
        pg.get_by_test_id("confirm-reason-note").fill(text[:200])
        return True
    f = pg.get_by_test_id("confirm-reason")
    if f.count():
        f.fill(text)
        return True
    return False


def rbody(decision_first_code, text=REASON):
    """Cuerpo del motivo esperado: texto (N5A) o primera categoría + nota (N5B)."""
    return {"reasonCode": decision_first_code, "reasonNote": text} if N5B else {"reason": text}


def maybe_reason(pg, text=REASON):
    """Con auditV2 la moderación y los límites piden motivo; sin él (N4) no hay campo."""
    return fill_reason(pg, text)

MODE, OUT, BASE = sys.argv[1], Path(sys.argv[2]), sys.argv[3]
OUT.mkdir(parents=True, exist_ok=True)
CHROME = "/usr/bin/google-chrome"
MOBILE, TABLET, DESKTOP = (390, 844), (820, 1180), (1280, 800)
O = {n: uid(100 + n) for n in range(1, 13)}
R = {n: uid(300 + n) for n in range(1, 8)}
ALL_LOGS = []


def open_page(browser, url, scenario=None, viewport=DESKTOP, scale=1):
    ctx = browser.new_context(viewport={"width": viewport[0], "height": viewport[1]}, device_scale_factor=scale, service_workers="block",
                              locale="es-PR", timezone_id="America/Puerto_Rico", is_mobile=viewport[0] < 700, has_touch=viewport[0] < 1000)
    ctx.add_init_script(f"sessionStorage.setItem('etnara.session.token', '{TOKEN}'); try {{ localStorage.setItem('etnara.lang', 'es'); }} catch (e) {{}}")
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "capturas.invalid" not in m.text and "Failed to load resource" not in m.text else None)
    backend = Backend(scenario)
    ALL_LOGS.append(backend.log)
    page.route("https://api.capturas.invalid/**", backend.handle)
    page.goto(BASE + url)
    page.wait_for_load_state("networkidle")
    return ctx, page, backend, errors


def shot(page, name, full=True):
    page.wait_for_timeout(350)
    page.screenshot(path=str(OUT / f"{name}.png"))
    if full and page.evaluate("document.documentElement.scrollHeight > innerHeight + 4"):
        page.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)")
        page.wait_for_timeout(250)
        page.screenshot(path=str(OUT / f"{name}_final.png"))
        page.evaluate("window.scrollTo(0, 0)")


def posts(be, suffix):
    return [r for r in be.log if r["method"] in ("POST", "PUT") and r["path"].endswith(suffix)]


def status_of(be, n):
    o = next(x for x in be.offers if x["id"] == O[n])
    return o["status"], o["pausedReason"], o["_closedReason"]


def act(pg, action, reason="Revisión de ETNARA Central por reportes ficticios."):
    pg.get_by_test_id(f"action-{action}").click()
    if reason is not None:
        fill_reason(pg, reason)
    pg.get_by_test_id("confirm-action").click()


def open_org(pg, name):
    card = pg.locator('[data-ui="org-card"]').filter(has_text=name)
    card.get_by_role("button", name="Ver resumen").click()
    expect(pg.get_by_test_id("products-card")).to_be_visible()


# ================================================================================================== interacción
def interaccion():
    results, requests = [], {}

    def flow(name, fn):
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
            try:
                steps = fn(b)
                results.append({"flujo": name, "resultado": "OK", "pasos": steps})
            except Exception as e:  # noqa: BLE001
                results.append({"flujo": name, "resultado": "FALLA", "error": str(e)[:700]})
            b.close()

    def f1(b):
        """Permisos: una organización no entra; un 403 del servidor se muestra como «Sin permiso»."""
        ctx, pg, be, errs = open_page(b, "/platform/network", {"notPlatform": True})
        expect(pg).not_to_have_url(re.compile(r"/platform"))
        assert not [r for r in be.log if r["path"].startswith("/platform")], be.log
        ctx.close()
        ctx, pg, be, errs2 = open_page(b, "/platform/network", {"forbidden403": True})
        be.s["notPlatform"] = True  # la sesión dice Central, pero el servidor responde 403 PLATFORM_ADMIN_REQUIRED
        pg.get_by_role("button", name="Actualizar").click()
        expect(pg.get_by_test_id("load-forbidden")).to_be_visible()
        shot(pg, "i01_sin_permiso", full=False)
        ctx.close()
        assert not errs and not errs2, errs + errs2
        return ["organización → redirigida fuera de /platform sin pedir nada a /platform", "403 del servidor → «Sin permiso»"]

    def f2(b):
        """Resumen: indicadores calculados con las listas del servidor; enlaces a reportes y ofertas."""
        ctx, pg, be, errs = open_page(b, "/platform")
        pg.get_by_role("link", name="ETNARA Network").first.click()
        expect(pg).to_have_url(re.compile(r"/platform/network$"))
        expect(pg.get_by_test_id("switch-notice")).to_contain_text("no es una protección")
        expect(pg.get_by_test_id("ind-pending-value")).to_have_text("5")
        expect(pg.get_by_test_id("ind-offers-reported-value")).to_have_text("3")
        expect(pg.get_by_test_id("ind-counting-value")).to_have_text("3")
        expect(pg.get_by_test_id("ind-offers-value")).to_have_text("12")
        expect(pg.get_by_test_id("ind-status-PAUSED-value")).to_have_text("5")
        expect(pg.get_by_test_id("truncated")).to_have_count(0)
        shot(pg, "i02_resumen", full=False)
        pg.get_by_test_id("ind-status-PAUSED").click()
        expect(pg).to_have_url(re.compile(r"/platform/network/ofertas\?estado=PAUSED$"))
        expect(pg.locator("[data-testid=offer-table] tbody tr")).to_have_count(5)
        assert any(r["query"].get("status") == "PAUSED" for r in be.log if r["path"] == "/platform/network/offers")
        ctx.close()
        assert not errs, errs
        return ["menú «ETNARA Network»", "aviso del interruptor", "indicadores 5/3/3/12 y 5 en pausa", "filtro por estado enviado al servidor"]

    def f3(b):
        """Retener una publicada: motivo obligatorio (10–300), efecto, aviso A1 y estado real del servidor."""
        ctx, pg, be, errs = open_page(b, f"/platform/network/ofertas/{O[1]}?organizacion={ORG_A}")
        expect(pg.get_by_test_id("offer-status")).to_have_text("Publicada")
        pg.get_by_test_id("action-PAUSE").click()
        expect(pg.get_by_test_id("confirm-effect")).to_contain_text("solo Central")
        expect(pg.get_by_test_id("reason-note")).to_contain_text("queda registrado" if AUDIT else "no lo guarda")
        pg.get_by_test_id("confirm-reason").fill("corto")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_role("dialog")).to_contain_text("mínimo 10")
        assert not posts(be, "/action")
        shot(pg, "i03_retener_motivo_corto", full=False)
        pg.get_by_test_id("confirm-reason").fill("Revisión de ETNARA Central por reportes ficticios.")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_test_id("offer-status")).to_have_text("En pausa")
        expect(pg.get_by_test_id("offer-paused-reason")).to_have_text("Retenida por ETNARA Central")
        expect(pg.get_by_text(re.compile("Estado actual según el servidor: En pausa"))).to_be_visible()
        assert [r["body"] for r in posts(be, "/action")] == [{"action": "PAUSE", "reason": "Revisión de ETNARA Central por reportes ficticios."}]
        assert status_of(be, 1) == ("PAUSED", "CENTRAL", None)
        shot(pg, "i04_retenida", full=False)
        ctx.close()
        assert not errs, errs
        return ["motivo corto bloqueado sin petición", "aviso A1 (motivo no guardado)", "POST {action, reason} exacto", "estado leído del servidor"]

    def f4(b):
        """Liberar: vigente → publicada; ya vencida → vencida (no se reabre)."""
        ctx, pg, be, errs = open_page(b, f"/platform/network/ofertas/{O[4]}?organizacion={ORG_B}")
        pg.get_by_test_id("action-RESUME").click()
        expect(pg.get_by_test_id("confirm-effect")).to_contain_text("Vencida")
        expect(pg.get_by_test_id("confirm-conditional")).to_contain_text("rechazará")
        fill_reason(pg, "Revisión terminada sin problemas (ficticio).")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_test_id("offer-status")).to_have_text("Publicada")
        pg.goto(BASE + f"/platform/network/ofertas/{O[5]}?organizacion={ORG_A}")
        act(pg, "RESUME", "Liberar una oferta ya vencida (ficticio).")
        expect(pg.get_by_test_id("offer-status")).to_have_text("Vencida")
        assert status_of(be, 4)[0] == "PUBLISHED" and status_of(be, 5)[0] == "EXPIRED"
        shot(pg, "i05_liberada_vencida", full=False)
        ctx.close()
        assert not errs, errs
        return ["liberar vigente → Publicada", "liberar vencida → Vencida (el servidor decide)"]

    def f5(b):
        """Pausa por identidad → retenida por Central; liberar con la organización sin identidad: el servidor lo rechaza."""
        ctx, pg, be, errs = open_page(b, f"/platform/network/ofertas/{O[6]}?organizacion={ORG_C}")
        expect(pg.locator("[data-testid^=action-]")).to_have_count(2)
        act(pg, "PAUSE")
        expect(pg.get_by_test_id("offer-paused-reason")).to_have_text("Retenida por ETNARA Central")
        pg.get_by_test_id("action-RESUME").click()
        fill_reason(pg, "Intento de liberar sin identidad (ficticio).")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_role("dialog")).to_contain_text("ya no aplica al estado actual")
        shot(pg, "i06_liberar_rechazado", full=False)
        assert status_of(be, 6) == ("PAUSED", "CENTRAL", None)
        ctx.close()
        assert not errs, errs
        return ["identidad → retenida por Central", "liberar rechazado por el servidor (NETWORK_ACTION_INVALID) con texto claro"]

    def f6(b):
        """Cerrar: cerrada por la organización → cerrada por ETNARA; ya cerrada por ETNARA → rechazo; vencidas con y sin aceptación."""
        ctx, pg, be, errs = open_page(b, f"/platform/network/ofertas/{O[8]}?organizacion={ORG_A}")
        pg.get_by_test_id("action-CLOSE").click()
        if AUDIT:
            expect(pg.get_by_test_id("confirm-conditional")).to_have_count(0)
        else:
            expect(pg.get_by_test_id("confirm-conditional")).to_contain_text("la cerró la organización")
        fill_reason(pg, "Bloquear contactos de una oferta ficticia.")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_text(re.compile("Estado actual según el servidor: Cerrada"))).to_be_visible()
        assert status_of(be, 8) == ("CLOSED", None, "CENTRAL")
        pg.goto(BASE + f"/platform/network/ofertas/{O[9]}?organizacion={ORG_B}")
        if AUDIT:  # A9: cerrada por ETNARA → no se ofrece cerrar; vencida sin aceptaciones → no se ofrece retener
            expect(pg.get_by_test_id("offer-closed-by")).to_have_text("Cerrada por ETNARA")
            expect(pg.get_by_test_id("no-actions")).to_be_visible()
        else:
            act(pg, "CLOSE")
            expect(pg.get_by_role("dialog")).to_contain_text("ya no aplica")
        pg.goto(BASE + f"/platform/network/ofertas/{O[11]}?organizacion={ORG_B}")
        if AUDIT:
            expect(pg.get_by_test_id("offer-accepted")).to_contain_text("0 solicitudes aceptadas")
            expect(pg.get_by_test_id("action-PAUSE")).to_have_count(0)
        else:
            act(pg, "PAUSE")
            expect(pg.get_by_role("dialog")).to_contain_text("ya no aplica")
        pg.goto(BASE + f"/platform/network/ofertas/{O[10]}?organizacion={ORG_A}")
        act(pg, "PAUSE")
        expect(pg.get_by_test_id("offer-status")).to_have_text("En pausa")
        assert status_of(be, 10) == ("PAUSED", "CENTRAL", None) and status_of(be, 11)[0] == "EXPIRED" and status_of(be, 9)[2] == "CENTRAL"
        assert not AUDIT or [d["action"] for d in be.decisions] == ["CLOSE", "PAUSE"], be.decisions
        ctx.close()
        assert not errs, errs
        return ["cerrar una cerrada por la organización", "rechazo si ya la cerró ETNARA", "vencida sin aceptación: rechazo", "vencida con aceptación: retenida"]

    def f7(b):
        """Reportes: nota con datos ocultos, sin quien reporta; descartar libera; mantener cierra la oferta y sus pendientes."""
        ctx, pg, be, errs = open_page(b, "/platform/network/reportes", viewport=MOBILE, scale=2)
        expect(pg.get_by_test_id("report-group")).to_have_count(3)
        body = pg.locator("main").inner_text()
        for leak in ["carmen.ficticia@example.invalid", "787-555-0101", "Luz Ficticia", "7712345", "10:00", "15:12"]:
            assert leak not in body, leak
        assert "[dato oculto]" in body
        expect(pg.get_by_test_id("note-warning")).to_contain_text("No lo copies")
        shot(pg, "i07_reportes_pendientes", full=True)
        grp = pg.get_by_test_id("report-group").filter(has_text="Acompañante en Caguas")
        grp.get_by_test_id("report-item").first.get_by_test_id("dismiss").click()
        expect(pg.get_by_test_id("confirm-effect")).to_contain_text("umbral (2)")
        shot(pg, "i08_descartar_confirmar", full=False)
        maybe_reason(pg)
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_text("Reporte descartado.")).to_be_visible()
        assert status_of(be, 3)[0] == "PUBLISHED", status_of(be, 3)
        grp = pg.get_by_test_id("report-group").filter(has_text="Acompañante de tarde")
        grp.get_by_test_id("uphold").click()
        expect(pg.get_by_test_id("confirm-effect")).to_contain_text("Es el único reporte pendiente")
        maybe_reason(pg)
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_test_id("report-group").filter(has_text="Acompañante de tarde")).to_have_count(0)
        assert status_of(be, 2) == ("CLOSED", None, "CENTRAL")
        assert [r["body"] for r in posts(be, "/review")] == ([{"decision": "DISMISSED", **rbody("SIN_EVIDENCIA")}, {"decision": "UPHELD", **rbody("PAGO_ENGANOSO")}] if AUDIT
                                                             else [{"decision": "DISMISSED"}, {"decision": "UPHELD"}])
        pg.get_by_test_id("tab-UPHELD").click()
        expect(pg.get_by_test_id("report-item")).to_have_count(2)
        expect(pg.get_by_test_id("uphold")).to_have_count(0)
        ctx.close()
        assert not errs, errs
        return ["nota sin correo, teléfono, nombre ni licencia; solo el día", "descartar → la oferta vuelve a publicarse (servidor)", "mantener → oferta cerrada por ETNARA", "cuerpo {decision} sin motivo"]

    def f8(b):
        """Descartar el último reporte de una retenida ya vencida → vence; reporte ya revisado → texto claro."""
        ctx, pg, be, errs = open_page(b, f"/platform/network/reportes?oferta={O[12]}")
        expect(pg.get_by_test_id("offer-filter")).to_be_visible()
        expect(pg.get_by_test_id("report-group")).to_have_count(1)
        be.reports[4]["status"] = "UPHELD"  # otra persona de Central lo revisó mientras tanto
        pg.get_by_test_id("dismiss").click()
        maybe_reason(pg)
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_role("dialog")).to_contain_text("ya fue revisado")
        expect(pg.get_by_test_id("confirm-action")).to_be_disabled()
        pg.get_by_role("dialog").get_by_role("button", name="Cerrar", exact=True).last.click()
        expect(pg.get_by_test_id("reports-empty")).to_be_visible()
        be.reports[4]["status"] = "PENDING"
        pg.get_by_role("button", name="Actualizar").click()
        pg.get_by_test_id("dismiss").click()
        maybe_reason(pg)
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_test_id("reports-empty")).to_be_visible()
        assert status_of(be, 12)[0] == "EXPIRED"
        ctx.close()
        assert not errs, errs
        return ["filtro por oferta", "reporte ya revisado: texto y lista actualizada", "descartar en retenida vencida → Vencida"]

    def f9(b):
        """Aviso NETWORK_REPORT_PENDING: texto propio y abre los reportes de esa oferta."""
        ctx, pg, be, errs = open_page(b, "/platform", viewport=MOBILE, scale=2)
        pg.get_by_role("button", name=re.compile("otificaci", re.I)).first.click()
        expect(pg.get_by_text("Nuevo reporte de una oferta de trabajo en ETNARA Network")).to_be_visible()
        shot(pg, "i09_aviso_central", full=False)
        pg.get_by_text("Nuevo reporte de una oferta de trabajo en ETNARA Network").click()
        expect(pg).to_have_url(re.compile(rf"/platform/network/reportes\?oferta={O[3]}$"))
        expect(pg.get_by_test_id("report-group")).to_have_count(1)
        expect(pg.get_by_test_id("report-group")).to_contain_text("Acompañante en Caguas")
        ctx.close()
        assert not errs, errs
        return ["texto propio del aviso", "abre los reportes pendientes de esa oferta"]

    def f10(b):
        """Límites: rangos, confirmación con efecto, PUT exacto."""
        ctx, pg, be, errs = open_page(b, "/platform/network/limites")
        pg.get_by_test_id("limit-reportPauseThreshold").fill("25")
        pg.get_by_test_id("limits-save").click()
        expect(pg.get_by_role("alert")).to_contain_text("entre 1 y 20")
        assert not [r for r in be.log if r["method"] == "PUT"]
        pg.get_by_test_id("limit-reportPauseThreshold").fill("3")
        pg.get_by_test_id("limits-save").click()
        expect(pg.get_by_test_id("confirm-effect")).to_contain_text("2 → 3")
        expect(pg.get_by_test_id("confirm-effect")).to_contain_text("no retiene ofertas por sí solo")
        shot(pg, "i10_limites_confirmar", full=False)
        maybe_reason(pg)
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_text("Límites actualizados.")).to_be_visible()
        expected_put = {"maxActiveOffersPerOrg": 30, "maxActiveApplicationsPerCaregiver": 20, "reportPauseThreshold": 3}
        if AUDIT:
            expected_put.update({**rbody("AJUSTE_OPERATIVO"), "expectedUpdatedAt": "2026-12-01T13:00:00Z"})
        assert [r["body"] for r in be.log if r["method"] == "PUT"] == [expected_put], [r["body"] for r in be.log if r["method"] == "PUT"]
        expect(pg.get_by_test_id("limits-updated")).to_contain_text("ver en Auditoría" if AUDIT else "A8")
        ctx.close()
        assert not errs, errs
        return ["fuera de rango bloqueado sin petición", "confirmación con antes → después y efecto", "PUT exacto"]

    def f11(b):
        """Identidad: verificar (validación, metadatos, POST exacto) y revocar (motivo; ofertas pausadas según el servidor)."""
        ctx, pg, be, errs = open_page(b, "/platform/organizations")
        open_org(pg, "Agencia Ficticia Solo Care")
        expect(pg.get_by_test_id("identity-none")).to_contain_text("Nunca se ha verificado")
        pg.get_by_test_id("identity-start").click()
        pg.get_by_test_id("ev-issuer-0").fill("Departamento de Hacienda")
        pg.get_by_test_id("ev-last4-0").fill("RC-0012345678")
        expect(pg.get_by_test_id("ev-last4-0")).to_have_value("5678")
        pg.get_by_test_id("ev-issuer-1").fill("DTOP")
        pg.get_by_test_id("identity-review").click()
        expect(pg.get_by_test_id("identity-problems")).to_contain_text("tiene que vencer")
        assert not posts(be, "/network-identity")
        shot(pg, "i11_identidad_errores", full=False)
        pg.get_by_test_id("identity-expires").fill("2028-12-31")
        pg.get_by_test_id("identity-review").click()
        expect(pg.get_by_test_id("confirm-effect")).to_contain_text("termina en 5678")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_test_id("identity-state")).to_have_text("Vigente")
        assert [r["body"] for r in posts(be, "/network-identity")] == [{"evidence": [
            {"type": "MERCHANT_REGISTRY", "issuer": "Departamento de Hacienda", "refLast4": "5678", "expiresOn": None},
            {"type": "REPRESENTATIVE_ID", "issuer": "DTOP", "refLast4": None, "expiresOn": None}], "expiresOn": "2028-12-31"}]
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(300)
        open_org(pg, "Agencia Ficticia Cuidar Bien")
        pg.get_by_test_id("identity-revoke").click()
        pg.get_by_test_id("confirm-reason").fill("corto")
        pg.get_by_test_id("confirm-action").click()
        assert not posts(be, "/revoke")
        pg.get_by_test_id("confirm-reason").fill("Registro de Comerciante vencido (dato ficticio).")
        shot(pg, "i12_revocar_confirmar", full=False)
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_text(re.compile("Se pausaron 2 ofertas publicadas"))).to_be_visible()
        expect(pg.get_by_test_id("identity-state")).to_have_text("Sin verificación vigente")
        assert status_of(be, 1) == ("PAUSED", "IDENTITY", None) and status_of(be, 2) == ("PAUSED", "IDENTITY", None)
        ctx.close()
        assert not errs, errs
        return ["solo últimos 4 caracteres", "sin vencimiento bloqueado sin petición", "POST exacto (metadatos)", "revocar con motivo; «Se pausaron 2» lo dice el servidor"]

    def f12(b):
        """Productos solo lectura; independiente sin Network; ningún PUT a productos en ninguna prueba."""
        ctx, pg, be, errs = open_page(b, "/platform/organizations")
        open_org(pg, "Hogar Ficticio Solo Network")
        expect(pg.get_by_test_id("product-care")).to_have_text("No activo")
        expect(pg.get_by_test_id("product-network")).to_have_text("Activo")
        expect(pg.get_by_test_id("products-readonly")).to_contain_text("Solo lectura")
        assert pg.get_by_test_id("products-card").get_by_role("button").count() == 0
        assert pg.get_by_test_id("products-card").get_by_role("checkbox").count() == 0
        shot(pg, "i13_ficha_productos_identidad", full=False)
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(300)
        open_org(pg, "Cuidadora Independiente Ficticia")
        expect(pg.get_by_test_id("product-network")).to_have_text("No disponible para esta modalidad")
        expect(pg.get_by_test_id("identity-not-available")).to_be_visible()
        assert not [r for r in be.log if "/network-identity" in r["path"] and ORG_I in r["path"]]
        ctx.close()
        assert not errs, errs
        return ["Care/Network leídos del servidor", "sin botones ni interruptores", "independiente: Network no disponible y sin consulta de identidad"]

    def f13(b):
        """Listas truncadas: aviso y «200 o más» (sin extrapolar)."""
        ctx, pg, be, errs = open_page(b, "/platform/network", {"truncated": True})
        expect(pg.get_by_test_id("truncated")).to_have_count(1)
        expect(pg.get_by_test_id("ind-offers-value")).to_have_text("200 o más")
        expect(pg.get_by_text("Parcial: lista truncada").first).to_be_visible()
        shot(pg, "i14_truncada", full=False)
        pg.goto(BASE + "/platform/network/ofertas")
        expect(pg.get_by_test_id("truncated")).to_be_visible()
        ctx.close()
        assert not errs, errs
        return ["aviso de lista truncada", "«200 o más»", "ofertas: aviso A6"]

    def f14(b):
        """Estados C8: N1 no desplegado (404) y sin conexión; productos siguen leyéndose."""
        ctx, pg, be, errs = open_page(b, "/platform/network", {"n1Missing": True})
        expect(pg.get_by_test_id("load-unavailable")).to_contain_text("no está disponible en este servidor")
        pg.goto(BASE + "/platform/organizations")
        open_org(pg, "Agencia Ficticia Cuidar Bien")
        expect(pg.get_by_test_id("identity-card").get_by_test_id("load-unavailable")).to_be_visible()
        expect(pg.get_by_test_id("product-network")).to_have_text("Activo")
        ctx.close()
        ctx, pg, be, errs2 = open_page(b, "/platform/network/reportes", {"offline": True})
        expect(pg.get_by_test_id("load-offline")).to_be_visible()
        ctx.close()
        assert not errs, errs
        return ["404 → «no está disponible en este servidor» (no «apagado»)", "identidad 404 en la ficha; productos sí", "sin conexión"]

    def f15(b):
        """R2: límites cambiados por otra persona mientras se editaban → no se pisan; diálogo bloqueado tras un rechazo."""
        ctx, pg, be, errs = open_page(b, "/platform/network/limites")
        be.settings.update({"maxActiveOffersPerOrg": 35, "updatedAt": "2026-12-14T22:00:00Z"})
        pg.get_by_test_id("limit-reportPauseThreshold").fill("3")
        pg.get_by_test_id("limits-save").click()
        expect(pg.get_by_role("alert")).to_contain_text("Otra persona de Central")
        expect(pg.get_by_test_id("limit-maxActiveOffersPerOrg")).to_have_value("35")
        expect(pg.get_by_test_id("limit-reportPauseThreshold")).to_have_value("3")
        assert not [r for r in be.log if r["method"] == "PUT"]
        # Segundo cambio ajeno con la confirmación ya abierta: tampoco se pisa.
        pg.get_by_test_id("limits-save").click()
        expect(pg.get_by_test_id("confirm-effect")).to_contain_text("2 → 3")
        be.settings.update({"maxActiveApplicationsPerCaregiver": 25, "updatedAt": "2026-12-14T22:30:00Z"})
        maybe_reason(pg)
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_role("dialog")).to_contain_text("mientras confirmabas")
        expect(pg.get_by_test_id("confirm-action")).to_be_disabled()
        assert not [r for r in be.log if r["method"] == "PUT"]
        pg.get_by_role("dialog").get_by_role("button", name="Cerrar", exact=True).last.click()
        expect(pg.get_by_test_id("limit-maxActiveApplicationsPerCaregiver")).to_have_value("25")
        expect(pg.get_by_test_id("limit-reportPauseThreshold")).to_have_value("3")
        pg.goto(BASE + f"/platform/network/ofertas/{O[9]}?organizacion={ORG_B}")
        if AUDIT:  # con A9 no se ofrece; el bloqueo tras un rechazo se prueba con la otra pestaña que cierra antes
            pg.goto(BASE + f"/platform/network/ofertas/{O[1]}?organizacion={ORG_A}")
            pg.get_by_test_id("action-CLOSE").click()
            be.offer_action(O[1], "CLOSE", "Cerrada por otra persona de Central (ficticio).")
            maybe_reason(pg, "Cierre de prueba simultáneo (ficticio).")
            pg.get_by_test_id("confirm-action").click()
        else:
            act(pg, "CLOSE")
        expect(pg.get_by_role("dialog")).to_contain_text("ya no aplica")
        expect(pg.get_by_test_id("confirm-action")).to_be_disabled()
        ctx.close()
        assert not errs, errs
        return ["cambio ajeno detectado antes de confirmar, conservando solo lo editado, sin PUT", "cambio ajeno con la confirmación abierta, sin PUT", "botón de confirmar desactivado tras NETWORK_ACTION_INVALID"]

    # ------------------------------------------------------------------------------------------ N5A (212/213)
    def f16(b):
        """N5A · moderación con motivo obligatorio, sin datos de contacto; mantener en bloque; revisión visible."""
        ctx, pg, be, errs = open_page(b, "/platform/network/reportes")
        grp = pg.get_by_test_id("report-group").filter(has_text="Acompañante en Caguas")
        grp.get_by_test_id("report-item").first.get_by_test_id("uphold").click()
        expect(pg.get_by_test_id("reason-note")).to_contain_text("queda registrado")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_role("dialog")).to_contain_text("mínimo 10")
        pg.get_by_test_id("confirm-reason").fill("La organización pidió pagar al 787-555-0101 por adelantado")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_role("dialog")).to_contain_text("Quita el teléfono")
        assert not posts(be, "/review")
        shot(pg, "i16_motivo_con_telefono", full=False)
        pg.get_by_test_id("confirm-reason").fill("Pedían dinero por adelantado para reservar el turno.")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_text(re.compile("Reporte mantenido"))).to_be_visible()
        bodies = [r["body"] for r in posts(be, "/review")]
        assert bodies == [{"decision": "UPHELD", "reason": "Pedían dinero por adelantado para reservar el turno."}], bodies
        assert [d["batchOfReportId"] is not None for d in be.decisions] == [False, True, True], be.decisions
        pg.get_by_test_id("tab-UPHELD").click()
        rev = pg.get_by_test_id("report-review")
        expect(rev.first).to_contain_text("por central.ficticia@example.invalid")
        expect(pg.get_by_test_id("report-review").filter(has_text="en bloque")).to_have_count(2)
        expect(pg.get_by_test_id("report-review").filter(has_text="Sin motivo registrado")).to_have_count(1)  # el mantenido antes de N5A
        shot(pg, "i17_mantenidos_con_motivo", full=False)
        ctx.close()
        assert not errs, errs
        return ["sin motivo no se envía", "motivo con teléfono bloqueado antes del servidor", "POST {decision, reason}", "una decisión por reporte, dos en bloque", "revisión con persona, fecha y motivo; la anterior dice «sin motivo»"]

    def f17(b):
        """N5A · auditoría: cuatro fuentes, día sin hora, filtros, «Cargar más» sin duplicados, historial de la oferta; A10 con una oferta antigua."""
        ctx, pg, be, errs = open_page(b, "/platform/network/auditoria", {"manyAudit": True})
        expect(pg.get_by_test_id("audit-item")).to_have_count(50)
        for src in ("EVENT", "IDENTITY", "PRODUCT"):
            assert pg.locator(f'[data-testid="audit-item"][data-source="{src}"]').count() >= 1, src
        day = pg.locator('[data-testid="audit-item"]').filter(has_text="retenida por reportes").get_by_test_id("audit-when")
        expect(day).to_have_text(re.compile(r"^\d{1,2} \w+\.? 2026$"))
        old = pg.locator('[data-testid="audit-item"]').filter(has_text="anterior a la auditoría")
        expect(old.first).to_contain_text("Sin motivo (anterior a la auditoría de Central)")
        shot(pg, "i18_auditoria", full=False)
        pg.get_by_test_id("audit-more").click(); expect(pg.get_by_test_id("audit-item")).to_have_count(100)
        pg.get_by_test_id("audit-more").click(); expect(pg.get_by_test_id("audit-item")).to_have_count(135)
        expect(pg.get_by_test_id("audit-more")).to_have_count(0)
        keys = pg.evaluate("[...document.querySelectorAll('[data-testid=audit-item]')].map((e) => e.innerText)")
        assert len(keys) == 135
        cursors = [r["query"].get("cursor") for r in be.log if r["path"] == "/platform/network/audit"]
        assert len([c for c in cursors if c]) == 2 and len(set(c for c in cursors if c)) == 2, cursors
        pg.get_by_test_id("audit-source").select_option("PRODUCT")
        expect(pg.get_by_test_id("audit-item")).to_have_count(1)
        # R2: volver al filtro anterior reinicia la paginación (no se pegan páginas viejas a una lista nueva).
        pg.get_by_test_id("audit-source").select_option("")
        expect(pg.get_by_test_id("audit-item")).to_have_count(50)
        expect(pg.get_by_test_id("audit-more")).to_be_visible()
        assert any(r["query"].get("sources") == "PRODUCT" for r in be.log if r["path"] == "/platform/network/audit")
        ctx.close()
        # A10: oferta antigua fuera de las 200 más recientes, abierta desde su reporte y moderada; su historial aparece.
        ctx, pg, be, errs2 = open_page(b, f"/platform/network/reportes?oferta={uid(113)}", {"truncated": True, "oldOffer": True})
        expect(pg.get_by_test_id("report-group")).to_have_count(1)
        assert any(r["query"].get("offerId") == uid(113) for r in be.log if r["path"] == "/platform/network/flags")
        pg.get_by_test_id("report-offer-link").click()
        expect(pg).to_have_url(re.compile(rf"/platform/network/ofertas/{uid(113)}$"))
        expect(pg.get_by_role("heading", name="Oferta antigua para moderar")).to_be_visible()
        assert len([o for o in be.offers if o["status"] != "DRAFT"]) > 200
        act(pg, "PAUSE", "Retención de una oferta antigua reportada (ficticio).")
        expect(pg.get_by_test_id("offer-status")).to_have_text("En pausa")
        expect(pg.get_by_test_id("offer-history").get_by_test_id("audit-item").first).to_contain_text("Retención de una oferta antigua reportada")
        shot(pg, "i19_oferta_antigua_historial", full=False)
        ctx.close()
        assert not errs and not errs2, errs + errs2
        return ["cuatro fuentes; retención por reportes solo con el día", "decisión anterior sin motivo dicha con honestidad", "50 + 50 + 35 con cursores distintos y sin repetir", "filtro de fuente enviado al servidor", "A10: oferta antigua (más de 200) abierta por id desde su reporte, retenida y en su historial"]

    def f18(b):
        """N5A · límites con motivo, versión leída y enlace a su historial en Auditoría."""
        ctx, pg, be, errs = open_page(b, "/platform/network/limites")
        pg.get_by_test_id("limit-maxActiveOffersPerOrg").fill("45")
        pg.get_by_test_id("limits-save").click()
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_role("dialog")).to_contain_text("mínimo 10")
        maybe_reason(pg, "Ampliación del piloto con más organizaciones (ficticio).")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_text("Límites actualizados.")).to_be_visible()
        put = [r["body"] for r in be.log if r["method"] == "PUT"][-1]
        assert put["reason"].startswith("Ampliación") and put["expectedUpdatedAt"] == "2026-12-01T13:00:00Z", put
        pg.get_by_role("link", name="ver en Auditoría").click()
        expect(pg.get_by_test_id("audit-change").first).to_contain_text("Ofertas activas por organización: 30 → 45")
        expect(pg.get_by_test_id("audit-reason").first).to_contain_text("Ampliación del piloto")
        shot(pg, "i20_limites_en_auditoria", full=False)
        ctx.close()
        assert not errs, errs
        return ["motivo obligatorio", "PUT con motivo y versión leída", "cambio visible en Auditoría con antes → después y motivo"]

    def f20(b):
        """R2 · si falla la lectura de capacidades no se cae en silencio al modo N4: error con reintento, y luego todo normal."""
        ctx, pg, be, errs = open_page(b, "/platform/network/reportes", {"settings500": 1})
        expect(pg.get_by_test_id("load-error")).to_be_visible()
        expect(pg.get_by_test_id("report-group")).to_have_count(0)
        assert not posts(be, "/review")
        pg.get_by_role("button", name="Intentar de nuevo").click()
        expect(pg.get_by_test_id("report-group").first).to_be_visible()
        pg.get_by_test_id("report-group").filter(has_text="Acompañante en Caguas").get_by_test_id("dismiss").first.click()
        expect(pg.get_by_test_id("confirm-reason-code" if N5B else "confirm-reason")).to_be_visible()
        ctx.close()
        assert not [e for e in errs if "500" not in e], errs
        return ["error de capacidades → «No pudimos cargar» con reintento, sin pantallas en modo N4", "al reintentar, el motivo vuelve a pedirse"]

    def f19(b):
        """Compatibilidad: el frontend N5A con un backend sin 212 se comporta como N4 y no envía nada nuevo."""
        ctx, pg, be, errs = open_page(b, "/platform/network/reportes", {"auditV2": False})
        pg.get_by_test_id("report-group").filter(has_text="Acompañante en Caguas").get_by_test_id("dismiss").first.click()
        expect(pg.get_by_test_id("confirm-reason")).to_have_count(0)
        expect(pg.get_by_test_id("reason-note")).to_contain_text("no admite un motivo")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_text("Reporte descartado.")).to_be_visible()
        pg.goto(BASE + "/platform/network/auditoria")
        expect(pg.get_by_test_id("audit-gaps")).to_be_visible()
        pg.goto(BASE + f"/platform/network/ofertas/{O[1]}?organizacion={ORG_A}")
        expect(pg.get_by_test_id("offer-history")).to_have_count(0)
        sent = json.dumps([r for r in be.log if r["method"] in ("POST", "PUT")] + [r["query"] for r in be.log])
        assert '"reason"' not in json.dumps([r["body"] for r in posts(be, "/review")]) and "offerId" not in sent and not any(r["path"] == "/platform/network/audit" for r in be.log), sent[:400]
        assert not any(re.match(r"^/platform/network/offers/[0-9a-f-]{36}$", r["path"]) for r in be.log)
        ctx.close()
        assert not errs, errs
        return ["sin campo de motivo ni texto de «registrado»", "cuerpo estricto {decision}", "auditoría con los huecos de N4", "sin /audit, sin offerId ni oferta por id"]

    # ------------------------------------------------------------------------------------------ N5B (214)
    def f21(b):
        """N5B · motivo por categoría: obligatoria, «Otro» exige nota, categoría de la acción, cuerpo {reasonCode, reasonNote}; nombre detectado con su palabra."""
        ctx, pg, be, errs = open_page(b, f"/platform/network/ofertas/{O[1]}?organizacion={ORG_A}")
        pg.get_by_test_id("action-PAUSE").click()
        opts = pg.get_by_test_id("confirm-reason-code").locator("option").all_inner_texts()
        assert opts[1:] == ["Pago o condiciones engañosas", "Contenido inapropiado o discriminatorio", "Datos de contacto fuera de la plataforma",
                            "Información falsa o incompleta", "Identidad de la organización en revisión", "A petición de la organización", "Otro motivo"], opts
        expect(pg.get_by_test_id("confirm-reason")).to_have_count(0)
        expect(pg.get_by_test_id("reason-note")).to_contain_text("la categoría y, si la escribes, tu nota")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_role("dialog")).to_contain_text("Elige una categoría.")
        pg.get_by_test_id("confirm-reason-code").select_option("OTRO")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_role("dialog")).to_contain_text("al menos 10")
        pg.get_by_test_id("confirm-reason-note").fill("Hablé con Zuleika sobre la oferta")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_role("dialog").get_by_role("alert")).to_contain_text("«Zuleika» parece un nombre propio")
        expect(pg.get_by_role("dialog").get_by_role("alert")).not_to_contain_text("registrad")
        shot(pg, "i21_motivo_categoria_nombre", full=False)
        assert not be.decisions
        pg.get_by_test_id("confirm-reason-code").select_option("PAGO_ENGANOSO")
        pg.get_by_test_id("confirm-reason-note").fill("")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_test_id("offer-status")).to_have_text("En pausa")
        body = posts(be, "/action")[-1]["body"]
        assert body == {"action": "PAUSE", "reasonCode": "PAGO_ENGANOSO"}, body
        expect(pg.get_by_test_id("offer-history").get_by_test_id("audit-reason").first).to_contain_text("Pago o condiciones engañosas")
        # Liberar solo ofrece categorías de liberar.
        pg.get_by_test_id("action-RESUME").click()
        opts2 = pg.get_by_test_id("confirm-reason-code").locator("option").all_inner_texts()
        assert opts2[1:] == ["Revisión completada sin problemas", "La organización corrigió la oferta", "A petición de la organización", "Otro motivo"], opts2
        pg.get_by_test_id("confirm-reason-code").select_option("OTRO")
        pg.get_by_test_id("confirm-reason-note").fill("La organización envió aclaraciones por escrito")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_test_id("offer-status")).to_have_text("Publicada")
        assert posts(be, "/action")[-1]["body"] == {"action": "RESUME", "reasonCode": "OTRO", "reasonNote": "La organización envió aclaraciones por escrito"}
        ctx.close()
        # Reportes: descartar solo con categorías de descartar; mantener envía su categoría.
        ctx, pg, be, errs2 = open_page(b, "/platform/network/reportes")
        pg.get_by_test_id("report-group").filter(has_text="Acompañante en Caguas").get_by_test_id("dismiss").first.click()
        assert pg.get_by_test_id("confirm-reason-code").locator("option").all_inner_texts()[1:] == ["Sin evidencia suficiente tras revisar", "La oferta no incumple las normas", "Reporte duplicado de otro ya revisado", "Otro motivo"]
        pg.get_by_test_id("confirm-reason-code").select_option("SIN_EVIDENCIA")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_text("Reporte descartado.")).to_be_visible()
        assert posts(be, "/review")[-1]["body"]["reasonCode"] == "SIN_EVIDENCIA"
        ctx.close()
        assert not errs and not errs2, errs + errs2
        return ["categorías propias de cada decisión", "sin categoría / «Otro» sin nota: bloqueado antes del servidor",
                "nombre de una cuidadora: el servidor lo rechaza y la pantalla dice qué palabra", "POST {action, reasonCode[, reasonNote]} y historial con la categoría"]

    def f22(b):
        """N5B · A6: ofertas de 50 en 50 hasta el final, sin repetir; foco y anuncio; sin aviso de truncado; filtro en cada página."""
        ctx, pg, be, errs = open_page(b, "/platform/network/ofertas", {"truncated": True})
        rows = pg.get_by_test_id("offer-table").locator("tbody tr")
        expect(rows).to_have_count(50)
        expect(pg.get_by_test_id("truncated")).to_have_count(0)
        total = len([o for o in be.offers if o["status"] != "DRAFT"])
        loaded = 50
        while pg.get_by_test_id("offers-more").count():
            pg.get_by_test_id("offers-more").click()
            loaded = min(loaded + 50, total)
            expect(rows).to_have_count(loaded)
        assert loaded == total > 200, (loaded, total)
        titles = rows.locator("td:first-child a").all_inner_texts()
        assert len(titles) == len(set(titles)) == total
        # El foco se mueve en el siguiente cuadro (requestAnimationFrame): se espera a que llegue, sin depender del tiempo.
        pg.wait_for_function("t => document.activeElement && document.activeElement.innerText === t", arg=titles[200], timeout=5000)
        focused = pg.evaluate("document.activeElement && document.activeElement.innerText")
        assert focused == titles[200], (focused, titles[200])
        expect(pg.get_by_test_id("offers-more-announce")).to_contain_text("no hay más")
        reqs = [r["query"] for r in be.log if r["path"] == "/platform/network/offers"]
        assert all(q.get("limit") == "50" for q in reqs) and len([q for q in reqs if q.get("cursor")]) == len(reqs) - 1, reqs
        shot(pg, "i22_ofertas_paginadas", full=False)
        pg.get_by_test_id("filter-status").select_option("PAUSED")
        expect(rows).to_have_count(len([o for o in be.offers if o["status"] == "PAUSED"]))
        expect(pg.get_by_test_id("offers-more")).to_have_count(0)
        ctx.close()
        ctx, pg, be, errs2 = open_page(b, "/platform/network/ofertas", {"truncated": True}, viewport=MOBILE, scale=2)
        expect(pg.get_by_test_id("offer-card")).to_have_count(50)
        pg.get_by_test_id("offers-more").click()
        expect(pg.get_by_test_id("offer-card")).to_have_count(100)
        shot(pg, "i22m_ofertas_paginadas_movil", full=False)
        ctx.close()
        assert not errs and not errs2, errs + errs2
        return [f"{total} ofertas cargadas de 50 en 50, sin repetir", "foco en la primera nueva y anuncio", "sin aviso de lista truncada", "filtros con paginación nueva"]

    def f23(b):
        """N5B · A5: pestaña Identidades, días en fecha de PR y avisos enviados; el aviso de la campana abre la lista; tile en el resumen."""
        scen = {"notifs": {"items": [{"id": "n9", "type": "NETWORK_IDENTITY_EXPIRING_CENTRAL", "summary": "x", "relatedEntityType": "organization", "relatedEntityId": ORG_B,
                                       "careRecipientId": None, "shiftId": None, "workerMembershipId": None, "createdAt": "2026-12-14T10:00:00Z", "readAt": None}], "nextCursor": None}}
        ctx, pg, be, errs = open_page(b, "/platform", scen, viewport=MOBILE, scale=2)
        pg.get_by_role("button", name=re.compile("otificaci", re.I)).first.click()
        pg.get_by_text("La identidad verificada de una organización de Network está por vencer").click()
        expect(pg).to_have_url(re.compile(r"/platform/network/identidades$"))
        items = pg.get_by_test_id("identity-item")
        expect(items).to_have_count(3)
        expect(items.nth(0).get_by_test_id("identity-days")).to_have_text("Venció hace 4 días")
        expect(items.nth(1).get_by_test_id("identity-days")).to_have_text("Vence en 5 días")
        expect(items.nth(1).get_by_test_id("identity-alerts")).to_contain_text("Central: Aviso a 30 días · Aviso a 7 días · Organización: Aviso a 30 días · Aviso a 7 días")
        expect(items.nth(0).get_by_test_id("identity-alerts")).to_contain_text("1 oferta pausada por identidad")
        shot(pg, "i23_identidades_movil", full=False)
        pg.get_by_test_id("identity-window").select_option("60")
        expect(items).to_have_count(4)
        assert any(r["query"].get("days") == "60" for r in be.log if r["path"] == "/platform/network/identity-expiring")
        pg.goto(BASE + "/platform/network")
        expect(pg.get_by_test_id("ind-identity-expiring-value")).to_have_text("3")
        ctx.close()
        assert not errs, errs
        return ["aviso de la campana → Identidades", "vencida / días restantes / avisos enviados", "ventana de días enviada al servidor", "indicador en el resumen"]

    def f24(b):
        """N5B · auditoría: una fila que llega tarde (transacción larga) se señala con aviso y se recarga desde el principio."""
        ctx, pg, be, errs = open_page(b, "/platform/network/auditoria", {"manyAudit": True, "lateRow": True})
        expect(pg.get_by_test_id("audit-item")).to_have_count(50)
        expect(pg.get_by_test_id("audit-late")).to_have_count(0)
        pg.get_by_test_id("audit-more").click()
        expect(pg.get_by_test_id("audit-item")).to_have_count(100)
        expect(pg.get_by_test_id("audit-late")).to_be_visible()
        expect(pg.get_by_test_id("audit-late-bottom")).to_be_visible()
        expect(pg.get_by_test_id("audit-announce")).to_contain_text("Recarga desde el principio")
        shot(pg, "i24_auditoria_tardia", full=False)
        pg.get_by_test_id("audit-late-reload").click()
        expect(pg.get_by_test_id("audit-item")).to_have_count(50)
        expect(pg.get_by_test_id("audit-late")).to_have_count(0)
        expect(pg.get_by_test_id("audit-item").first).to_contain_text("Oferta vencida")
        asof = [json.loads(__import__("base64").urlsafe_b64decode(r["query"]["cursor"] + "==")) for r in be.log if r["path"] == "/platform/network/audit" and r["query"].get("cursor")]
        assert asof and all("asOf" in c for c in asof), asof
        ctx.close()
        assert not errs, errs
        return ["sin aviso mientras cuadra", "aviso al detectar una fila tardía", "recargar desde el principio la muestra en su lugar", "el cursor lleva asOf"]

    def f26(b):
        """N5B · revisión R2: foco en el primer reporte nuevo (por id, aunque se agrupe en una oferta ya cargada); auditoría: recargar
        lleva el foco a la primera fila y lo anuncia; un cursor caducado (más de 30 min) vuelve al principio con su explicación."""
        ctx, pg, be, errs = open_page(b, "/platform/network/reportes", {"manyReports": True})
        # N5D: los grupos con más de tres reportes se muestran plegados (dos visibles y «Ver N más»); se despliegan para contar.
        for t in pg.get_by_test_id("report-group-toggle").all():
            t.click()
        expect(pg.get_by_test_id("report-item")).to_have_count(50)
        pg.get_by_test_id("reports-more").click()
        expect(pg.get_by_test_id("report-item")).to_have_count(100)
        page2_first = [r for r in sorted([r for r in be.reports if r["status"] == "PENDING"], key=lambda r: (r["createdAt"], r["id"]), reverse=True)][50]["id"]
        pg.wait_for_function(f"document.activeElement && document.activeElement.dataset.reportId === '{page2_first}'")
        shot(pg, "i26_reportes_foco", full=False)
        ctx.close()
        ctx, pg, be, errs2 = open_page(b, "/platform/network/auditoria", {"manyAudit": True, "lateRow": True})
        pg.get_by_test_id("audit-more").click()
        expect(pg.get_by_test_id("audit-late-bottom")).to_be_visible()
        pg.get_by_test_id("audit-late-bottom").get_by_role("button").click()
        expect(pg.get_by_test_id("audit-item")).to_have_count(50)
        pg.wait_for_function("document.activeElement && document.activeElement.dataset.testid === 'audit-item'")
        expect(pg.get_by_test_id("audit-announce")).to_have_text("Lista recargada desde el principio.")
        ctx.close()
        ctx, pg, be, errs3 = open_page(b, "/platform/network/auditoria", {"manyAudit": True, "auditExpired": True})
        pg.get_by_test_id("audit-more").click()
        expect(pg.get_by_test_id("audit-announce")).to_contain_text("Pasó más de media hora")
        expect(pg.get_by_test_id("audit-restarted")).to_contain_text("Pasó más de media hora")
        expect(pg.get_by_test_id("audit-item")).to_have_count(50)
        pg.get_by_test_id("audit-more").click()
        expect(pg.get_by_test_id("audit-item")).to_have_count(100)
        expect(pg.get_by_test_id("audit-restarted")).to_have_count(0)
        ctx.close()
        assert not errs and not errs2 and not errs3, errs + errs2 + errs3
        return ["foco en el primer reporte nuevo por id", "recargar auditoría: foco en la primera fila y anuncio", "cursor caducado: vuelve al principio y lo explica"]

    def f25(b):
        """N5B · compatibilidad: el frontend N5B con un backend de N5A (sin 214) se comporta como N5A."""
        ctx, pg, be, errs = open_page(b, f"/platform/network/ofertas/{O[1]}?organizacion={ORG_A}", {"n5b": False})
        pg.get_by_test_id("action-PAUSE").click()
        expect(pg.get_by_test_id("confirm-reason-code")).to_have_count(0)
        pg.get_by_test_id("confirm-reason").fill(REASON)
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_test_id("offer-status")).to_have_text("En pausa")
        assert posts(be, "/action")[-1]["body"] == {"action": "PAUSE", "reason": REASON}
        expect(pg.get_by_role("link", name="Identidades")).to_have_count(0)
        pg.goto(BASE + "/platform/network/ofertas")
        expect(pg.get_by_test_id("offer-table").locator("tbody tr").first).to_be_visible()
        pg.goto(BASE + "/platform/network/identidades")
        expect(pg.get_by_test_id("identities-unavailable")).to_be_visible()
        sent = [r for r in be.log if r["path"].startswith("/platform/network")]
        assert not any("limit" in r["query"] and r["path"] in ("/platform/network/offers", "/platform/network/flags") for r in sent)
        assert not any(r["path"] == "/platform/network/identity-expiring" for r in sent)
        ctx.close()
        assert not errs, errs
        return ["motivo de texto libre como en N5A", "listas sin limit/cursor", "sin pestaña ni petición de identidades"]

    # Con N5B, F3 (motivo de texto libre) se sustituye por F21 (motivo por categoría).
    for name, fn in ([("F1 permisos", f1), ("F2 resumen e indicadores", f2)] + ([] if N5B else [("F3 retener con motivo", f3)]) + [("F4 liberar vigente y vencida", f4),
                     ("F5 rechazo del servidor", f5), ("F6 cerrar y vencidas", f6), ("F7 reportes y moderación", f7), ("F8 descartar y ya revisado", f8),
                     ("F9 aviso a Central", f9), ("F10 límites", f10), ("F11 identidad", f11), ("F12 productos solo lectura", f12),
                     ("F14 estados C8", f14), ("F15 correcciones R2", f15)]
                    # Con N5B, F13 (listas truncadas de 200) y F16/F18 (cuerpos de texto libre de N5A) se sustituyen por F21–F25.
                    + ([] if N5B else [("F13 listas truncadas", f13)])
                    + ([("F17 auditoría y oferta antigua A10 (N5A)", f17), ("F20 error de capacidades (R2 N5A)", f20)] if AUDIT else [])
                    + ([("F16 moderación con motivo (N5A)", f16), ("F18 límites con motivo (N5A)", f18)] if AUDIT and not N5B else [])
                    + ([("F21 motivo por categoría (N5B)", f21), ("F22 ofertas paginadas (N5B)", f22), ("F23 identidades por vencer (N5B)", f23),
                        ("F24 auditoría: filas tardías (N5B)", f24), ("F25 compatibilidad con backend de N5A (N5B)", f25), ("F26 foco y cursor caducado (R2 N5B)", f26)] if N5B else [])
                    + ([] if AUDIT else [("F19 compatibilidad con backend sin 212 (N5A)", f19)])):
        flow(name, fn)
    # Comprobaciones sobre TODAS las peticiones de todas las pruebas.
    flat = [r for log in ALL_LOGS for r in log]
    product_writes = [r for r in flat if r["path"].endswith("/products") and r["method"] != "GET"]
    reporter = [r for r in flat if re.search(r"reporter", json.dumps(r), re.I)]
    results.append({"flujo": "Global: ninguna escritura de productos ni datos de quien reporta en las peticiones",
                     "resultado": "OK" if not product_writes and not reporter else "FALLA", "pasos": [f"peticiones revisadas: {len(flat)}"]})
    (OUT / "interaccion.json").write_text(json.dumps(results, ensure_ascii=False, indent=1))
    for r in results:
        print(r["resultado"], "·", r["flujo"], "" if r["resultado"] == "OK" else r.get("error", ""))
    return all(r["resultado"] == "OK" for r in results)


# ================================================================================================== capturas
def before_confirm(action):
    return lambda pg: pg.get_by_test_id(f"action-{action}").click()


SCREENS = [
    ("C01_resumen", "/platform/network", None, None),
    ("C01b_resumen_truncado", "/platform/network", {"truncated": True}, None),
    ("C02_ofertas", "/platform/network/ofertas", None, None),
    ("C02b_ofertas_vacia", f"/platform/network/ofertas?organizacion={ORG_K}", None, None),
    ("C02c_oferta_publicada", f"/platform/network/ofertas/{O[1]}?organizacion={ORG_A}", None, None),
    ("C02d_retener_confirmar", f"/platform/network/ofertas/{O[1]}?organizacion={ORG_A}", None, before_confirm("PAUSE")),
    ("C02e_retenida_reportes", f"/platform/network/ofertas/{O[3]}?organizacion={ORG_A}", None, None),
    ("C02f_liberar_confirmar", f"/platform/network/ofertas/{O[4]}?organizacion={ORG_B}", None, before_confirm("RESUME")),
    ("C02g_cerrada_org_confirmar", f"/platform/network/ofertas/{O[8]}?organizacion={ORG_A}", None, before_confirm("CLOSE")),
    ("C02h_vencida_con_aceptacion", f"/platform/network/ofertas/{O[10]}?organizacion={ORG_A}", None, None),
    ("C02i_no_encontrada", f"/platform/network/ofertas/{uid(999)}", None, None),
    ("C03_reportes", "/platform/network/reportes", None, None),
    ("C03b_mantener_confirmar", "/platform/network/reportes", None, lambda pg: pg.get_by_test_id("report-group").filter(has_text="Acompañante en Caguas").get_by_test_id("uphold").first.click()),
    ("C03c_reportes_mantenidos", "/platform/network/reportes?estado=UPHELD", None, None),
    ("C03d_reportes_de_una_oferta", f"/platform/network/reportes?oferta={O[3]}", None, None),
    ("C04_ficha_identidad", "/platform/organizations", None, lambda pg: open_org(pg, "Agencia Ficticia Cuidar Bien")),
    ("C04b_ficha_sin_identidad", "/platform/organizations", None, lambda pg: (open_org(pg, "Agencia Ficticia Sin Identidad"), pg.get_by_test_id("identity-start").click())),
    ("C04c_ficha_independiente", "/platform/organizations", None, lambda pg: open_org(pg, "Cuidadora Independiente Ficticia")),
    ("C06_limites", "/platform/network/limites", None, None),
    ("C07_auditoria", "/platform/network/auditoria", None, None),
    ("C08a_n1_no_disponible", "/platform/network", {"n1Missing": True}, None),
    ("C08b_sin_conexion", "/platform/network/ofertas", {"offline": True}, None),
    ("C09_aviso", "/platform", None, lambda pg: (pg.get_by_role("button", name=re.compile("otificaci", re.I)).first.click(), pg.wait_for_timeout(1200))),
]
if AUDIT:
    SCREENS += [
        ("D01_auditoria", "/platform/network/auditoria", {"manyAudit": True}, None),
        ("D02_oferta_historial", f"/platform/network/ofertas/{O[3]}", None, None),
        ("D03_mantener_con_motivo", "/platform/network/reportes", None, lambda pg: (pg.get_by_test_id("report-group").filter(has_text="Acompañante en Caguas").get_by_test_id("uphold").first.click(),
                                                                                   fill_reason(pg, "Pedían dinero por adelantado para reservar el turno."))),
        ("D04_reportes_mantenidos_revision", "/platform/network/reportes?estado=UPHELD", None, None),
        ("D05_oferta_antigua", f"/platform/network/ofertas/{uid(113)}", {"truncated": True, "oldOffer": True}, None),
        ("D06_limites_con_motivo", "/platform/network/limites", None, lambda pg: (pg.get_by_test_id("limit-maxActiveOffersPerOrg").fill("45"), pg.get_by_test_id("limits-save").click())),
    ]
if N5B:
    SCREENS += [
        ("E01_identidades", "/platform/network/identidades", None, None),
        ("E02_ofertas_paginadas", "/platform/network/ofertas", {"truncated": True}, lambda pg: pg.get_by_test_id("offers-more").click()),
        ("E03_motivo_categoria", f"/platform/network/ofertas/{O[1]}?organizacion={ORG_A}", None,
         lambda pg: (pg.get_by_test_id("action-PAUSE").click(), pg.get_by_test_id("confirm-reason-code").select_option("OTRO"), pg.get_by_test_id("confirm-action").click())),
        ("E04_motivo_nombre", f"/platform/network/ofertas/{O[1]}?organizacion={ORG_A}", None,
         lambda pg: (pg.get_by_test_id("action-PAUSE").click(), pg.get_by_test_id("confirm-reason-code").select_option("OTRO"),
                     pg.get_by_test_id("confirm-reason-note").fill("Hablé con Zuleika sobre la oferta"), pg.get_by_test_id("confirm-action").click())),
        ("E05_auditoria_tardia", "/platform/network/auditoria", {"manyAudit": True, "lateRow": True}, lambda pg: pg.get_by_test_id("audit-more").click()),
        ("E06_reportes_paginados", "/platform/network/reportes", {"truncated": True, "oldOffer": True}, None),
    ]
KEY_SCREENS = ("E01_identidades", "E02_ofertas_paginadas", "E03_motivo_categoria", "E05_auditoria_tardia", "C01_resumen", "C02_ofertas", "C02c_oferta_publicada", "C02d_retener_confirmar", "C03_reportes", "C04_ficha_identidad", "C06_limites", "C07_auditoria", "D01_auditoria", "D02_oferta_historial")


def capturas():
    errors = {}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        for vp_name, vp in (("movil", MOBILE), ("tablet", TABLET), ("escritorio", DESKTOP)):
            for name, url, scen, before in SCREENS:
                if vp_name != "movil" and name not in KEY_SCREENS:
                    continue
                ctx, pg, be, errs = open_page(b, url, scen, viewport=vp, scale=2 if vp_name == "movil" else 1)
                try:
                    if before:
                        before(pg)
                        pg.wait_for_timeout(500)
                    shot(pg, f"{vp_name}_{name}", full=vp_name == "movil" and before is None)
                except Exception as e:  # noqa: BLE001
                    errs.append(f"CAPTURA: {e}")
                errors[f"{vp_name}_{name}"] = errs
                ctx.close()
        b.close()
    (OUT / "errores_consola.json").write_text(json.dumps(errors, ensure_ascii=False, indent=1))
    bad = {k: v for k, v in errors.items() if v}
    print("capturas:", len(errors), "con errores:", len(bad), json.dumps(bad, ensure_ascii=False)[:1500])
    return not bad


# ================================================================================================== regresión (Central existente)
REGRESSION = [
    ("R01_central_inicio", "/platform", None, None),
    ("R02_central_organizaciones", "/platform/organizations", None, None),
    ("R03_central_torre", "/platform/tower", None, None),
    ("R04_central_contratos", "/platform/contracts", None, None),
    ("R05_central_ficha", "/platform/organizations", None, lambda pg: pg.locator('[data-ui="org-card"]').filter(has_text="Agencia Ficticia Cuidar Bien").get_by_role("button", name="Ver resumen").click()),
]


def regresion():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        for vp_name, vp in (("movil", MOBILE), ("escritorio", DESKTOP)):
            for name, url, scen, before in REGRESSION:
                ctx, pg, be, errs = open_page(b, url, {**(scen or {}), "notifs": {"items": [], "nextCursor": None}}, viewport=vp, scale=1)
                if before:
                    before(pg)
                    pg.wait_for_timeout(800)
                pg.wait_for_timeout(500)
                pg.screenshot(path=str(OUT / f"{vp_name}_{name}.png"))
                ctx.close()
        b.close()
    return True


# ================================================================================================== accesibilidad
CHECK_JS = (Path(__file__).parent.parent / "n2-capturas" / "accesibilidad.py").read_text().split('CHECK_JS = r"""')[1].split('"""')[0]
CHECK_JS = CHECK_JS.replace("""document.querySelectorAll('dialog[open], [role="dialog"]')""", """document.querySelectorAll('dialog[open], [role="dialog"], [role="menu"]')""")
CHECK_JS = CHECK_JS.replace("""const nav = [...document.querySelectorAll("nav")].find((n) =>""", """const nav = [...document.querySelectorAll("nav")].filter((n) => n.getBoundingClientRect().height > 0).find((n) =>""")
assert "role=\"menu\"" in CHECK_JS and "filter((n) => n.getBoundingClientRect().height > 0)" in CHECK_JS


def accesibilidad(axe_path):
    sizes = [(320, 568), (375, 667), (390, 844), (768, 1024), (1280, 800)]
    report = {"pantallas": {}, "axe_390": {}}
    problems = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        for name, url, scen, before in SCREENS:
            for w, h in sizes:
                ctx, pg, be, errs = open_page(b, url, scen, viewport=(w, h), scale=1)
                if before:
                    try:
                        before(pg); pg.wait_for_timeout(500)
                    except Exception as e:  # noqa: BLE001
                        errs.append(str(e))
                r = pg.evaluate(CHECK_JS)
                r["consola"] = errs
                report["pantallas"].setdefault(name, {})[f"{w}x{h}"] = r
                if r["overflowX"] or r["covered"] or r["small"] or errs or (r["lastBelowNav"] is not None and r["lastBelowNav"] > 0):
                    problems.append((name, f"{w}x{h}", r["overflowX"], r["covered"], r["small"], r["lastBelowNav"], errs))
                if (w, h) == (390, 844):
                    pg.add_script_tag(path=axe_path)
                    report["axe_390"][name] = pg.evaluate("""async () => { const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa'] } });
                      return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(' ')) })); }""")
                ctx.close()
        b.close()
    (OUT / "accesibilidad.json").write_text(json.dumps(report, ensure_ascii=False, indent=1))
    print("pantallas x tamaños con algún problema:", len(problems))
    for pr in problems:
        print(" ", pr)
    agg = {}
    for n, vs in report["axe_390"].items():
        for v in vs:
            for node in v["nodes"]:
                agg.setdefault(f"{v['id']} ({v['impact']})", set()).add(f"{n}: {node[-90:]}")
    print("axe:", json.dumps({k: sorted(v) for k, v in agg.items()}, ensure_ascii=False, indent=1) if agg else "sin infracciones")
    return True


ok = {"interaccion": interaccion, "capturas": capturas, "regresion": regresion}.get(MODE)
if MODE == "accesibilidad":
    accesibilidad(sys.argv[4])
elif ok:
    sys.exit(0 if ok() else 1)
