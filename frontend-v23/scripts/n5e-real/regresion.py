"""N5E · L3 — Regresión de Care contra el BACKEND REAL local con Network integrado (solo datos ficticios).

Autenticación, permisos entre portales y organizaciones, SmartMatch, Wallet, hogares, Familia y notificaciones. El
segundo factor (MFA) se prueba aparte, con un backend con MFA_ENFORCEMENT=on (R8, argumentos 3 y 4).

  python3 scripts/n5e-real/regresion.py http://127.0.0.1:4183 /tmp/n5e-escenario.json [http://127.0.0.1:4184 /tmp/n5e-mfa.json]
"""
import base64, hashlib, hmac, json, os, re, struct, subprocess, sys, time, traceback
from playwright.sync_api import sync_playwright

URL, ESC = sys.argv[1], json.load(open(sys.argv[2]))
MFA_URL, MFA = (sys.argv[3], json.load(open(sys.argv[4]))) if len(sys.argv) > 4 else (None, None)
OUT = os.environ.get("N5E_OUT_DIR", "/tmp/n5e-real")
os.makedirs(OUT, exist_ok=True)
API = ESC["base"]
ESPERADOS = re.compile(r"^/(organizations/[0-9a-f-]{36}/contracts/|platform/contracts/|organizations/[0-9a-f-]{36}/shifts/[0-9a-f-]{36}/service-location$)")
SOLO = set(filter(None, os.environ.get("N5E_SOLO", "").split(",")))


def sql(q, db=None):
    return subprocess.run(["psql", "-h", "localhost", "-U", "postgres", "-d", db or ESC["db"], "-At", "-c", q], capture_output=True, text=True, check=True).stdout.strip()


resultados, PRUEBAS = [], []
PERMITIDOS = [set()]  # rutas con 4xx previstos dentro de una prueba concreta (p. ej. el 401 de la contraseña errónea)


def prueba(nombre):
    def deco(fn):
        def run(b):
            if SOLO and nombre.split(" ")[0] not in SOLO:
                return
            ctx = b.new_context(viewport={"width": 390, "height": 844}, locale="es-PR")
            pg = ctx.new_page(); errs, pasos = [], []
            PERMITIDOS[0] = set()
            pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" and "Failed to load resource" not in m.text else None)
            pg.on("pageerror", lambda e: errs.append("PAGEERROR " + str(e)[:200]))
            def resp(r):
                base = MFA["base"] if MFA and r.url.startswith(MFA["base"]) else API
                if not r.url.startswith(base) or r.status < 400:
                    return
                ruta = re.sub(r"[0-9a-f-]{36}", ":id", r.url.replace(base, "").split("?")[0])
                if ESPERADOS.search(r.url.replace(base, "").split("?")[0]) or f"{r.status} {ruta}" in PERMITIDOS[0]:
                    return
                errs.append(f"HTTP {r.status} {r.request.method} {ruta}")
            pg.on("response", resp)
            try:
                fn(pg, pasos)
            except Exception as e:
                pasos.append(("excepción: " + str(e).split("\n")[0][:240], False, traceback.format_exc()[-500:]))
            pg.screenshot(path=f"{OUT}/regresion_{nombre.split(' ')[0]}_final.png")
            ok = all(p[1] for p in pasos) and not errs
            resultados.append({"prueba": nombre, "ok": ok, "pasos": [{"paso": p[0], "ok": p[1], "detalle": str(p[2]) if len(p) > 2 else ""} for p in pasos], "errores": errs})
            print(("OK  " if ok else "FALLA ") + nombre, *[f"\n    {'✓' if p[1] else '✗'} {p[0]} {p[2] if len(p) > 2 and not p[1] else ''}" for p in pasos], *[f"\n    ! {e}" for e in errs], flush=True)
            ctx.close()
        PRUEBAS.append(run)
        return run
    return deco


def entrar(pg, cuenta, org=None, url=None, esc=None):
    esc = esc or ESC; url = url or URL
    pg.goto(url + "/login")
    pg.get_by_label("Correo electrónico o teléfono").fill(esc["accounts"][cuenta])
    pg.get_by_label("Contraseña").fill(esc["password"])
    pg.get_by_role("button", name="Iniciar sesión").click()
    pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(600)
    if "/select-organization" in pg.url and org:
        pg.get_by_role("button", name=re.compile(re.escape(org), re.I)).first.click()
        pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(600)


def ir(pg, ruta):
    pg.goto(URL + ruta); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(500)


def ruta(pg):
    return pg.url.replace(URL, "").replace(MFA_URL or "##", "")


@prueba("R1 autenticación: contraseña errónea no entra; la correcta sí; cerrar sesión protege las rutas")
def r1(pg, pasos):
    PERMITIDOS[0] = {"401 /auth/login"}
    pg.goto(URL + "/login")
    pg.get_by_label("Correo electrónico o teléfono").fill(ESC["accounts"]["maria"])
    pg.get_by_label("Contraseña").fill("no-es-la-contraseña")
    pg.get_by_role("button", name="Iniciar sesión").click(); pg.wait_for_timeout(1200)
    pasos.append(("contraseña errónea: sigue en /login con un mensaje", ruta(pg).startswith("/login") and pg.get_by_role("alert").count() > 0, ruta(pg)))
    entrar(pg, "maria")
    pasos.append(("contraseña correcta: portal de la cuidadora", ruta(pg).startswith("/caregiver"), ruta(pg)))
    # El cierre de sesión está en el menú de la cuenta (N5D: panel desplegable con aria-controls).
    pg.locator("header button[aria-controls]").last.click(); pg.wait_for_timeout(300)
    pg.get_by_role("button", name="Cerrar sesión").click(); pg.wait_for_timeout(800)
    ir(pg, "/caregiver/today")
    pasos.append(("tras cerrar sesión, una ruta protegida vuelve a /login", ruta(pg).startswith("/login"), ruta(pg)))


@prueba("R2 permisos: cada rol solo entra a su portal; una organización no abre ofertas ajenas; solo Network no abre Care")
def r2(pg, pasos):
    entrar(pg, "maria"); ir(pg, "/agency")
    pasos.append(("cuidadora no entra a Administración", not ruta(pg).startswith("/agency"), ruta(pg)))
    ir(pg, "/platform")
    pasos.append(("cuidadora no entra a Central", not ruta(pg).startswith("/platform"), ruta(pg)))
    ctx = pg.context.browser.new_context(viewport={"width": 390, "height": 844}, locale="es-PR"); p2 = ctx.new_page()
    entrar(p2, "familia"); p2.goto(URL + "/caregiver/today"); p2.wait_for_load_state("networkidle"); p2.wait_for_timeout(500)
    pasos.append(("familia no entra al portal de la cuidadora", not p2.url.replace(URL, "").startswith("/caregiver"), p2.url.replace(URL, ""))); ctx.close()
    ctx = pg.context.browser.new_context(viewport={"width": 390, "height": 844}, locale="es-PR"); p3 = ctx.new_page()
    PERMITIDOS[0] = {"404 /organizations/:id/network/offers/:id", "403 /organizations/:id/network/offers/:id"}
    entrar(p3, "adminN")
    ajena = ESC["offers"]["conSolicitudes"]
    p3.goto(URL + f"/organizacion/network/ofertas/{ajena}"); p3.wait_for_load_state("networkidle"); p3.wait_for_timeout(600)
    txt = p3.locator("main").inner_text()
    pasos.append(("organización solo Network no ve la oferta de otra organización", "Acompañamiento nocturno ficticio" not in txt, txt[:120]))
    p3.goto(URL + "/agency/residents"); p3.wait_for_load_state("networkidle"); p3.wait_for_timeout(600)
    pasos.append(("organización solo Network no abre residentes de Care", not p3.url.replace(URL, "").startswith("/agency/residents"), p3.url.replace(URL, ""))); ctx.close()


@prueba("R3 SmartMatch: con el módulo encendido para la organización demo, Administración y la cuidadora abren SmartMatch sin errores")
def r3(pg, pasos):
    org = sql("select organization_id from organization_memberships m join users u on u.id=m.user_id where u.email='admin@demo.etnara.care' limit 1")
    sql(f"insert into organization_features (organization_id, feature_code, enabled) values ('{org}','SMARTMATCH',true) on conflict (organization_id, feature_code) do update set enabled=true")
    entrar(pg, "demoAdmin", "Demo"); ir(pg, "/agency/smartmatch")
    pasos.append(("Administración: /agency/smartmatch abre", ruta(pg).startswith("/agency/smartmatch"), ruta(pg)))
    pg.screenshot(path=f"{OUT}/r3_smartmatch_admin.png")
    ctx = pg.context.browser.new_context(viewport={"width": 390, "height": 844}, locale="es-PR"); p2 = ctx.new_page()
    entrar(p2, "maria"); p2.goto(URL + "/caregiver/smartmatch"); p2.wait_for_load_state("networkidle"); p2.wait_for_timeout(600)
    pasos.append(("cuidadora: /caregiver/smartmatch abre", p2.url.replace(URL, "").startswith("/caregiver/smartmatch"), p2.url.replace(URL, "")))
    p2.screenshot(path=f"{OUT}/r3_smartmatch_cuidadora.png"); ctx.close()


@prueba("R4 Wallet: la credencial sigue en la cartera; compartirla en Network no crea un permiso de la Wallet (192) y el acceso termina al contratar")
def r4(pg, pasos):
    entrar(pg, "ana"); ir(pg, "/profesional/cartera")
    pasos.append(("la credencial CPR aparece en la cartera", pg.get_by_text(re.compile("CPR|RCP")).count() > 0))
    pg.screenshot(path=f"{OUT}/r4_cartera.png")
    w = sql(f"select w.id from workers w join users u on u.id=w.user_id where u.email='{ESC['accounts']['ana']}'")
    pasos.append(("ningún permiso de la Wallet (192) creado por Network", sql(f"select count(*) from caregiver_wallet_grants where worker_id='{w}'") == "0"))
    # 198: la organización lee la credencial solo mientras decide; al contratar (F2) el acceso se retira.
    pasos.append(("tras la contratación ya no queda acceso de Network a la credencial",
                  sql(f"select count(*) from network_application_credentials c join network_applications a on a.id=c.application_id where a.worker_id='{w}'") == "0"))


@prueba("R5 hogares: la administración del hogar abre el panel, la sede y su residente; la familia del hogar entra a su portal")
def r5(pg, pasos):
    entrar(pg, "adminH"); ir(pg, "/agency/hogar")
    pasos.append(("panel del hogar", ruta(pg).startswith("/agency/hogar"), ruta(pg)))
    ir(pg, f"/agency/hogar/establecimientos/{ESC['hogar']['sede']}")
    pasos.append(("sede con su residente ficticia", pg.get_by_text("Luz").count() > 0))
    pg.screenshot(path=f"{OUT}/r5_hogar_sede.png")
    ctx = pg.context.browser.new_context(viewport={"width": 390, "height": 844}, locale="es-PR"); p2 = ctx.new_page()
    entrar(p2, "famH")
    pasos.append(("familia del hogar en su portal", p2.url.replace(URL, "").startswith("/family"), p2.url.replace(URL, ""))); ctx.close()


@prueba("R6 Familia: la familia demo ve «Hoy» sin datos internos y no ve nada de Network")
def r6(pg, pasos):
    entrar(pg, "familia"); ir(pg, "/family/today")
    txt = pg.locator("body").inner_text()
    pasos.append(("«Hoy» de la familia abre con contenido", len(txt.strip()) > 50))
    pasos.append(("ningún rastro de Network ni de notas internas", not re.search(r"Network|Ofertas de trabajo|nota interna", txt, re.I), txt[:120]))
    pg.screenshot(path=f"{OUT}/r6_familia_hoy.png")


@prueba("R7 notificaciones: el aviso diferido de F6 está en la campana de la Agencia Brisa; «Marcar todas» persiste al recargar")
def r7(pg, pasos):
    entrar(pg, "adminA", "Agencia Ficticia Brisa"); ir(pg, "/agency")
    bell = pg.get_by_role("button", name=re.compile("^Notificaciones")).first
    bell.click(); pg.wait_for_timeout(600)
    panel = pg.get_by_role("dialog").first.inner_text()
    pasos.append(("el aviso de pausa por reportes está en la campana", re.search(r"paus", panel, re.I) is not None, panel[:200]))
    # Revisión N5E (N5): además del texto, la base confirma que el aviso DIFERIDO de F6 (la oferta de la cola de la 216) llegó
    # exactamente una vez y con la hora de la ventana, no la del reporte. (La pausa de Central de F10 avisa al momento: es otro aviso.)
    uid0 = sql(f"select id from users where email='{ESC['accounts']['adminA']}'")
    fila = sql(f"select count(*), to_char(min(n.created_at) at time zone 'America/Puerto_Rico','HH24:MI') from notifications n join network_deferred_org_notices d "
               f"on d.offer_id = n.related_entity_id where n.user_id='{uid0}' and n.notification_type='NETWORK_OFFERS_PAUSED'")
    pasos.append(("el aviso diferido de F6 está una sola vez y con la hora de la ventana (07:00 o 17:00)", fila.split("|")[0] == "1" and fila.split("|")[1] in ("07:00", "17:00"), fila))
    pg.screenshot(path=f"{OUT}/r7_campana.png")
    uid = sql(f"select id from users where email='{ESC['accounts']['adminA']}'")
    sql(f"update notifications set read_at = null where user_id='{uid}'")  # repetible: parte siempre con avisos sin leer
    pg.reload(); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(600)
    pg.get_by_role("button", name=re.compile("^Notificaciones")).first.click(); pg.wait_for_timeout(600)
    antes = sql(f"select count(*) from notifications where user_id='{uid}' and read_at is null")
    mk = pg.get_by_role("button", name="Marcar todas")
    if mk.count():
        mk.click(); pg.wait_for_timeout(800)
    pg.reload(); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(600)
    despues = sql(f"select count(*) from notifications where user_id='{uid}' and read_at is null")
    pasos.append(("sin leer → 0 en la base tras «Marcar todas» y recargar", int(antes) > 0 and despues == "0", f"{antes}→{despues}"))


def totp(secret, t=None):
    key = base64.b32decode(secret.replace(" ", "").upper() + "=" * (-len(secret.replace(" ", "")) % 8))
    c = struct.pack(">Q", int((t or time.time()) // 30))
    h = hmac.new(key, c, hashlib.sha1).digest(); o = h[-1] & 15
    return f"{(struct.unpack('>I', h[o:o + 4])[0] & 0x7fffffff) % 1000000:06d}"


@prueba("R8 MFA obligatorio (backend con MFA_ENFORCEMENT=on): Central se inscribe con código por correo y app, y vuelve a entrar con el código")
def r8(pg, pasos):
    if not MFA:
        pasos.append(("backend MFA no indicado", False)); return
    PERMITIDOS[0] = {"401 /auth/login", "403 /auth/login"}
    entrar(pg, "central", url=MFA_URL, esc=MFA)
    pg.wait_for_timeout(800)
    secreto = pg.locator("span.font-mono").first.inner_text() if pg.locator("span.font-mono").count() else ""
    pasos.append(("pide inscribir el segundo factor y muestra el secreto", len(secreto.replace(" ", "")) >= 16, secreto[:6] + "…"))
    pg.screenshot(path=f"{OUT}/r8_mfa_inscripcion.png")
    correos = open(MFA_URL and "/tmp/n5e-mfa.json.mfa-mails").read() if os.path.exists("/tmp/n5e-mfa.json.mfa-mails") else ""
    cod = re.findall(r"\b(\d{8})\b", correos)
    pasos.append(("el código de 8 dígitos llegó por correo (captura local)", bool(cod)))
    if pg.get_by_label("Código del correo (8 dígitos)").count():
        pg.get_by_label("Código del correo (8 dígitos)").fill(cod[-1] if cod else "")
    pg.get_by_label("Código de 6 dígitos").fill(totp(secreto))
    pg.get_by_role("button", name="Activar y entrar").click(); pg.wait_for_timeout(1500)
    pg.screenshot(path=f"{OUT}/r8_mfa_recuperacion.png")
    pasos.append(("muestra los códigos de recuperación", pg.get_by_role("button", name="Ya los guardé, entrar").count() == 1))
    pg.get_by_role("button", name="Ya los guardé, entrar").click(); pg.wait_for_timeout(1500)
    pasos.append(("inscripción completa: entra a Central", "/platform" in pg.url, pg.url.replace(MFA_URL, "")))
    uid = sql("select id from users where email='central@ficticio.invalid'", MFA["db"])
    pasos.append(("factor guardado cifrado en la base", sql(f"select count(*) from user_mfa where user_id='{uid}'", MFA["db"]) != "0"))
    ctx = pg.context.browser.new_context(viewport={"width": 390, "height": 844}, locale="es-PR"); p2 = ctx.new_page()
    entrar(p2, "central", url=MFA_URL, esc=MFA)
    time.sleep(31 - time.time() % 30)  # un código nuevo (no reutilizar el de la inscripción)
    p2.get_by_label("Código de 6 dígitos").fill(totp(secreto))
    p2.get_by_role("button", name=re.compile("Verificar|Entrar", re.I)).first.click(); p2.wait_for_timeout(1500)
    pasos.append(("segundo inicio de sesión con el código de la app", "/platform" in p2.url, p2.url.replace(MFA_URL, ""))); ctx.close()


with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for f in PRUEBAS:
        f(b)
    b.close()
json.dump(resultados, open(f"{OUT}/regresion.json", "w"), ensure_ascii=False, indent=1)
print(f"\n{sum(r['ok'] for r in resultados)}/{len(resultados)} pruebas de regresión")
