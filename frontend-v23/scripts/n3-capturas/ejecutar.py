"""
N3 · pruebas en navegador con datos FICTICIOS (N3_FICTICIO; backend simulado en fake_backend.py, fuera de src/).

  python3 ejecutar.py interaccion <salida> <url>            flujos reales con clics y aserciones; registra cada petición
  python3 ejecutar.py capturas    <salida> <url>            todas las pantallas en móvil (390), tablet (820) y escritorio (1280)
  python3 ejecutar.py regresion   <salida> <url>            portales existentes (para comparar con main: comparar.py)
  python3 ejecutar.py accesibilidad <salida> <url> <axe.js> 5 tamaños: nada tapado, 44 px, sin desplazamiento horizontal, axe-core

La app se construye con VITE_API_URL=https://api.capturas.invalid (dominio reservado que no existe).
"""
import json
import re
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
from fake_backend import ORG_C, ORG_CN, ORG_NO, TOKEN, Backend, admin_notifs, care_notifs, uid  # noqa: E402

MODE, OUT, BASE = sys.argv[1], Path(sys.argv[2]), sys.argv[3]
OUT.mkdir(parents=True, exist_ok=True)
CHROME = "/usr/bin/google-chrome"
MOBILE, TABLET, DESKTOP = (390, 844), (820, 1180), (1280, 800)
O1, O2, O3, O4, O5, O6, O7, N1 = (uid(100 + n) for n in (1, 2, 3, 4, 5, 6, 7, 11))
A = {n: uid(200 + n) for n in range(1, 14)}


def open_page(browser, url, scenario=None, viewport=MOBILE, scale=2):
    ctx = browser.new_context(viewport={"width": viewport[0], "height": viewport[1]}, device_scale_factor=scale, service_workers="block",
                              locale="es-PR", timezone_id="America/Puerto_Rico", is_mobile=viewport[0] < 700, has_touch=viewport[0] < 1000)
    ctx.add_init_script(f"sessionStorage.setItem('etnara.session.token', '{TOKEN}'); try {{ localStorage.setItem('etnara.lang', 'es'); }} catch (e) {{}}")
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "capturas.invalid" not in m.text and "Failed to load resource" not in m.text else None)
    backend = Backend(scenario)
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
                results.append({"flujo": name, "resultado": "FALLA", "error": str(e)[:500]})
            b.close()

    def f1(b):
        """Care + Network en escritorio: menú → nueva oferta → borrador → vista previa → publicar."""
        ctx, pg, be, errs = open_page(b, "/agency", viewport=DESKTOP, scale=1)
        pg.get_by_role("link", name="Ofertas de trabajo").first.click()
        expect(pg).to_have_url(re.compile(r"/agency/network$"))
        pg.get_by_test_id("new-offer").click()
        pg.get_by_test_id("f-title").fill("Cuidado de tarde en Ponce")
        pg.get_by_test_id("f-role").select_option("Acompañante")
        pg.get_by_test_id("f-setting").select_option("DOMICILIO")
        pg.get_by_test_id("f-municipality").select_option("Ponce")
        pg.get_by_test_id("f-start-date").fill("2027-01-20"); pg.get_by_test_id("f-start-time").fill("14:00")
        pg.get_by_test_id("f-end-date").fill("2027-01-20"); pg.get_by_test_id("f-end-time").fill("20:00")
        pg.get_by_test_id("f-pay").fill("17.25")
        expect(pg.get_by_test_id("f-total")).to_contain_text("$17.25 por hora")
        expect(pg.get_by_test_id("f-total")).to_contain_text("$103.50")
        pg.get_by_test_id("f-code").first.check()
        shot(pg, "i01_formulario_lleno", full=False)
        pg.get_by_test_id("f-save").click()
        expect(pg.get_by_test_id("offer-preview")).to_be_visible()
        post = [r for r in be.log if r["method"] == "POST" and r["path"].endswith("/network/offers")][-1]
        assert post["body"] == {"title": "Cuidado de tarde en Ponce", "description": None, "role": "Acompañante", "careSetting": "DOMICILIO", "municipality": "Ponce",
                                "startsAt": "2027-01-20T14:00:00-04:00", "endsAt": "2027-01-20T20:00:00-04:00", "payType": "HOURLY", "payAmountCents": 1725,
                                "seats": 1, "requiredCredentialCodes": ["CPR"]}, post["body"]
        shot(pg, "i02_vista_previa", full=False)
        pg.get_by_test_id("publish-button").click()
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_test_id("offer-status")).to_have_text("Publicada")
        assert any(r["path"].endswith("/publish") and r["method"] == "POST" for r in be.log)
        shot(pg, "i03_publicada", full=False)
        requests["f1"] = be.log
        ctx.close()
        assert not errs, errs
        return ["menú «Ofertas de trabajo»", "formulario con total estimado", "POST /offers con el cuerpo exacto de offerSchema", "vista previa", "publicar con confirmación", "estado Publicada"]

    def f2(b):
        """Seleccionar no es contratar; plazo del servidor; preseleccionar y rechazar."""
        ctx, pg, be, errs = open_page(b, f"/agency/network/ofertas/{O1}/solicitudes/{A[1]}")
        pg.get_by_test_id("shortlist").click()
        expect(pg.get_by_test_id("org-application-status")).to_have_text("Preseleccionada")
        pg.get_by_test_id("select").click()
        expect(pg.get_by_role("dialog")).to_contain_text("no es contratar")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_test_id("org-application-status")).to_have_text("Seleccionada · esperando su respuesta")
        expect(pg.get_by_test_id("selected-note")).to_contain_text("todavía no es una contratación")
        expect(pg.get_by_test_id("hire")).to_have_count(0)
        shot(pg, "i04_seleccionada", full=False)
        bodies = [r["body"] for r in be.log if r["path"].endswith("/decision")]
        assert bodies == [{"action": "SHORTLIST"}, {"action": "SELECT"}], bodies
        pg.get_by_test_id("reject").click(); pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_test_id("org-application-status")).to_have_text("No seleccionada")
        expect(pg.get_by_test_id("profile-hidden")).to_be_visible()
        requests["f2"] = be.log
        ctx.close()
        assert not errs, errs
        return ["preseleccionar", "seleccionar: el diálogo dice que no es contratar", "sin botón de contratación", "retirar la selección", "perfil oculto al terminar"]

    def f3(b):
        """Aceptó unirse (Care): credenciales a petición y contratación dentro de ETNARA."""
        ctx, pg, be, errs = open_page(b, f"/agency/network/ofertas/{O1}/solicitudes/{A[4]}")
        assert not any(r["path"].endswith("/credentials") for r in be.log), "las credenciales no se piden sin pulsar"
        pg.get_by_test_id("show-credentials").click()
        expect(pg.get_by_test_id("credentials-card")).to_contain_text("Certificación de RCP (CPR)")
        expect(pg.get_by_test_id("credentials-card")).to_contain_text("Verificada por tu organización")
        expect(pg.get_by_test_id("contact-card")).to_have_count(0)
        pg.get_by_test_id("hire").click()
        expect(pg.get_by_role("dialog")).to_contain_text("Se unirá a tu equipo en ETNARA Care")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_test_id("org-application-status")).to_have_text("Contratación confirmada")
        shot(pg, "i05_contratada_care", full=False)
        ctx.close()
        assert not errs, errs
        return ["credenciales solo al pulsar", "sin contacto (no lo compartió)", "confirmar: se une a ETNARA Care", "Contratación confirmada"]

    def f4(b):
        """Solo Network: /agency lleva al portal propio; contacto compartido; contratación externa."""
        ctx, pg, be, errs = open_page(b, "/agency", {"orgs": [ORG_NO]})
        expect(pg).to_have_url(re.compile(r"/organizacion/network$"))
        expect(pg.locator("[data-product='network-only']")).to_be_visible()
        shot(pg, "i06_portal_solo_network", full=False)
        pg.goto(BASE + f"/organizacion/network/ofertas/{N1}/solicitudes/{A[11]}"); pg.wait_for_load_state("networkidle")
        pg.get_by_test_id("show-contact").click()
        expect(pg.get_by_test_id("contact")).to_contain_text("787-555-0100")
        pg.get_by_test_id("hire").click()
        expect(pg.get_by_role("dialog")).to_contain_text("confirmada fuera de ETNARA")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_test_id("org-application-status")).to_have_text("Contratación confirmada")
        care_calls = [r for r in be.log if r["path"].startswith("/organizations/") and "/network" not in r["path"]]
        assert not care_calls, f"el portal solo Network no llama a Care: {care_calls}"
        ctx.close()
        assert not errs, errs
        return ["/agency redirige a /organizacion/network", "ninguna llamada a rutas de Care", "contacto a petición", "contratación fuera de ETNARA"]

    def f5(b):
        """NETWORK_HIRE_MODE_CHANGED: Care se apagó después de cargar /me; salida clara y nada más."""
        ctx, pg, be, errs = open_page(b, f"/agency/network/ofertas/{O1}/solicitudes/{A[4]}", {"careTurnedOff": True})
        pg.get_by_test_id("hire").click(); pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_test_id("mode-changed")).to_be_visible()
        expect(pg.get_by_test_id("mode-changed")).to_contain_text("ETNARA no cambia su consentimiento")
        expect(pg.get_by_test_id("hire")).to_have_count(0)
        expect(pg.get_by_test_id("org-application-status")).to_have_text("Aceptó · confirma la contratación")
        hires = [r for r in be.log if r["path"].endswith("/hire")]
        assert len(hires) == 1, hires
        assert not any(r["path"].endswith("/contact") for r in be.log)
        shot(pg, "i07_modo_cambiado", full=False)
        # En una organización solo Network el aviso aparece antes de intentarlo (el servidor lo volvería a negar).
        ctx2, pg2, be2, errs2 = open_page(b, f"/organizacion/network/ofertas/{N1}/solicitudes/{A[12]}", {"orgs": [ORG_NO]})
        expect(pg2.get_by_test_id("mode-changed")).to_be_visible()
        expect(pg2.get_by_test_id("hire")).to_have_count(0)
        assert not any(r["path"].endswith("/hire") for r in be2.log)
        ctx.close(); ctx2.close()
        assert not errs and not errs2, errs + errs2
        return ["409 NETWORK_HIRE_MODE_CHANGED → panel con 3 salidas", "un solo intento, sin contacto ni otras llamadas", "estado sigue «Aceptó»", "solo Network: aviso previo, sin intento"]

    def f6(b):
        """Duplicar como borrador: fechas vacías, revisión obligatoria, POST nuevo sin datos de la original."""
        ctx, pg, be, errs = open_page(b, f"/agency/network/ofertas/{O5}")
        pg.get_by_test_id("duplicate-offer").click()
        expect(pg.get_by_test_id("duplicate-notice")).to_be_visible()
        expect(pg.get_by_test_id("f-start-date")).to_have_value("")
        expect(pg.get_by_test_id("f-pay")).to_have_value("140.00")
        expect(pg.get_by_test_id("f-save")).to_be_disabled()
        pg.get_by_test_id("f-start-date").fill("2027-02-01"); pg.get_by_test_id("f-start-time").fill("13:00")
        pg.get_by_test_id("f-end-date").fill("2027-02-01"); pg.get_by_test_id("f-end-time").fill("21:00")
        pg.get_by_test_id("f-reviewed").check()
        expect(pg.get_by_test_id("f-save")).to_be_enabled()
        pg.get_by_test_id("f-pay").fill("150")
        expect(pg.get_by_test_id("f-reviewed")).not_to_be_checked()
        expect(pg.get_by_test_id("f-save")).to_be_disabled()
        pg.get_by_test_id("f-reviewed").check()
        shot(pg, "i08_duplicar", full=False)
        pg.get_by_test_id("f-save").click()
        expect(pg.get_by_test_id("offer-preview")).to_be_visible()
        post = [r for r in be.log if r["method"] == "POST" and r["path"].endswith("/network/offers")]
        assert len(post) == 1 and set(post[0]["body"]) == {"title", "description", "role", "careSetting", "municipality", "startsAt", "endsAt", "payType", "payAmountCents", "seats", "requiredCredentialCodes"}, post
        assert post[0]["body"]["payAmountCents"] == 15000 and post[0]["body"]["startsAt"] == "2027-02-01T13:00:00-04:00"
        assert not any(r["method"] == "PUT" for r in be.log), "la original no se toca"
        ctx.close()
        assert not errs, errs
        return ["fechas vacías y paga a revisar", "guardar bloqueado sin revisión", "cambiar la paga desmarca la revisión", "POST nuevo solo con campos de offerSchema", "sin PUT sobre la original"]

    def f7(b):
        """Cerrar y reanudar: solo lo que permite el estado."""
        ctx, pg, be, errs = open_page(b, f"/agency/network/ofertas/{O3}")
        expect(pg.get_by_test_id("paused-reason")).to_contain_text("ETNARA la está revisando")
        expect(pg.get_by_test_id("resume-offer")).to_have_count(0)
        pg.goto(BASE + f"/agency/network/ofertas/{O4}"); pg.wait_for_load_state("networkidle")
        pg.get_by_test_id("resume-offer").click(); pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_test_id("offer-status")).to_have_text("Publicada")
        pg.get_by_test_id("close-offer").click()
        expect(pg.get_by_role("dialog")).to_contain_text("terminarán todas las solicitudes abiertas")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_test_id("offer-status")).to_have_text("Cerrada")
        expect(pg.get_by_test_id("close-offer")).to_have_count(0)
        expect(pg.get_by_test_id("edit-offer")).to_have_count(0)
        pg.goto(BASE + f"/agency/network/ofertas/{O7}"); pg.wait_for_load_state("networkidle")
        expect(pg.get_by_test_id("close-offer")).to_have_count(0)
        ctx.close()
        assert not errs, errs
        return ["pausa por reportes: sin «Reanudar»", "pausa por identidad: reanudar", "cerrar con el efecto explicado", "cerrada/vencida: sin cerrar ni editar"]

    def f8(b):
        """Varias organizaciones: elegir, cambiar y que cada una abra su portal."""
        ctx, pg, be, errs = open_page(b, "/agency", {"orgs": [ORG_CN, ORG_NO]})
        expect(pg).to_have_url(re.compile(r"/select-organization"))
        shot(pg, "i09_elegir_organizacion", full=False)
        pg.locator("[data-ui='card']", has_text="Hogar Ficticio Solo Network").get_by_role("button", name="Entrar").click()
        expect(pg).to_have_url(re.compile(r"/organizacion/network"))
        # Cambiar de organización desde la cabecera (sin recargar: la elección vive en la sesión de la pestaña).
        pg.get_by_role("link", name=re.compile("Cambiar de organización")).first.click() if pg.get_by_role("link", name=re.compile("Cambiar de organización")).count() else pg.evaluate("history.pushState({}, '', '/select-organization'); dispatchEvent(new PopStateEvent('popstate'))")
        expect(pg).to_have_url(re.compile(r"/select-organization"))
        pg.locator("[data-ui='card']", has_text="Agencia Ficticia Cuidar Bien").get_by_role("button", name="Entrar").click()
        expect(pg).to_have_url(re.compile(r"/agency$"))
        pg.evaluate("history.pushState({}, '', '/organizacion/network'); dispatchEvent(new PopStateEvent('popstate'))")
        expect(pg).to_have_url(re.compile(r"/agency$"))
        ctx.close()
        assert not errs, errs
        return ["con dos organizaciones se elige", "solo Network → /organizacion/network", "cambiar a Care + Network → /agency", "una org con Care no entra al portal solo Network"]

    def f9(b):
        """Productos ausentes, desactivados, aún no disponible, rol, sin conexión, errores de permisos."""
        out = []
        for scen, url, testid in [({"noProducts": True}, "/agency/network", "access-unknown"), ({"orgs": [ORG_C]}, "/agency/network", "access-absent"),
                                  ({"disabled": True}, "/agency/network", "access-disabled"), ({"soon": True}, "/agency/network", "access-soon"),
                                  ({"role": "SUPERVISOR"}, "/agency/network", "access-role"), ({"offline": True}, "/agency/network", "access-offline"),
                                  ({"serverError": True}, "/agency/network", "access-loading-error")]:
            ctx, pg, be, errs = open_page(b, url, scen)
            expect(pg.get_by_test_id(testid)).to_be_visible()
            shot(pg, f"i10_{testid}", full=False)
            ctx.close()
            out.append(testid)
        # Sin Network o con Care solamente: el menú de agencias no muestra la entrada.
        for scen in ({"orgs": [ORG_C]}, {"noProducts": True}, {"role": "SUPERVISOR"}):
            ctx, pg, be, errs = open_page(b, "/agency", scen, viewport=DESKTOP, scale=1)
            expect(pg.get_by_role("link", name="Ofertas de trabajo")).to_have_count(0)
            ctx.close()
        return out + ["sin entrada «Ofertas de trabajo» para solo Care, productos desconocidos y supervisión"]

    def f10(b):
        """Avisos: texto propio y destino exacto desde la campana."""
        ctx, pg, be, errs = open_page(b, "/agency/network", {"notifs": admin_notifs()})
        pg.get_by_role("button", name=re.compile("otificaci", re.I)).first.click()
        expect(pg.get_by_text("Una cuidadora aceptó tu selección")).to_be_visible()
        shot(pg, "i11_avisos", full=False)
        pg.get_by_text("Una cuidadora aceptó tu selección").click()
        expect(pg).to_have_url(re.compile(rf"/agency/network/ofertas/{O1}/solicitudes/{A[4]}$"))
        ctx.close()
        assert not errs, errs
        return ["texto propio del aviso", "abre la solicitud exacta (resuelve la oferta)"]

    def f11(b):
        """Móvil: la entrada está en «Más» y todo cabe."""
        ctx, pg, be, errs = open_page(b, "/agency")
        pg.get_by_role("button", name=re.compile("Más|More")).last.click()
        pg.get_by_role("link", name="Ofertas de trabajo").last.click()
        expect(pg).to_have_url(re.compile(r"/agency/network$"))
        assert pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        ctx.close()
        assert not errs, errs
        return ["menú «Más» en móvil", "sin desplazamiento horizontal"]

    def f12(b):
        """El servidor manda: rechaza texto con teléfono, horario en el pasado; nunca se ofrecen Ley 300 ni antecedentes."""
        ctx, pg, be, errs = open_page(b, "/agency/network/nueva")
        codes = pg.locator("[data-code]").evaluate_all("els => els.map(e => e.getAttribute('data-code'))")
        assert codes == ["CPR", "BLS", "IDENTITY", "PROFESSIONAL_LICENSE"], codes
        pg.get_by_test_id("f-title").fill("Turno con teléfono"); pg.get_by_test_id("f-role").select_option("Acompañante")
        pg.get_by_test_id("f-setting").select_option("DOMICILIO"); pg.get_by_test_id("f-municipality").select_option("Ponce")
        pg.get_by_test_id("f-start-date").fill("2027-01-20"); pg.get_by_test_id("f-start-time").fill("14:00")
        pg.get_by_test_id("f-end-date").fill("2027-01-20"); pg.get_by_test_id("f-end-time").fill("20:00"); pg.get_by_test_id("f-pay").fill("17")
        pg.get_by_test_id("f-description").fill("Llamar al 787 555 0100")
        pg.get_by_test_id("f-save").click()
        expect(pg.get_by_role("alert")).to_contain_text("teléfonos")
        pg.get_by_test_id("f-description").fill("")
        pg.get_by_test_id("f-start-date").fill("2026-12-14"); pg.get_by_test_id("f-start-time").fill("08:00")
        pg.get_by_test_id("f-end-date").fill("2026-12-14"); pg.get_by_test_id("f-end-time").fill("12:00")
        pg.get_by_test_id("f-save").click()
        expect(pg.get_by_role("alert")).to_contain_text("al menos 1 hora")
        shot(pg, "i12_validacion_servidor", full=False)
        assert sum(r["method"] == "POST" and r["path"].endswith("/network/offers") for r in be.log) == 2
        ctx.close()
        assert not errs, errs
        return ["solo credenciales habilitadas (CPR, BLS, identificación, licencia)", "422 texto con teléfono → mensaje", "horario pasado → mensaje del servidor"]

    def f13(b):
        """Identidad vencida: sin seleccionar, contratar, contacto ni credenciales; oferta vencida: sin «Cerrar» en el panel."""
        ctx, pg, be, errs = open_page(b, f"/agency/network/ofertas/{O1}/solicitudes/{A[5]}", {"noIdentity": True})
        expect(pg.get_by_test_id("identity-blocks")).to_be_visible()
        for t in ("hire", "show-contact", "select"):
            expect(pg.get_by_test_id(t)).to_have_count(0)
        ctx2, pg2, be2, errs2 = open_page(b, f"/agency/network/ofertas/{O7}/solicitudes/{A[10]}", {"careTurnedOff": True})
        pg2.get_by_test_id("hire").click(); pg2.get_by_test_id("confirm-action").click()
        expect(pg2.get_by_test_id("mode-changed")).to_be_visible()
        expect(pg2.get_by_test_id("mode-changed")).not_to_contain_text("Cerrar la oferta")
        shot(pg2, "i13_modo_cambiado_vencida", full=False)
        ctx3, pg3, be3, errs3 = open_page(b, "/agency", {"orgs": [ORG_NO], "emptyProducts": True})
        expect(pg3).to_have_url(re.compile(r"/organizacion/network$"))
        expect(pg3.get_by_test_id("access-disabled")).to_be_visible()
        ctx.close(); ctx2.close(); ctx3.close()
        assert not (errs or errs2 or errs3), errs + errs2 + errs3
        return ["identidad vencida bloquea seleccionar/contratar/contacto", "vencida + modo cambiado: sin «Cerrar la oferta»", "products [] → portal solo Network con «desactivado», no Care"]

    def f14(b):
        """Varias organizaciones: un aviso nunca abre datos bajo otra organización."""
        notifs = {"items": [
            {"id": "x1", "type": "NETWORK_APPLICATION_ACCEPTED", "summary": "Notificación", "relatedEntityType": "network_application", "relatedEntityId": A[11],
             "careRecipientId": None, "shiftId": None, "workerMembershipId": None, "createdAt": "2026-12-14T18:00:00Z", "readAt": None},
            {"id": "x2", "type": "NETWORK_OFFERS_PAUSED", "summary": "Notificación", "relatedEntityType": "network_offer", "relatedEntityId": N1,
             "careRecipientId": None, "shiftId": None, "workerMembershipId": None, "createdAt": "2026-12-14T17:00:00Z", "readAt": None},
            {"id": "x3", "type": "NETWORK_IDENTITY_EXPIRING", "summary": "Notificación", "relatedEntityType": "organization", "relatedEntityId": ORG_NO,
             "careRecipientId": None, "shiftId": None, "workerMembershipId": None, "createdAt": "2026-12-14T16:00:00Z", "readAt": None},
            {"id": "x4", "type": "NETWORK_APPLICATION_RECEIVED", "summary": "Notificación", "relatedEntityType": "network_application", "relatedEntityId": A[1],
             "careRecipientId": None, "shiftId": None, "workerMembershipId": None, "createdAt": "2026-12-14T15:00:00Z", "readAt": None},
        ], "nextCursor": None}
        out = []

        def start(orgs, choose):
            ctx, pg, be, errs = open_page(b, "/agency", {"orgs": orgs, "notifs": notifs}, viewport=DESKTOP, scale=1)
            pg.locator("[data-ui='card']", has_text=choose).get_by_role("button", name="Entrar").click()
            pg.wait_for_load_state("networkidle")
            return ctx, pg, be, errs

        def open_notice(pg, text):
            pg.get_by_role("button", name=re.compile("otificaci", re.I)).first.click()
            pg.get_by_text(text).first.click()
            pg.wait_for_load_state("networkidle")

        # Activa: Care + Network. Aviso de una solicitud de la organización solo Network → «no está en», nunca sus datos.
        ctx, pg, be, errs = start([ORG_CN, ORG_NO], "Agencia Ficticia Cuidar Bien")
        open_notice(pg, "Una cuidadora aceptó tu selección")
        expect(pg.get_by_test_id("not-in-organization")).to_be_visible()
        expect(pg.get_by_test_id("not-in-organization")).to_contain_text("Cambiar de organización")
        shot(pg, "i14_aviso_otra_organizacion", full=False)
        assert not any(ORG_NO in r["path"] for r in be.log), "no se consulta nada de la otra organización"
        out.append("solicitud de otra organización → «no está en…» + cambiar")
        # Aviso de una oferta de la otra organización.
        pg.goto(BASE + "/agency/network"); pg.wait_for_load_state("networkidle")
        ctx.close()
        ctx, pg, be, errs2 = start([ORG_CN, ORG_NO], "Agencia Ficticia Cuidar Bien")
        open_notice(pg, "Una oferta de trabajo quedó en pausa")
        expect(pg.get_by_test_id("not-in-organization")).to_be_visible()
        out.append("oferta de otra organización → «no está en…»")
        ctx.close()
        # Aviso de identidad de la otra organización → elegir organización.
        ctx, pg, be, errs3 = start([ORG_CN, ORG_NO], "Agencia Ficticia Cuidar Bien")
        open_notice(pg, "La identidad verificada de tu organización vence pronto")
        expect(pg).to_have_url(re.compile(r"/select-organization"))
        out.append("identidad de otra organización → elegir organización")
        ctx.close()
        # Aviso de la propia organización → abre exactamente su solicitud.
        ctx, pg, be, errs4 = start([ORG_CN, ORG_NO], "Agencia Ficticia Cuidar Bien")
        open_notice(pg, "Nueva solicitud a una oferta de trabajo")
        expect(pg).to_have_url(re.compile(rf"/agency/network/ofertas/{O1}/solicitudes/{A[1]}$"))
        out.append("solicitud propia → la abre")
        ctx.close()
        # Activa: solo Care (otra organización con Network) → elegir organización, nunca «sin Network» ni datos.
        ctx, pg, be, errs5 = start([ORG_C, ORG_CN], "Agencia Ficticia Solo Care")
        open_notice(pg, "Nueva solicitud a una oferta de trabajo")
        expect(pg).to_have_url(re.compile(r"/select-organization"))
        assert not any("/network" in r["path"] for r in be.log)
        out.append("organización activa sin Network → elegir organización")
        ctx.close()
        allerr = errs + errs2 + errs3 + errs4 + errs5
        assert not allerr, allerr
        return out

    for name, fn in [("F1 crear y publicar", f1), ("F2 seleccionar no es contratar", f2), ("F3 contratar con Care", f3), ("F4 solo Network", f4),
                     ("F5 NETWORK_HIRE_MODE_CHANGED", f5), ("F6 duplicar como borrador", f6), ("F7 cerrar y reanudar", f7), ("F8 varias organizaciones", f8),
                     ("F9 estados de acceso", f9), ("F10 avisos", f10), ("F11 menú móvil", f11), ("F12 validación del servidor", f12), ("F13 identidad, vencida y sin productos", f13), ("F14 avisos con varias organizaciones", f14)]:
        flow(name, fn)
    (OUT / "interaccion.json").write_text(json.dumps(results, ensure_ascii=False, indent=1))
    (OUT / "peticiones.json").write_text(json.dumps(requests, ensure_ascii=False, indent=1))
    for r in results:
        print(r["flujo"], "→", r["resultado"], r.get("error", ""))
    return all(r["resultado"] == "OK" for r in results)


# ================================================================================================== capturas
SCREENS = [
    ("A01_ofertas", "/agency/network", None, None),
    ("A01b_ofertas_borradores", "/agency/network?ver=drafts", None, None),
    ("A01c_ofertas_vacia", "/agency/network", {"empty": True}, None),
    ("A01d_sin_identidad", "/agency/network?ver=drafts", {"noIdentity": True}, None),
    ("A02_nueva_oferta", "/agency/network/nueva", None, None),
    ("A02b_errores_formulario", "/agency/network/nueva", None, lambda pg: pg.get_by_test_id("f-save").click()),
    ("A02c_duplicar", f"/agency/network/nueva?duplicar={O5}", None, None),
    ("A03_vista_previa", f"/agency/network/ofertas/{O2}/publicar", None, None),
    ("A04_detalle_publicada", f"/agency/network/ofertas/{O1}", None, None),
    ("A04b_pausa_reportes", f"/agency/network/ofertas/{O3}", None, None),
    ("A04c_pausa_identidad", f"/agency/network/ofertas/{O4}", None, None),
    ("A04d_cubierta", f"/agency/network/ofertas/{O5}", None, None),
    ("A04e_cerrada", f"/agency/network/ofertas/{O6}", None, None),
    ("A04f_vencida", f"/agency/network/ofertas/{O7}", None, None),
    ("A04g_cerrar_confirmar", f"/agency/network/ofertas/{O1}", None, lambda pg: pg.get_by_test_id("close-offer").click()),
    ("A06_solicitud_nueva", f"/agency/network/ofertas/{O1}/solicitudes/{A[1]}", None, lambda pg: pg.get_by_test_id("show-credentials").click()),
    ("A06b_credenciales_no_disponibles", f"/agency/network/ofertas/{O1}/solicitudes/{A[1]}", {"walletOff": True}, lambda pg: pg.get_by_test_id("show-credentials").click()),
    ("A06c_seleccionar_confirmar", f"/agency/network/ofertas/{O1}/solicitudes/{A[2]}", None, lambda pg: pg.get_by_test_id("select").click()),
    ("A06d_seleccionada", f"/agency/network/ofertas/{O1}/solicitudes/{A[3]}", None, None),
    ("A06e_terminada", f"/agency/network/ofertas/{O1}/solicitudes/{A[6]}", None, None),
    ("A07_aceptada_care", f"/agency/network/ofertas/{O1}/solicitudes/{A[4]}", None, lambda pg: pg.get_by_test_id("hire").click()),
    ("A07b_aceptada_externa", f"/agency/network/ofertas/{O1}/solicitudes/{A[5]}", None, lambda pg: pg.get_by_test_id("show-contact").click()),
    ("A08_modo_cambiado", f"/agency/network/ofertas/{O1}/solicitudes/{A[4]}", {"careTurnedOff": True}, lambda pg: (pg.get_by_test_id("hire").click(), pg.get_by_test_id("confirm-action").click(), pg.get_by_test_id("mode-changed").wait_for())),
    ("A09_contratada_externa", f"/agency/network/ofertas/{O5}/solicitudes/{A[9]}", None, lambda pg: pg.get_by_test_id("show-contact").click()),
    ("A10_avisos", "/agency/network", {"notifs": admin_notifs()}, lambda pg: (pg.get_by_role("button", name=re.compile("otificaci", re.I)).first.click(), pg.wait_for_timeout(1200))),
    ("A11a_muy_pronto", "/agency/network", {"soon": True}, None),
    ("A11b_desactivado", "/agency/network", {"disabled": True}, None),
    ("A11c_sin_network", "/agency/network", {"orgs": [ORG_C]}, None),
    ("A11d_productos_desconocidos", "/agency/network", {"noProducts": True}, None),
    ("A11e_solo_administracion", "/agency/network", {"role": "SUPERVISOR"}, None),
    ("A11f_sin_conexion", "/agency/network", {"offline": True}, None),
    ("A11g_error_permisos", "/agency/network", {"serverError": True}, None),
    ("A06f_identidad_no_vigente", f"/agency/network/ofertas/{O1}/solicitudes/{A[5]}", {"noIdentity": True}, None),
    ("A06g_seleccionada_sin_identidad", f"/agency/network/ofertas/{O1}/solicitudes/{A[3]}", {"noIdentity": True}, None),
    ("A07c_aceptada_oferta_en_pausa", f"/agency/network/ofertas/{O7}/solicitudes/{A[10]}", {"pauseO7": True}, None),
    ("B01_solo_network_inicio", "/organizacion/network", {"orgs": [ORG_NO]}, None),
    ("B02_solo_network_modo_previo", f"/organizacion/network/ofertas/{N1}/solicitudes/{A[12]}", {"orgs": [ORG_NO]}, None),
    ("B03_solo_network_menu_cuenta", "/organizacion/network", {"orgs": [ORG_NO]}, lambda pg: pg.locator("header button[aria-haspopup]").last.click()),
]


def capturas():
    errors = {}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        for vp_name, vp in (("movil", MOBILE), ("tablet", TABLET), ("escritorio", DESKTOP)):
            for name, url, scen, before in SCREENS:
                if vp_name != "movil" and name not in ("A01_ofertas", "A02_nueva_oferta", "A03_vista_previa", "A04_detalle_publicada", "A06_solicitud_nueva", "A08_modo_cambiado", "B01_solo_network_inicio", "A11a_muy_pronto"):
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


# ================================================================================================== regresión
REGRESSION = [
    ("R01_solo_care_inicio", "/agency", {"orgs": [ORG_C]}, None),
    ("R02_solo_care_personal", "/agency/workers", {"orgs": [ORG_C]}, None),
    ("R03_solo_care_turnos", "/agency/shifts", {"orgs": [ORG_C]}, None),
    ("R04_solo_care_mas", "/agency", {"orgs": [ORG_C]}, lambda pg: pg.get_by_role("button", name=re.compile("Más|More")).last.click()),
    ("R05_solo_care_avisos", "/agency", {"orgs": [ORG_C], "notifs": care_notifs()}, lambda pg: (pg.get_by_role("button", name=re.compile("otificaci", re.I)).first.click(), pg.wait_for_timeout(1200))),
    ("R06_solo_care_cuenta", "/agency", {"orgs": [ORG_C]}, lambda pg: pg.locator("header button[aria-haspopup]").last.click()),
    ("R07_care_network_inicio", "/agency", {"orgs": [ORG_CN]}, None),
    ("R08_care_network_mas", "/agency", {"orgs": [ORG_CN]}, lambda pg: pg.get_by_role("button", name=re.compile("Más|More")).last.click()),
    ("R09_supervision", "/agency", {"orgs": [ORG_CN], "role": "SUPERVISOR"}, None),
    ("R10_cuidadora_dia", "/caregiver/today", {"orgs": [ORG_C], "role": "WORKER"}, None),
]


def regresion():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        for vp_name, vp in (("movil", MOBILE), ("escritorio", DESKTOP)):
            for name, url, scen, before in REGRESSION:
                if vp_name == "escritorio" and name.endswith(("_mas",)):
                    continue
                ctx, pg, be, errs = open_page(b, url, scen, viewport=vp, scale=1)
                if before:
                    before(pg)
                    pg.wait_for_timeout(500)
                pg.wait_for_timeout(500)
                pg.screenshot(path=str(OUT / f"{vp_name}_{name}.png"))
                ctx.close()
        b.close()
    return True


# ================================================================================================== accesibilidad
CHECK_JS = (Path(__file__).parent.parent / "n2-capturas" / "accesibilidad.py").read_text().split('CHECK_JS = r"""')[1].split('"""')[0]
# N3: menús abiertos (role="menu") también son la capa activa; la barra inferior solo cuenta si se ve (en escritorio no está).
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
                agg.setdefault(f"{v['id']} ({v['impact']})", set()).add(node[-90:])
    print("axe:", json.dumps({k: sorted(v) for k, v in agg.items()}, ensure_ascii=False, indent=1) if agg else "sin infracciones")
    return True


ok = {"interaccion": interaccion, "capturas": capturas, "regresion": regresion}.get(MODE)
if MODE == "accesibilidad":
    accesibilidad(sys.argv[4])
elif ok:
    sys.exit(0 if ok() else 1)
