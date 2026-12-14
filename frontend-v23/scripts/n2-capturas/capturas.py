"""
N2 · capturas reales del portal de la cuidadora (ETNARA Network) a 390 px.

N2_FICTICIO: todos los datos de este archivo son FICTICIOS y existen solo aquí, fuera de src/. La app se construye con
VITE_API_URL=https://api.capturas.invalid (un dominio reservado que no existe) y Playwright responde esas llamadas en el
navegador. Nada de esto entra en el bundle: la prueba tests/n2-network-cuidadora.test.mjs comprueba que ni src/ ni dist/
contienen la marca N2_FICTICIO.

Uso: VITE_API_URL=https://api.capturas.invalid npx vite build --outDir /tmp/n2-build
     npx vite preview --outDir /tmp/n2-build --port 4317 &
     python3 scripts/n2-capturas/capturas.py /tmp/n2-capturas
"""
import json
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright  # noqa: F401  (también la usa accesibilidad.py)

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/n2-capturas")
OUT.mkdir(parents=True, exist_ok=True)
MODE = sys.argv[3] if len(sys.argv) > 3 else "todo"
BASE = sys.argv[2] if len(sys.argv) > 2 else "http://localhost:4317"
API = "https://api.capturas.invalid"
TOKEN = "token-ficticio-n2"
CORS = {"access-control-allow-origin": "*", "cache-control": "no-store"}

ME_CAREGIVER = {"user": {"id": "00000000-0000-4000-8000-000000000001", "email": "maria.ficticia@example.invalid", "phone": None}, "platformAdmin": False, "organizations": []}
STATUS = {"hasProfile": True, "isCaregiver": True, "canCreateFromAccount": False, "signupOpen": True}
PROFILE = {"displayName": "María Ficticia", "residenceMunicipality": "Ponce", "headlineRole": "Cuidador/a", "experienceBand": "3_5", "languages": ["es"], "bio": None,
           "origin": "SELF_SIGNUP", "contactPhone": "787-555-0100", "termsVersion": "2026-12-01", "privacyVersion": "2026-12-01", "createdAt": "2026-12-01T12:00:00Z", "updatedAt": "2026-12-01T12:00:00Z"}
PREFS = {"preferredMunicipalities": ["Ponce", "Juana Díaz"], "opportunityAlerts": False, "marketingOptIn": False, "marketingConsentVersion": None, "marketingConsentAt": None,
         "marketingWithdrawnAt": None, "availability": [], "careSettings": [], "employmentTypes": [], "availabilityPeriods": [], "emergencyShifts": False, "openToOpportunities": True}

def offer(i, **over):
    base = {"id": f"00000000-0000-4000-8000-0000000001{i:02d}", "organizationName": "Hogar Ficticio Santa Ana", "identityVerified": True, "hasLogo": False,
            "title": "Cuidado nocturno a señora de 82 años", "description": "Acompañamiento durante la noche, ayuda para ir al baño y cambios de posición.",
            "role": "Cuidado nocturno", "careSetting": "DOMICILIO", "municipality": "Ponce", "startsAt": "2026-12-20T02:00:00Z", "endsAt": "2026-12-20T10:00:00Z",
            "payType": "HOURLY", "payAmountCents": 1800, "estimatedTotalCents": 14400, "seatsLeft": 1, "expiresAt": "2026-12-18T22:00:00Z",
            "requiredCredentialCodes": ["CPR", "IDENTITY", "LEY_300"], "compatible": True, "myApplicationId": None, "myApplicationStatus": None}
    base.update(over)
    return base

OFFERS = [
    offer(1),
    offer(2, organizationName="Centro Diurno Ficticio Los Robles", identityVerified=False, title="Asistente en centro diurno", role="Asistente de cuidado personal",
          careSetting="CENTRO_DIURNO", municipality="Juana Díaz", startsAt="2026-12-21T12:00:00Z", endsAt="2026-12-21T20:00:00Z", payType="PER_SHIFT",
          payAmountCents=14000, estimatedTotalCents=14000, seatsLeft=3, requiredCredentialCodes=[], description=None),
    offer(3, organizationName="Agencia Ficticia Cuidar Bien", title="Relevo de fin de semana", role="Relevo (respiro familiar)", municipality="Ponce",
          startsAt="2026-12-27T13:00:00Z", endsAt="2026-12-27T19:00:00Z", payAmountCents=1650, estimatedTotalCents=9900, seatsLeft=2,
          myApplicationId="00000000-0000-4000-8000-000000000203", myApplicationStatus="SUBMITTED"),
]

def application(i, **over):
    base = {"id": f"00000000-0000-4000-8000-0000000002{i:02d}", "offerId": OFFERS[0]["id"], "status": "SUBMITTED", "organizationName": "Hogar Ficticio Santa Ana",
            "careAndNetwork": True, "title": "Cuidado nocturno a señora de 82 años", "municipality": "Ponce", "startsAt": "2026-12-20T02:00:00Z", "endsAt": "2026-12-20T10:00:00Z",
            "payType": "HOURLY", "payAmountCents": 1800, "estimatedTotalCents": 14400, "createdAt": "2026-12-14T15:00:00Z", "selectedAt": None, "acceptanceDeadline": None,
            "acceptedAt": None, "hiredAt": None, "hireMode": None, "sharePhone": False, "shareEmail": False, "credentialsIncluded": 1, "joinConsent": False,
            "offerStatus": "OPEN", "offerPaused": False, "offerActionable": True}
    base.update(over)
    return base

APPS = [
    application(1, status="SELECTED", selectedAt="2026-12-14T16:00:00Z", acceptanceDeadline="2026-12-16T16:00:00Z"),
    application(2, status="SELECTED", organizationName="Agencia Ficticia Pausada", careAndNetwork=False, title="Acompañante en Caguas", municipality="Caguas",
                payType="PER_SHIFT", payAmountCents=12000, estimatedTotalCents=12000, selectedAt="2026-12-14T16:00:00Z", acceptanceDeadline="2026-12-16T16:00:00Z",
                offerPaused=True, offerActionable=False, credentialsIncluded=0),
    application(3, status="SUBMITTED", organizationName="Agencia Ficticia Cuidar Bien", title="Relevo de fin de semana", payAmountCents=1650, estimatedTotalCents=9900, credentialsIncluded=0),
    application(4, status="ACCEPTED", organizationName="Familia Ficticia Rivera", careAndNetwork=False, title="Cuidado de día en Mayagüez", municipality="Mayagüez",
                acceptedAt="2026-12-13T12:00:00Z", sharePhone=True, shareEmail=False, credentialsIncluded=0),
    application(5, status="HIRED", organizationName="Hogar Ficticio Santa Ana", title="Turno de tarde", hiredAt="2026-12-10T12:00:00Z", joinConsent=True),
    application(6, status="REJECTED", organizationName="Centro Diurno Ficticio Los Robles", title="Asistente en centro diurno", payType="PER_SHIFT", payAmountCents=14000, estimatedTotalCents=14000),
    application(7, status="EXPIRED", organizationName="Agencia Ficticia Norte", title="Turno en Arecibo", municipality="Arecibo"),
]

WALLET = {"credentials": [
    {"id": "00000000-0000-4000-8000-000000000301", "type": {"code": "CPR", "name": "Certificado de RCP", "restricted": False, "uploadsEnabled": True},
     "issuingEntityName": None, "issuedAt": None, "expiresAt": "2027-08-02", "status": "active", "createdAt": "", "updatedAt": "", "files": []},
    {"id": "00000000-0000-4000-8000-000000000302", "type": {"code": "PRIMEROS_AUXILIOS", "name": "Primeros auxilios", "restricted": False, "uploadsEnabled": True},
     "issuingEntityName": None, "issuedAt": None, "expiresAt": "2026-11-30", "status": "expired", "createdAt": "", "updatedAt": "", "files": []},
    {"id": "00000000-0000-4000-8000-000000000303", "type": {"code": "LEY_300", "name": "Certificado Ley 300", "restricted": True, "uploadsEnabled": True},
     "issuingEntityName": None, "issuedAt": None, "expiresAt": None, "status": "active", "createdAt": "", "updatedAt": "", "files": []},
], "quota": {"credentials": {"used": 3, "max": 30}, "storageBytes": {"used": 0, "max": 1}, "dailyUploads": {"used": 0, "max": 10}}}
CONSENT = {"version": "2026-12-01", "url": "https://etnaracare.com/legal/network-solicitudes", "available": True}

NOTIFS = {"items": [
    {"id": "n1", "type": "NETWORK_APPLICATION_SELECTED", "summary": "Notificación", "relatedEntityType": "network_application", "relatedEntityId": APPS[0]["id"],
     "careRecipientId": None, "shiftId": None, "workerMembershipId": None, "createdAt": "2026-12-14T16:00:00Z", "readAt": None},
    {"id": "n2", "type": "NETWORK_HIRE_CONFIRMED", "summary": "Notificación", "relatedEntityType": "network_application", "relatedEntityId": APPS[4]["id"],
     "careRecipientId": None, "shiftId": None, "workerMembershipId": None, "createdAt": "2026-12-10T12:00:00Z", "readAt": None},
    {"id": "n3", "type": "NETWORK_APPLICATION_REJECTED", "summary": "Notificación", "relatedEntityType": "network_application", "relatedEntityId": APPS[5]["id"],
     "careRecipientId": None, "shiftId": None, "workerMembershipId": None, "createdAt": "2026-12-09T12:00:00Z", "readAt": "2026-12-09T13:00:00Z"},
], "nextCursor": None}

# Avisos de una administradora: uno de SmartMatch y uno de administración de Network (N3, sin texto propio aún).
AGENCY_NOTIFS = {"items": [
    {"id": "a1", "type": "SMARTMATCH_APPLICATION_SUBMITTED", "summary": "Nueva solicitud en SmartMatch", "relatedEntityType": "smartmatch_application", "relatedEntityId": "00000000-0000-4000-8000-000000000401",
     "careRecipientId": None, "shiftId": None, "workerMembershipId": None, "createdAt": "2026-12-14T16:00:00Z", "readAt": None},
    {"id": "a2", "type": "NETWORK_APPLICATION_RECEIVED", "summary": "Notificación", "relatedEntityType": "network_application", "relatedEntityId": "00000000-0000-4000-8000-000000000402",
     "careRecipientId": None, "shiftId": None, "workerMembershipId": None, "createdAt": "2026-12-13T16:00:00Z", "readAt": None},
], "nextCursor": None}

def install(page, scenario):
    """Responde la API ficticia según el escenario. Devuelve la lista de peticiones recibidas."""
    seen = []

    def handle(route):
        req = route.request
        path = re.sub(r"^" + re.escape(API), "", req.url).split("?")[0]
        method = req.method
        seen.append(f"{method} {path}")
        def ok(body, status=200):
            route.fulfill(status=status, content_type="application/json", headers=CORS, body=json.dumps(body))
        def err(code, status):
            route.fulfill(status=status, content_type="application/json", headers=CORS, body=json.dumps({"error": code}))
        if method == "OPTIONS":
            return route.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"})
        if path == "/me": return ok(scenario.get("me", ME_CAREGIVER))
        if path == "/me/active-organization" and scenario.get("me"):
            org = scenario["me"]["organizations"][0]
            return ok({"organization": {"id": org["id"], "name": org["name"], "organization_type": org["type"]}, "roles": org["roles"]})
        if path == "/me/professional-profile/status": return ok(STATUS)
        if path == "/me/professional-profile": return ok(PROFILE if not scenario.get("noPhone") else {**PROFILE, "contactPhone": None})
        if path == "/me/preferences": return ok(PREFS)
        if path == "/me/experience": return ok({"items": []})
        if path == "/me/notifications": return ok(scenario.get("notifs", NOTIFS))
        if path.startswith("/me/network"):
            if scenario.get("off"): return err("NOT_AVAILABLE", 404)
            if scenario.get("offline"): return route.abort("internetdisconnected")
            if scenario.get("slow"): return None  # se queda colgada: estado «cargando»
        if path == "/me/network/offers" and method == "GET": return ok({"items": scenario.get("offers", OFFERS)})
        if path == "/me/network/consent": return ok(CONSENT)
        if path == "/me/network/applications" and method == "GET":
            items = scenario.get("apps", APPS)
            if scenario.get("modeFlip"): items = [{**x, "careAndNetwork": True} for x in items]
            return ok({"items": items})
        m = re.match(r"^/me/network/offers/([^/]+)(/.*)?$", path)
        if m:
            oid, rest = m.group(1), m.group(2) or ""
            o = next((x for x in OFFERS if x["id"] == oid), None)
            if rest == "/logo": return err("LOGO_NOT_FOUND", 404)
            if rest == "/applications":
                if scenario.get("applyError"): return err(scenario["applyError"], 409)
                return ok({"id": "00000000-0000-4000-8000-000000000299"}, 201)
            if rest == "/flags":
                if scenario.get("reportError"): return err(scenario["reportError"], 403)
                return ok({"ok": True}, 201)
            return ok({"offer": o}) if o else err("NETWORK_OFFER_NOT_FOUND", 404)
        if re.match(r"^/me/network/applications/[^/]+/respond$", path) and scenario.get("modeFlip") is not None and not scenario["modeFlip"]:
            scenario["modeFlip"] = True  # ETNARA Central activó Care entre la lista y «Aceptar»
            return err("NETWORK_JOIN_REQUIRED", 409)
        if re.match(r"^/me/network/applications/[^/]+/(withdraw|respond|revoke-consent)$", path):
            return ok({"status": "WITHDRAWN"})
        if path == "/me/wallet": return ok(WALLET)
        if path == "/me/wallet/grants": return ok({"sharingAvailable": False, "consentVersion": None, "consentUrl": None, "organizations": [], "grants": []})
        # Regresión del portal de agencias: el resto responde vacío.
        if method == "GET": return ok(scenario.get("fallback", {"items": []}))
        return ok({})

    page.route(API + "/**", handle)
    return seen


def open_page(browser, url, scenario, wait_text, before, viewport=(390, 844), scale=2):
    ctx = browser.new_context(viewport={"width": viewport[0], "height": viewport[1]}, device_scale_factor=scale, service_workers="block",
                              locale="es-PR", timezone_id="America/Puerto_Rico", is_mobile=True, has_touch=True)
    ctx.add_init_script(f"sessionStorage.setItem('etnara.session.token', '{TOKEN}');")
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "capturas.invalid" not in m.text and "Failed to load resource" not in m.text else None)
    install(page, dict(scenario or {}))
    page.goto(BASE + url)
    if wait_text: page.get_by_text(wait_text, exact=False).first.wait_for(timeout=10000)
    else: page.wait_for_timeout(1200)
    if before: before(page)
    page.wait_for_timeout(500)
    return ctx, page, errors

def shot(browser, name, url, scenario=None, before=None, wait_text=None, full=True):
    """Pantalla tal como la ve la cuidadora: arriba y, si la página es más alta, al final del desplazamiento (sin full_page:
    full_page pinta la barra fija a media página y parece que tapa contenido que en el teléfono no tapa)."""
    ctx, page, errors = open_page(browser, url, scenario, wait_text, before)
    page.screenshot(path=str(OUT / f"{name}.png"))
    if full and page.evaluate("document.documentElement.scrollHeight > innerHeight + 4"):
        page.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)"); page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / f"{name}_final.png"))
    ctx.close()
    return errors

O1, O2 = OFFERS[0]["id"], OFFERS[1]["id"]
NO_PHONE_APP = {"noPhone": True, "apps": [application(9, status="SELECTED", careAndNetwork=False, organizationName="Familia Ficticia Ortiz", title="Acompañante en Guaynabo",
                municipality="Guaynabo", selectedAt="2026-12-14T16:00:00Z", acceptanceDeadline="2026-12-16T16:00:00Z", credentialsIncluded=0)]}
def click_open(testid, wait, n=0):
    return lambda pg: (pg.get_by_test_id(testid).nth(n).click(), pg.get_by_test_id(wait).wait_for())
def mode_flip(pg):
    pg.get_by_test_id("accept-button").first.click(); pg.get_by_test_id("share-email").wait_for()
    pg.get_by_test_id("accept-confirm").click(); pg.get_by_test_id("mode-changed").wait_for(); pg.get_by_test_id("join-checkbox").wait_for()

# (nombre, ruta, escenario, espera, acción previa, desplazamiento)
SCENES = [
    ("01_inicio", "/profesional", None, "Ofertas de trabajo", None, True),
    ("02_ofertas_lista", "/profesional/ofertas", None, "Cuidado nocturno", None, True),
    ("03_ofertas_vacia", "/profesional/ofertas", {"offers": []}, "No hay ofertas por ahora", None, True),
    ("04_muy_pronto", "/profesional/ofertas", {"off": True}, "Muy pronto", None, True),
    ("05_sin_conexion", "/profesional/ofertas", {"offline": True}, "Sin conexión", None, True),
    ("06_cargando", "/profesional/ofertas", {"slow": True}, None, None, False),
    ("07_detalle_por_hora_verificada", f"/profesional/ofertas/{O1}", None, "Remuneración", None, True),
    ("08_detalle_por_turno_sin_verificar", f"/profesional/ofertas/{O2}", None, "Remuneración", None, True),
    ("09_oferta_no_disponible", "/profesional/ofertas/00000000-0000-4000-8000-000000000999", None, "ya no está disponible", None, True),
    ("10_solicitar_nada_marcado", f"/profesional/ofertas/{O1}/solicitar", None, "Enviar solicitud", None, True),
    ("11_solicitar_credencial_marcada", f"/profesional/ofertas/{O1}/solicitar", None, "Enviar solicitud", lambda pg: pg.get_by_test_id("credential-checkbox").first.check(), True),
    ("12_solicitud_enviada", f"/profesional/ofertas/{O1}/solicitar", None, "Enviar solicitud", lambda pg: (pg.get_by_test_id("apply-submit").click(), pg.get_by_text("Solicitud enviada").wait_for()), True),
    ("13_solicitar_limite", f"/profesional/ofertas/{O1}/solicitar", {"applyError": "NETWORK_APPLICATION_LIMIT"}, "Enviar solicitud",
     lambda pg: (pg.get_by_test_id("apply-submit").click(), pg.get_by_role("alert").wait_for()), True),
    ("14_reportar", f"/profesional/ofertas/{O1}/reportar", None, "Reportar oferta", None, True),
    ("15_reporte_enviado", f"/profesional/ofertas/{O1}/reportar", None, "Reportar oferta",
     lambda pg: (pg.get_by_test_id("report-reason").nth(2).check(), pg.get_by_test_id("report-submit").click(), pg.get_by_text("Gracias por avisar").wait_for()), True),
    ("16_reporte_correo_sin_verificar", f"/profesional/ofertas/{O1}/reportar", {"reportError": "NETWORK_EMAIL_NOT_VERIFIED"}, "Reportar oferta",
     lambda pg: (pg.get_by_test_id("report-reason").first.check(), pg.get_by_test_id("report-submit").click(), pg.get_by_role("alert").wait_for()), True),
    ("17_mis_solicitudes", "/profesional/ofertas/solicitudes", None, "Te seleccionaron", None, True),
    ("18_mis_solicitudes_vacia", "/profesional/ofertas/solicitudes", {"apps": []}, "Aún no has enviado", None, True),
    ("19_aceptar_care_union_desmarcada", "/profesional/ofertas/solicitudes", None, "Te seleccionaron", click_open("accept-button", "join-checkbox"), False),
    ("20_aceptar_network_sin_telefono", "/profesional/ofertas/solicitudes", NO_PHONE_APP, "Te seleccionaron", click_open("accept-button", "share-email"), False),
    ("21_retirar_confirmar", "/profesional/ofertas/solicitudes", None, "Te seleccionaron", click_open("withdraw-button", "confirm-action", 2), False),
    ("22_mis_solicitudes_sin_conexion", "/profesional/ofertas/solicitudes", {"offline": True}, "Sin conexión", None, True),
    ("23_avisos_campana", "/profesional/ofertas", None, "Cuidado nocturno",
     lambda pg: (pg.get_by_role("button", name=re.compile("otificaci", re.I)).first.click(), pg.get_by_text("Te seleccionaron para una oferta").wait_for(), pg.wait_for_timeout(1200)), False),
    ("28_aceptar_condiciones_cambiaron", "/profesional/ofertas/solicitudes", {**NO_PHONE_APP, "noPhone": False, "modeFlip": False}, "Te seleccionaron", mode_flip, False),
]

AGENCY_ME = {"user": {"id": "00000000-0000-4000-8000-000000000009", "email": "admin.ficticia@example.invalid", "phone": None}, "platformAdmin": False,
             "organizations": [{"id": "00000000-0000-4000-8000-000000000010", "name": "Agencia Ficticia Regresión", "type": "AGENCY", "membershipStatus": "ACTIVE", "roles": ["ORGANIZATION_ADMIN"], "features": ["SMARTMATCH"]}]}
# Regresión: las mismas capturas con la build de main y con la de N2 se comparan píxel a píxel (comparar.py).
AGENCY_SCENES = [
    ("24_regresion_agencia_inicio", "/agency", None),
    ("25_regresion_agencia_smartmatch", "/agency/smartmatch", None),
    ("26_regresion_agencia_cuidadores", "/agency/workers", None),
    ("27_regresion_agencia_avisos", "/agency", lambda pg: (pg.get_by_role("button", name=re.compile("otificaci", re.I)).first.click(), pg.wait_for_timeout(1200))),
]

if __name__ == "__main__":
    results = {}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        if MODE != "agencia":
            for name, url, scenario, wait, before, full in SCENES:
                results[name] = shot(b, name, url, scenario, before=before, wait_text=wait, full=full)
        for name, url, before in AGENCY_SCENES:
            results[name] = shot(b, name, url, {"me": AGENCY_ME, "notifs": AGENCY_NOTIFS}, before=before, full=False)
        b.close()
    (OUT / "errores_consola.json").write_text(json.dumps(results, ensure_ascii=False, indent=2))
    print(json.dumps({k: len(v) for k, v in results.items()}, indent=1))
