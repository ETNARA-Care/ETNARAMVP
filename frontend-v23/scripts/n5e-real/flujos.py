"""N5E · L3 — Flujos de ETNARA Network de extremo a extremo contra el BACKEND REAL local (solo datos ficticios).

Cada paso se hace en la pantalla real y se comprueba en la base desechable (psql como superusuario local). Escribe
/tmp/n5e-real/flujos.json y capturas por paso.

  python3 scripts/n5e-real/flujos.py http://127.0.0.1:4183 /tmp/n5e-escenario.json
"""
import json, os, re, subprocess, sys, traceback
from playwright.sync_api import sync_playwright

URL, ESC = sys.argv[1], json.load(open(sys.argv[2]))
OUT = os.environ.get("N5E_OUT_DIR", "/tmp/n5e-real")
os.makedirs(OUT, exist_ok=True)
DB = ESC["db"]
API = ESC["base"]
O, A = ESC["offers"], ESC["orgs"]
SOLO = set(filter(None, os.environ.get("N5E_SOLO", "").split(",")))


def sql(q):
    return subprocess.run(["psql", "-h", "localhost", "-U", "postgres", "-d", DB, "-At", "-c", q], capture_output=True, text=True, check=True).stdout.strip()


resultados, consola = [], []


def flujo(nombre):
    def deco(fn):
        def run(b):
            if SOLO and nombre.split(" ")[0] not in SOLO:
                return
            ctx = b.new_context(viewport={"width": 390, "height": 844}, locale="es-PR")
            pg = ctx.new_page()
            errs = []
            # «Failed to load resource» lo da el navegador por cada respuesta de error o recurso externo bloqueado en este
            # espacio de trabajo (fuentes, mapas): las respuestas del backend se juzgan aparte, abajo, con su ruta.
            pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" and "Failed to load resource" not in m.text else None)
            pg.on("pageerror", lambda e: errs.append("PAGEERROR " + str(e)[:200]))
            pg.on("response", lambda r: errs.append(f"HTTP {r.status} {r.request.method} {re.sub(r'[0-9a-f-]{36}', ':id', r.url.replace(API, ''))}")
                  if r.url.startswith(API) and r.status >= 400 and not ESPERADOS.search(r.url.replace(API, ""))
                  and not (APAGADO[0] and r.status == 404 and "/network" in r.url) else None)
            pasos = []
            try:
                fn(pg, pasos)
                ok = all(p[1] for p in pasos)
            except Exception as e:
                pasos.append(("excepción: " + str(e).split("\n")[0][:240], False, traceback.format_exc()[-600:]))
                ok = False
            pg.screenshot(path=f"{OUT}/flujo_{nombre.split(' ')[0]}_final.png")
            resultados.append({"flujo": nombre, "ok": ok and not errs, "pasos": [{"paso": p[0], "ok": p[1], "detalle": p[2] if len(p) > 2 else ""} for p in pasos], "errores": errs})
            print(("OK  " if ok and not errs else "FALLA ") + nombre, *[f"\n    {'✓' if p[1] else '✗'} {p[0]} {p[2] if len(p) > 2 and not p[1] else ''}" for p in pasos], *[f"\n    ! {e}" for e in errs], flush=True)
            ctx.close()
        run.nombre = nombre
        FLUJOS.append(run)
        return run
    return deco


FLUJOS = []
APAGADO = [False]  # F7: con SHIFT_BOARD apagado, el 404 NOT_AVAILABLE de las rutas de Network es lo esperado
# 404 previstos por diseño en este escenario: módulo de contratos apagado (CONTRACTS_MODULE) y turnos demo sin lugar de servicio.
ESPERADOS = re.compile(r"^/(organizations/[0-9a-f-]{36}/contracts/|platform/contracts/|organizations/[0-9a-f-]{36}/shifts/[0-9a-f-]{36}/service-location$)")


def entrar(pg, cuenta, org=None):
    pg.goto(URL + "/login")
    pg.get_by_label("Correo electrónico o teléfono").fill(ESC["accounts"][cuenta])
    pg.get_by_label("Contraseña").fill(ESC["password"])
    pg.get_by_role("button", name="Iniciar sesión").click()
    pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(600)
    if "/select-organization" in pg.url:
        pg.get_by_role("button", name=re.compile(re.escape(org or ""), re.I)).first.click()
        pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(600)


def ir(pg, ruta):
    pg.goto(URL + ruta); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(500)


def foto(pg, nombre):
    pg.screenshot(path=f"{OUT}/{nombre}.png", full_page=True)


# --- N2 · cuidadora ---------------------------------------------------------------------------------------------------
@flujo("F1 N2 cuidadora: ve ofertas, solicita con credencial y consentimiento, ve «Mis solicitudes»")
def f1(pg, pasos):
    entrar(pg, "ana")
    ir(pg, "/profesional/ofertas")
    n = pg.get_by_test_id("offer-card").count()
    pasos.append(("lista de ofertas publicadas desde el backend real", n > 0, n)); foto(pg, "f1_ofertas")
    ir(pg, f"/profesional/ofertas/{O['paraSolicitar']}")
    pg.get_by_test_id("apply-button").click(); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(400)
    pg.get_by_test_id("credential-checkbox").first.check()
    pg.get_by_role("checkbox", name=re.compile("Doy mi consentimiento")).check()
    foto(pg, "f1_solicitar")
    pg.get_by_test_id("apply-submit").click(); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(800)
    row = sql(f"select a.status, (select count(*) from network_application_credentials c where c.application_id = a.id) from network_applications a join workers w on w.id = a.worker_id join users u on u.id = w.user_id where u.email = '{ESC['accounts']['ana']}' and a.offer_id = '{O['paraSolicitar']}'")
    pasos.append(("la solicitud queda en la base con 1 credencial compartida", row.split("|")[0] == "SUBMITTED" and row.endswith("|1"), row))
    ir(pg, "/profesional/ofertas/solicitudes")
    pasos.append(("aparece en «Mis solicitudes»", pg.get_by_text("Apoyo en el hogar ficticio (Red)").count() > 0)); foto(pg, "f1_mis_solicitudes")


# --- N3 · organización solo Network: seleccionar, aceptación de la cuidadora, contacto y contratación ------------------
@flujo("F2 N3 organización solo Network: selecciona a Ana; Ana acepta; la organización ve el contacto y confirma la contratación")
def f2(pg, pasos):
    app = sql(f"select a.id from network_applications a join workers w on w.id=a.worker_id join users u on u.id=w.user_id where u.email='{ESC['accounts']['ana']}' and a.offer_id='{O['paraSolicitar']}'")
    pasos.append(("existe la solicitud de F1", bool(app), app))
    entrar(pg, "adminN")
    ir(pg, f"/organizacion/network/ofertas/{O['paraSolicitar']}/solicitudes/{app}")
    foto(pg, "f2_solicitud_org")
    pg.get_by_test_id("select").click(); pg.wait_for_timeout(400)
    if pg.get_by_test_id("confirm-action").count():
        pg.get_by_test_id("confirm-action").click()
    pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(700)
    st = sql(f"select status from network_applications where id='{app}'")
    pasos.append(("seleccionada en la base (no es contratación)", st == "SELECTED", st)); foto(pg, "f2_seleccionada")
    ctx2 = pg.context.browser.new_context(viewport={"width": 390, "height": 844}, locale="es-PR"); p2 = ctx2.new_page()
    entrar(p2, "ana"); ir(p2, "/profesional/ofertas/solicitudes")
    p2.get_by_test_id("accept-button").first.click(); p2.wait_for_timeout(400)
    for tid in ("share-phone", "share-email"):
        if p2.get_by_test_id(tid).count():
            p2.get_by_test_id(tid).check()
    foto(p2, "f2_aceptar")
    p2.get_by_test_id("accept-confirm").click(); p2.wait_for_load_state("networkidle"); p2.wait_for_timeout(700)
    st = sql(f"select status from network_applications where id='{app}'")
    pasos.append(("Ana acepta en su portal", st == "ACCEPTED", st)); ctx2.close()
    ir(pg, f"/organizacion/network/ofertas/{O['paraSolicitar']}/solicitudes/{app}")
    if pg.get_by_test_id("show-contact").count():
        pg.get_by_test_id("show-contact").click(); pg.wait_for_timeout(500)
    pasos.append(("la organización ve el contacto que Ana eligió compartir", pg.get_by_test_id("contact-card").count() > 0)); foto(pg, "f2_contacto")
    pg.get_by_test_id("hire").click(); pg.wait_for_timeout(400)
    if pg.get_by_test_id("confirm-action").count():
        pg.get_by_test_id("confirm-action").click()
    pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(700)
    st = sql(f"select status from network_applications where id='{app}'")
    pasos.append(("contratación confirmada en la base", st == "HIRED", st)); foto(pg, "f2_contratada")


# --- N3 · publicar una oferta nueva desde el formulario -----------------------------------------------------------------
@flujo("F3 N3 organización Care y Network: crea, revisa y publica una oferta")
def f3(pg, pasos):
    entrar(pg, "adminA", "Agencia Ficticia Brisa")
    ir(pg, "/agency/network/nueva")
    pg.get_by_test_id("f-title").fill("Compañía en la tarde ficticia")
    pg.get_by_test_id("f-description").fill("Acompañamiento a una persona mayor ficticia durante la tarde.")
    pg.get_by_test_id("f-role").select_option(index=1)
    pg.get_by_test_id("f-setting").select_option(index=1)
    pg.get_by_test_id("f-municipality").select_option(label="Ponce")
    pg.get_by_test_id("f-start-date").fill(sql("select to_char(now() + interval '6 days','YYYY-MM-DD')"))
    pg.get_by_test_id("f-start-time").fill("13:00")
    pg.get_by_test_id("f-end-date").fill(sql("select to_char(now() + interval '6 days','YYYY-MM-DD')"))
    pg.get_by_test_id("f-end-time").fill("17:00")
    pg.get_by_label(re.compile(r"^Monto por (hora|turno)")).fill("16")
    if pg.get_by_test_id("f-reviewed").count():
        pg.get_by_test_id("f-reviewed").check()
    foto(pg, "f3_formulario")
    pg.get_by_test_id("f-save").click(); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(800)
    oid = sql("select id from network_offers where title = 'Compañía en la tarde ficticia'")
    pasos.append(("borrador guardado en la base", bool(oid), oid))
    ir(pg, f"/agency/network/ofertas/{oid}/publicar")
    if pg.get_by_test_id("f-reviewed").count():
        pg.get_by_test_id("f-reviewed").check()
    foto(pg, "f3_publicar")
    pg.get_by_test_id("publish-button").click(); pg.wait_for_timeout(400)
    if pg.get_by_test_id("confirm-action").count():
        pg.get_by_test_id("confirm-action").click()
    pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(800)
    st = sql(f"select status, estimated_total_cents from network_offers where id='{oid}'")
    pasos.append(("publicada; total estimado 4 h × 16 = 64,00", st == "PUBLISHED|6400", st))


# --- N4 / N5A / N5P · Central modera reportes con motivo; solo ve la fecha ---------------------------------------------
@flujo("F4 N4/N5A/N5P Central: reportes solo con fecha, mantiene uno con motivo obligatorio, queda en la auditoría")
def f4(pg, pasos):
    entrar(pg, "central")
    ir(pg, "/platform/network/reportes")
    foto(pg, "f4_reportes")
    items = pg.get_by_test_id("report-item")
    pasos.append(("reportes visibles", items.count() >= 2, items.count()))
    texto = pg.get_by_test_id("report-group").first.inner_text() if pg.get_by_test_id("report-group").count() else ""
    pasos.append(("ninguna hora en la lista (solo fecha, N5P)", not re.search(r"\d{1,2}:\d{2}|a\.\s?m\.|p\.\s?m\.", texto), texto[:200]))
    api = sql(f"select count(*) from network_offer_reports where offer_id='{O['paraReportar']}'")
    pasos.append(("2 reportes en la base", api == "2", api))
    pg.get_by_test_id("uphold").first.click(); pg.wait_for_timeout(400)
    foto(pg, "f4_mantener_dialogo")
    if pg.get_by_test_id("confirm-reason-code").count():
        pg.get_by_test_id("confirm-reason-code").select_option(index=1)
        pg.get_by_test_id("confirm-reason-note").fill("Revisado por Central: pide dinero por adelantado (ficticio).")
    elif pg.get_by_test_id("confirm-reason").count():
        pg.get_by_test_id("confirm-reason").fill("Revisado por Central: pide dinero por adelantado (ficticio).")
    pg.get_by_test_id("confirm-action").click(); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(800)
    aud = sql("select count(*) from network_admin_decisions where report_id is not null or kind ilike '%report%'")
    pasos.append(("la decisión queda en la auditoría administrativa", int(aud or 0) >= 1, aud))
    ir(pg, "/platform/network/auditoria"); foto(pg, "f4_auditoria")
    pasos.append(("la auditoría la muestra", pg.get_by_test_id("audit-item").count() >= 1, pg.get_by_test_id("audit-item").count()))


# --- N5C · pausa voluntaria y reanudación ------------------------------------------------------------------------------
@flujo("F5 N5C organización: pausa voluntaria con motivo y reanudación")
def f5(pg, pasos):
    entrar(pg, "adminA", "Agencia Ficticia Brisa")
    ir(pg, f"/agency/network/ofertas/{O['paraPausar']}")
    pg.get_by_test_id("pause-offer").click(); pg.wait_for_timeout(400)
    if pg.get_by_test_id("org-reason-code").count():
        pg.get_by_test_id("org-reason-code").select_option(index=1)
    foto(pg, "f5_pausar")
    pg.get_by_test_id("confirm-action").click(); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(800)
    st = sql(f"select status from network_offers where id='{O['paraPausar']}'")
    pasos.append(("pausada por la organización", st == "PAUSED", st)); foto(pg, "f5_pausada")
    pg.get_by_test_id("resume-offer").click(); pg.wait_for_timeout(400)
    if pg.get_by_test_id("confirm-action").count():
        pg.get_by_test_id("confirm-action").click()
    pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(800)
    st = sql(f"select status from network_offers where id='{O['paraPausar']}'")
    pasos.append(("reanudada", st == "PUBLISHED", st))


# --- N5P · tercer reporte: pausa inmediata, aviso a la organización diferido a la ventana --------------------------------
@flujo("F6 N5P tercer reporte: la oferta se pausa ya; el aviso a la organización espera a la ventana y llega una sola vez")
def f6(pg, pasos):
    # Oferta nueva de la Agencia Brisa (F4 cerró la de los dos primeros reportes): Eva y Flor reportan por la API y
    # Dora, la tercera, por la pantalla. El umbral es 3.
    import urllib.request
    def api(m, path, t=None, body=None):
        rq = urllib.request.Request(API + path, method=m, data=json.dumps(body).encode() if body is not None else None,
                                    headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + t} if t else {})})
        with urllib.request.urlopen(rq) as r:
            return json.loads(r.read() or b"{}")
    oid = sql(f"select id from network_offers where organization_id='{A['A']}' and status='PUBLISHED' and title like 'Cuidado diurno ficticio 1%' order by title limit 1")
    for k in ("eva", "flor"):
        t = api("POST", "/auth/login", body={"email": ESC["accounts"][k], "password": ESC["password"]})["token"]
        api("POST", f"/me/network/offers/{oid}/flags", t, {"reason": "ASKS_FOR_MONEY", "note": "Pide un pago adelantado (texto ficticio)."})
    pasos.append(("2 reportes previos, oferta aún publicada", sql(f"select status from network_offers where id='{oid}'") == "PUBLISHED"))
    entrar(pg, "dora")
    ir(pg, f"/profesional/ofertas/{oid}/reportar")
    pg.locator('[data-testid="report-reason"][value="ASKS_FOR_MONEY"]').check()
    if pg.get_by_test_id("report-note").count():
        pg.get_by_test_id("report-note").fill("Pide un pago adelantado (texto ficticio).")
    foto(pg, "f6_reportar")
    pg.get_by_test_id("report-submit").click(); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(800)
    st = sql(f"select status, paused_reason from network_offers where id='{oid}'")
    cola = sql("select count(*) from network_deferred_org_notices where delivered_at is null")
    av = sql(f"select count(*) from notifications n join organization_memberships m on m.user_id = n.user_id where m.organization_id='{A['A']}' and n.notification_type='NETWORK_OFFERS_PAUSED'")
    pasos.append(("estado tras el reporte (pausada si se alcanzó el umbral)", st.startswith("PAUSED"), st))
    pasos.append(("aviso a la organización en cola, no entregado aún", cola == "1" and av == "0", f"cola={cola} avisos={av}"))
    ventana = sql("select public.app_network_notice_window(now())")
    n1 = sql(f"select public.app_network_deferred_notices_deliver_at('{ventana}'::timestamptz)")
    n2 = sql(f"select public.app_network_deferred_notices_deliver_at('{ventana}'::timestamptz + interval '1 minute')")
    av = sql(f"select count(*) from notifications n join organization_memberships m on m.user_id = n.user_id where m.organization_id='{A['A']}' and n.notification_type='NETWORK_OFFERS_PAUSED'")
    pasos.append(("en la ventana se entrega una vez; repetir no duplica", n1 == "1" and n2 == "0" and av == "1", f"ventana={ventana} n1={n1} n2={n2} avisos={av}"))


# --- N5C · liberar una aceptada (Care: se une a la organización) --------------------------------------------------------
@flujo("F8 N5C organización Care y Network: selecciona a Bea, Bea acepta uniéndose, la organización la libera con categoría; Bea solo ve la categoría")
def f8(pg, pasos):
    app = ESC["apps"]["bea"]
    entrar(pg, "adminA", "Agencia Ficticia Brisa")
    ir(pg, f"/agency/network/ofertas/{O['conSolicitudes']}/solicitudes/{app}")
    pg.get_by_test_id("select").click(); pg.wait_for_timeout(400)
    if pg.get_by_test_id("confirm-action").count():
        pg.get_by_test_id("confirm-action").click()
    pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(700)
    pasos.append(("seleccionada", sql(f"select status from network_applications where id='{app}'") == "SELECTED"))
    ctx2 = pg.context.browser.new_context(viewport={"width": 390, "height": 844}, locale="es-PR"); p2 = ctx2.new_page()
    entrar(p2, "bea"); ir(p2, "/profesional/ofertas/solicitudes")
    p2.get_by_test_id("accept-button").first.click(); p2.wait_for_timeout(400)
    if p2.get_by_test_id("join-checkbox").count():
        p2.get_by_test_id("join-checkbox").check()
    p2.get_by_test_id("accept-confirm").click(); p2.wait_for_load_state("networkidle"); p2.wait_for_timeout(700)
    pasos.append(("Bea acepta", sql(f"select status from network_applications where id='{app}'") == "ACCEPTED"))
    ir(pg, f"/agency/network/ofertas/{O['conSolicitudes']}/solicitudes/{app}")
    pg.get_by_test_id("release").click(); pg.wait_for_timeout(400)
    pg.get_by_test_id("org-reason-code").select_option(value="TURNO_CUBIERTO")
    foto(pg, "f8_liberar")
    pg.get_by_test_id("confirm-action").click(); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(800)
    st = sql(f"select a.status, d.reason_code from network_applications a join network_org_decisions d on d.application_id = a.id where a.id='{app}' and d.action='RELEASE'")
    pasos.append(("liberada en la base, con categoría y en el historial de decisiones", st == "CLOSED|TURNO_CUBIERTO", st))
    ir(p2, "/profesional/ofertas/solicitudes"); foto(p2, "f8_bea_liberada")
    txt = p2.locator("main").inner_text()
    pasos.append(("Bea ve la categoría y no la nota ni quién decidió", "turno" in txt.lower() and "admin.brisa" not in txt, txt[:160])); ctx2.close()


# --- N5B · paginación de las ofertas de la organización y de las identidades en Central ---------------------------------
@flujo("F9 N5B paginación y vencimientos: Central carga la segunda página de ofertas sin duplicados ni huecos; ve la identidad por vencer")
def f9(pg, pasos):
    entrar(pg, "central"); ir(pg, "/platform/network/ofertas")
    filas = lambda: pg.evaluate("() => [...document.querySelectorAll('[data-testid=offer-card],[data-testid=offer-table] tbody tr')].filter(e => e.offsetParent !== null).map(e => e.innerText)")
    antes = len(filas())
    pg.get_by_role("button", name=re.compile("Cargar más", re.I)).first.click(); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(700)
    t = filas()
    total = int(sql("select count(*) from network_offers where status <> 'DRAFT'"))
    pasos.append(("segunda página: todas las ofertas, sin duplicados", antes == 50 and len(t) == total and len(set(t)) == len(t), f"{antes}→{len(t)} de {total}, únicas {len(set(t))}"))
    foto(pg, "f9_paginacion")
    ir(pg, "/platform/network/identidades"); foto(pg, "f9_identidades")
    pasos.append(("Central ve «Red Ficticia Solo Network» por vencer", pg.get_by_test_id("identity-item").filter(has_text="Red Ficticia Solo Network").count() == 1))


# --- N5A · Central pausa una oferta con motivo; la decisión queda en la auditoría ---------------------------------------
@flujo("F10 N5A Central: pausa una oferta con motivo obligatorio; sin motivo no se guarda; queda en la auditoría")
def f10(pg, pasos):
    oid = sql(f"select id from network_offers where organization_id='{A['A']}' and status='PUBLISHED' and title like 'Cuidado diurno ficticio 2%' order by title limit 1")
    entrar(pg, "central"); ir(pg, f"/platform/network/ofertas/{oid}")
    btn = pg.get_by_role("button", name=re.compile("^Retener", re.I)).first
    btn.click(); pg.wait_for_timeout(400)
    pg.get_by_test_id("confirm-action").click(); pg.wait_for_timeout(500)
    pasos.append(("sin motivo no se guarda", sql(f"select status from network_offers where id='{oid}'") == "PUBLISHED"))
    if pg.get_by_test_id("confirm-reason-code").count():
        pg.get_by_test_id("confirm-reason-code").select_option(index=1)
        pg.get_by_test_id("confirm-reason-note").fill("Revisión de Central con datos ficticios.")
    else:
        pg.get_by_test_id("confirm-reason").fill("Revisión de Central con datos ficticios.")
    foto(pg, "f10_pausar_central")
    pg.get_by_test_id("confirm-action").click(); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(800)
    pasos.append(("pausada por Central", sql(f"select status from network_offers where id='{oid}'") == "PAUSED"))
    pasos.append(("decisión con motivo en la auditoría", sql(f"select count(*) from network_admin_decisions where offer_id='{oid}' and reason is not null") != "0",
                  sql(f"select action, result, left(reason,30) from network_admin_decisions where offer_id='{oid}'")))


# --- Interruptores ------------------------------------------------------------------------------------------------------
@flujo("F7 interruptor SHIFT_BOARD apagado: Network no está disponible en ningún portal, sin errores; se vuelve a encender")
def f7(pg, pasos):
    sql("update platform_feature_switches set enabled=false where code='SHIFT_BOARD'")
    APAGADO[0] = True
    try:
        entrar(pg, "ana"); ir(pg, "/profesional/ofertas"); foto(pg, "f7_cuidadora_apagado")
        pasos.append(("cuidadora: ninguna oferta visible", pg.get_by_test_id("offer-card").count() == 0))
        ctx2 = pg.context.browser.new_context(viewport={"width": 390, "height": 844}, locale="es-PR"); p2 = ctx2.new_page()
        entrar(p2, "adminA", "Agencia Ficticia Brisa"); ir(p2, "/agency/network"); foto(p2, "f7_org_apagado")
        pasos.append(("organización: sin lista de ofertas", p2.get_by_test_id("org-offer-card").count() == 0)); ctx2.close()
    finally:
        sql("update platform_feature_switches set enabled=true where code='SHIFT_BOARD'")
        APAGADO[0] = False


with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for f in FLUJOS:
        f(b)
    b.close()
json.dump(resultados, open(f"{OUT}/flujos.json", "w"), ensure_ascii=False, indent=1)
print(f"\n{sum(r['ok'] for r in resultados)}/{len(resultados)} flujos")
