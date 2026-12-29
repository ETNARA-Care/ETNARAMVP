"""
N5C · pruebas en navegador con datos FICTICIOS (N5C_FICTICIO; backends simulados fuera de src/).

  python3 ejecutar.py interaccion   <salida> <url>            flujos reales con clics y aserciones (organización, cuidadora, Central)
  python3 ejecutar.py capturas      <salida> <url>            pantallas nuevas en móvil (390), tablet (820) y escritorio (1280)
  python3 ejecutar.py accesibilidad <salida> <url> <axe.js>   5 tamaños: nada tapado, 44 px, sin desplazamiento horizontal, axe-core

La app se construye con VITE_API_URL=https://api.capturas.invalid (dominio reservado que no existe).
Organización: fake_backend_n5c.py (215 sobre el de N3). Cuidadora: el de N2. Central: el de N4 con N5B_PAGED=1 y {"n5c": True}.
"""
import importlib.util
import json
import os
import re
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
os.environ["N5B_PAGED"] = "1"
import fake_backend_n5c as org  # noqa: E402


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


central = load("n4_fake_backend", HERE.parent / "n4-capturas" / "fake_backend.py")
MODE, OUT, BASE = sys.argv[1], Path(sys.argv[2]), sys.argv[3]
OUT.mkdir(parents=True, exist_ok=True)
AXE = sys.argv[4] if len(sys.argv) > 4 else "/tmp/axe/package/axe.min.js"
sys.argv = [sys.argv[0], str(OUT / "_n2"), BASE, "ninguno"]  # capturas.py de N2 lee argv al importarse
cg = load("n2_capturas", HERE.parent / "n2-capturas" / "capturas.py")

CHROME = "/usr/bin/google-chrome"
MOBILE, TABLET, DESKTOP = (390, 844), (820, 1180), (1280, 800)
uid = org.uid
O1, O12, O13 = uid(101), uid(112), uid(113)
A15, A16, A17 = uid(215), uid(216), uid(217)
OFF = "/agency/network/ofertas"
NOTE_PRIVATE = "Nota interna ficticia que la cuidadora nunca debe ver."


def ctx_page(browser, viewport, token):
    ctx = browser.new_context(viewport={"width": viewport[0], "height": viewport[1]}, device_scale_factor=1, service_workers="block",
                              locale="es-PR", timezone_id="America/Puerto_Rico", is_mobile=viewport[0] < 700, has_touch=viewport[0] < 1000)
    ctx.add_init_script(f"sessionStorage.setItem('etnara.session.token', '{token}'); try {{ localStorage.setItem('etnara.lang', 'es'); }} catch (e) {{}}")
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "capturas.invalid" not in m.text and "Failed to load resource" not in m.text else None)
    return ctx, page, errors


def open_org(browser, url, scenario=None, viewport=MOBILE):
    ctx, page, errors = ctx_page(browser, viewport, org.TOKEN)
    be = org.Backend(scenario)
    page.route("https://api.capturas.invalid/**", be.handle)
    page.goto(BASE + url); page.wait_for_load_state("networkidle")
    return ctx, page, be, errors


def open_central(browser, url, scenario=None, viewport=DESKTOP):
    ctx, page, errors = ctx_page(browser, viewport, central.TOKEN)
    be = central.Backend(scenario)
    page.route("https://api.capturas.invalid/**", be.handle)
    page.goto(BASE + url); page.wait_for_load_state("networkidle")
    return ctx, page, be, errors


RELEASED = cg.application(8, status="CLOSED", organizationName="Agencia Ficticia Cuidar Bien", title="Cuidado de tarde en Ponce", acceptedAt="2026-12-14T18:00:00Z",
                          credentialsIncluded=0, offerActionable=False,
                          release={"reasonCode": "TURNO_CUBIERTO", "reasonLabel": "La organización cubrió el turno de otra forma", "releasedAt": "2026-12-15T10:00:00Z"})
PAUSED_ACCEPTED = cg.application(9, status="ACCEPTED", organizationName="Agencia Ficticia Cuidar Bien", title="Acompañante en Juana Díaz", municipality="Juana Díaz",
                                 acceptedAt="2026-12-13T18:00:00Z", offerPaused=True, offerActionable=False)
CG_NOTIFS = {"items": [
    {"id": "r1", "type": "NETWORK_APPLICATION_RELEASED", "summary": "Notificación", "relatedEntityType": "network_application", "relatedEntityId": RELEASED["id"],
     "careRecipientId": None, "shiftId": None, "workerMembershipId": None, "createdAt": "2026-12-15T10:00:00Z", "readAt": None},
    {"id": "r2", "type": "NETWORK_OFFER_PAUSED_BY_ORG", "summary": "Notificación", "relatedEntityType": "network_application", "relatedEntityId": PAUSED_ACCEPTED["id"],
     "careRecipientId": None, "shiftId": None, "workerMembershipId": None, "createdAt": "2026-12-14T12:00:00Z", "readAt": None},
], "nextCursor": None}
CG_SCEN = {"apps": [RELEASED, PAUSED_ACCEPTED] + cg.APPS[:2], "notifs": CG_NOTIFS}


def open_cg(browser, url, scenario=None, viewport=MOBILE):
    ctx, page, errors = ctx_page(browser, viewport, cg.TOKEN)
    seen = cg.install(page, dict(scenario or CG_SCEN))
    page.goto(BASE + url); page.wait_for_load_state("networkidle")
    return ctx, page, seen, errors


def shot(page, name):
    page.wait_for_timeout(350)
    page.screenshot(path=str(OUT / f"{name}.png"))


def posts(be, suffix):
    return [r for r in be.log if r["method"] == "POST" and r["path"].endswith(suffix)]


# ================================================================================================== interacción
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
        """Pausa voluntaria: motivo obligatorio, cuerpo exacto, estado, historial y avisos sin duplicar."""
        ctx, pg, be, errs = open_org(b, f"{OFF}/{O12}", viewport=DESKTOP)
        expect(pg.get_by_test_id("org-decisions")).to_contain_text("Todavía no hay decisiones")
        pg.get_by_test_id("pause-offer").click()
        expect(pg.get_by_role("dialog")).to_contain_text("Ningún plazo se amplía")
        pg.get_by_test_id("confirm-action").click()
        # R1: el aviso dice lo que falta (la categoría), no la longitud de la nota; el foco va al campo.
        expect(pg.get_by_role("dialog").get_by_role("alert").last).to_have_text("Elige un motivo.")
        assert pg.evaluate("document.activeElement?.dataset?.testid") == "org-reason-code", pg.evaluate("document.activeElement?.outerHTML")
        assert pg.get_by_test_id("org-reason-code").get_attribute("aria-describedby"), "el campo está ligado a su error"
        assert not posts(be, "/pause"), "sin motivo no se envía"
        shot(pg, "i01_pausa_sin_motivo")
        pg.get_by_test_id("org-reason-code").select_option("PAUSA_TEMPORAL")
        pg.get_by_test_id("org-reason-note").fill("La familia pidió esperar unos días.")
        shot(pg, "i02_pausa_motivo")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_test_id("offer-status")).to_have_text("En pausa")
        assert posts(be, "/pause")[-1]["body"] == {"reasonCode": "PAUSA_TEMPORAL", "reasonNote": "La familia pidió esperar unos días."}, posts(be, "/pause")
        expect(pg.get_by_test_id("org-decision").first).to_contain_text("Pausaste la oferta")
        expect(pg.get_by_test_id("org-decision").first).to_contain_text("Pausa temporal de la organización — La familia pidió esperar unos días.")
        expect(pg.get_by_test_id("pause-offer")).to_have_count(0)
        shot(pg, "i03_pausada_historial")
        assert len(be.notified) == 2 and len(set(be.notified)) == 2, be.notified  # SUBMITTED + ACCEPTED, una vez cada una
        ctx.close(); assert not errs, errs
        return ["motivo obligatorio (no envía)", "POST /pause {reasonCode, reasonNote}", "estado En pausa", "historial con categoría y nota", "aviso una vez por solicitud"]

    def f2(b):
        """D4: con selecciones pendientes se explica y el servidor lo impide; se muestra su mensaje."""
        ctx, pg, be, errs = open_org(b, f"{OFF}/{O1}", viewport=MOBILE)
        expect(pg.get_by_test_id("pause-blocked")).to_be_visible()
        pg.get_by_test_id("pause-offer").click()
        pg.get_by_test_id("org-reason-code").select_option("REVISION_INTERNA")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_role("dialog")).to_contain_text("seleccionadas esperando")
        expect(pg.get_by_test_id("offer-status")).to_have_text("Publicada")
        shot(pg, "i04_pausa_con_selecciones")
        ctx.close(); assert not errs, errs
        return ["aviso previo de selecciones pendientes", "409 NETWORK_OFFER_HAS_SELECTIONS mostrado", "sigue Publicada"]

    def f3(b):
        """Reanudar la pausa propia: confirmación sin ampliar plazos, Publicada, historial RESUME."""
        ctx, pg, be, errs = open_org(b, f"{OFF}/{O13}", viewport=MOBILE)
        expect(pg.get_by_test_id("org-decision")).to_have_count(1)
        pg.get_by_role("button", name=re.compile("Reanudar")).first.click()
        expect(pg.get_by_role("dialog")).to_contain_text("Ningún plazo se amplía")
        shot(pg, "i05_reanudar_confirmar")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_test_id("offer-status")).to_have_text("Publicada")
        expect(pg.get_by_test_id("org-decision").first).to_contain_text("Reanudaste la oferta")
        assert posts(be, "/resume")[-1]["body"] in (None, {}), posts(be, "/resume")
        shot(pg, "i06_reanudada")
        ctx.close(); assert not errs, errs
        return ["confirmación de reanudar", "Publicada", "historial RESUME"]

    def f4(b):
        """Reanudar con el umbral de reportes alcanzado: queda retenida por ETNARA (no se publica) y se dice."""
        ctx, pg, be, errs = open_org(b, f"{OFF}/{O13}", {"reportsReached": True}, viewport=MOBILE)
        pg.get_by_role("button", name=re.compile("Reanudar")).first.click()
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_text("No se publicó: alcanzó el umbral de reportes")).to_be_visible()
        expect(pg.get_by_test_id("offer-status")).to_have_text("En pausa")
        expect(pg.get_by_test_id("org-decision").first).to_contain_text("quedó retenida por reportes")
        expect(pg.get_by_role("button", name=re.compile("Reanudar"))).to_have_count(0)
        shot(pg, "i07_reanudar_reportes")
        ctx.close(); assert not errs, errs
        return ["toast informativo", "sigue En pausa (REPORTS)", "sin botón reanudar: la decide ETNARA"]

    def f5(b):
        """Reanudar por encima del límite de ofertas activas: mensaje del servidor, sigue en pausa."""
        ctx, pg, be, errs = open_org(b, f"{OFF}/{O13}", {"atLimit": True}, viewport=MOBILE)
        pg.get_by_role("button", name=re.compile("Reanudar")).first.click()
        pg.get_by_test_id("confirm-action").click()
        # R1: el mensaje real del servidor (NETWORK_OFFER_LIMIT) en el aviso del diálogo, no el texto de confirmación.
        expect(pg.get_by_role("dialog").get_by_role("alert").last).to_have_text("Llegaste al máximo de ofertas activas. Cierra alguna para publicar o reanudar otra.")
        shot(pg, "i08_reanudar_limite")
        ctx.close(); assert not errs, errs
        return ["409 NETWORK_OFFER_LIMIT con su mensaje propio en el aviso"]

    def f6(b):
        """Liberar una aceptada: motivo y confirmación; plaza libre; sin contacto ni credenciales; contratada intacta."""
        ctx, pg, be, errs = open_org(b, f"{OFF}/{O12}/solicitudes/{A15}", viewport=MOBILE)
        pg.get_by_test_id("release").click()
        expect(pg.get_by_role("dialog")).to_contain_text("solo la categoría del motivo")
        pg.get_by_test_id("org-reason-code").select_option("OTRO_ORG")
        pg.get_by_test_id("confirm-action").click()
        assert not posts(be, "/release"), "«Otro» sin nota no se envía"
        shot(pg, "i09_liberar_otro_sin_nota")
        pg.get_by_test_id("org-reason-code").select_option("TURNO_CUBIERTO")
        pg.get_by_test_id("org-reason-note").fill("Lo cubrió Zuleika del personal propio")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_role("dialog").get_by_role("alert").last).to_contain_text("«Zuleika» parece un nombre propio")
        shot(pg, "i10b_liberar_nombre")
        pg.get_by_test_id("org-reason-note").fill(NOTE_PRIVATE)
        shot(pg, "i10_liberar_confirmar")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_text("la plaza quedó libre")).to_be_visible()
        assert posts(be, "/release")[-1]["body"] == {"reasonCode": "TURNO_CUBIERTO", "reasonNote": NOTE_PRIVATE, "confirm": True}, posts(be, "/release")[-1]
        pg.wait_for_timeout(300)
        assert pg.evaluate("document.activeElement?.dataset?.testid") == "org-application-status-focus", pg.evaluate("document.activeElement?.outerHTML?.slice(0, 120)")
        expect(pg.get_by_test_id("release")).to_have_count(0)
        shot(pg, "i11_liberada")
        other = [a for a in be.apps[O12] if a["id"] != A15]
        assert [a["status"] for a in other] == ["SUBMITTED", "HIRED"], other
        pg.goto(BASE + f"{OFF}/{O12}/solicitudes/{A16}"); pg.wait_for_load_state("networkidle")
        expect(pg.get_by_test_id("release")).to_have_count(0)
        pg.goto(BASE + f"{OFF}/{O12}"); pg.wait_for_load_state("networkidle")
        expect(pg.get_by_test_id("org-decision").first).to_contain_text("Liberaste una solicitud aceptada")
        ctx.close(); assert not errs, errs
        return ["«Otro» exige nota", "nombre propio en la nota: mensaje con la palabra (422 real)", "POST /release exacto con confirm:true", "foco al estado nuevo", "botón desaparece", "otras solicitudes sin cambios", "contratada sin botón liberar", "historial RELEASE"]

    def f7(b):
        """D3: liberar una aceptada en una oferta en pausa voluntaria."""
        ctx, pg, be, errs = open_org(b, f"{OFF}/{O13}/solicitudes/{A17}", viewport=MOBILE)
        pg.get_by_test_id("release").click()
        pg.get_by_test_id("org-reason-code").select_option("SERVICIO_CAMBIO")
        pg.get_by_test_id("confirm-action").click()
        expect(pg.get_by_text("la plaza quedó libre")).to_be_visible()
        ctx.close(); assert not errs, errs
        return ["liberar con la oferta en pausa"]

    def f8(b):
        """Compatibilidad: backend sin 215 → sin pausa, sin liberar, sin historial y sin llamadas a rutas nuevas."""
        ctx, pg, be, errs = open_org(b, f"{OFF}/{O12}", {"legacy": True}, viewport=MOBILE)
        expect(pg.get_by_test_id("offer-status")).to_have_text("Publicada")
        expect(pg.get_by_test_id("pause-offer")).to_have_count(0)
        expect(pg.get_by_test_id("org-decisions")).to_have_count(0)
        pg.goto(BASE + f"{OFF}/{O12}/solicitudes/{A15}"); pg.wait_for_load_state("networkidle")
        expect(pg.get_by_test_id("release")).to_have_count(0)
        assert not [r for r in be.log if r["path"].endswith(("/pause", "/release", "/decisions"))], be.log
        shot(pg, "i12_sin_215")
        ctx.close(); assert not errs, errs
        return ["sin capacidades no aparece nada nuevo", "ninguna petición a rutas de 215"]

    def f9(b):
        """Cuidadora: solo la categoría (nunca la nota), etiqueta propia y avisos con texto propio."""
        ctx, pg, seen, errs = open_cg(b, "/profesional/ofertas/solicitudes")
        card = pg.get_by_test_id("release-notice")
        expect(card).to_contain_text("Motivo: La organización cubrió el turno de otra forma")
        expect(card).to_contain_text("tus documentos siguen en tu Wallet")
        assert NOTE_PRIVATE not in pg.content()
        expect(pg.get_by_text("Liberada por la organización").first).to_be_visible()
        shot(pg, "i13_cuidadora_liberada")
        pg.get_by_role("button", name=re.compile("otificaci", re.I)).first.click(); pg.wait_for_timeout(800)
        body = pg.inner_text("body")
        assert "Notificación" not in body.replace("Notificaciones", ""), "los avisos nuevos tienen texto propio"
        shot(pg, "i14_cuidadora_avisos")
        ctx.close(); assert not errs, errs
        return ["categoría visible", "nota interna ausente del DOM", "etiqueta «Liberada por la organización»", "avisos con texto propio"]

    def f10(b):
        """Central: fuente «Decisiones de organizaciones» solo con orgDecisions; filtro y títulos (la retención de una pausa voluntaria la cubre la prueba unitaria)."""
        ctx, pg, be, errs = open_central(b, "/platform/network/auditoria", {"n5c": True})
        opts = pg.get_by_test_id("audit-source").locator("option").all_inner_texts()
        assert "Decisiones de organizaciones" in opts, opts
        pg.get_by_test_id("audit-source").select_option("ORGANIZATION"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(400)
        items = pg.get_by_test_id("audit-item")
        expect(items).to_have_count(3)
        expect(pg.get_by_text("La organización reanudó la oferta → quedó retenida por reportes")).to_be_visible()
        expect(items.first).to_contain_text("La organización liberó una solicitud aceptada")
        expect(items.first).to_contain_text("La organización cubrió el turno de otra forma")
        req = [r for r in be.log if r["path"] == "/platform/network/audit"]
        assert req, be.log
        shot(pg, "i15_central_auditoria_org")
        ctx.close()
        ctx, pg, be, errs2 = open_central(b, "/platform/network/auditoria?fuente=ORGANIZATION", {})
        opts = pg.get_by_test_id("audit-source").locator("option").all_inner_texts()
        assert "Decisiones de organizaciones" not in opts, opts
        ctx.close(); assert not errs and not errs2, errs + errs2
        return ["opción de fuente con orgDecisions", "filtro ORGANIZATION y título propio", "sin 215: opción ausente y ?fuente ignorado"]

    for i, f in enumerate((f1, f2, f3, f4, f5, f6, f7, f8, f9, f10), 1):
        flow(f"F{i:02d} {f.__doc__.strip().splitlines()[0]}", f)
    (OUT / "interaccion.json").write_text(json.dumps(results, ensure_ascii=False, indent=1))
    for r in results:
        print(r["resultado"], r["flujo"], r.get("error", ""))
    print(f"{sum(r['resultado'] == 'OK' for r in results)}/{len(results)}")
    return all(r["resultado"] == "OK" for r in results)


# ================================================================================================== pantallas
def dlg(testid, code=None):
    def before(pg):
        pg.get_by_test_id(testid).click()
        if code:
            pg.get_by_test_id("org-reason-code").select_option(code)
        pg.wait_for_timeout(300)
    return before


SCREENS = [
    ("C01_oferta_publicada_historial", "org", f"{OFF}/{O12}", None, None),
    ("C02_pausar_dialogo", "org", f"{OFF}/{O12}", None, dlg("pause-offer", "OTRO_ORG")),
    ("C03_oferta_con_selecciones", "org", f"{OFF}/{O1}", None, None),
    ("C04_pausa_voluntaria", "org", f"{OFF}/{O13}", None, None),
    ("C05_solicitud_aceptada", "org", f"{OFF}/{O12}/solicitudes/{A15}", None, None),
    ("C06_liberar_dialogo", "org", f"{OFF}/{O12}/solicitudes/{A15}", None, dlg("release", "TURNO_CUBIERTO")),
    ("C07_cuidadora_solicitudes", "cg", "/profesional/ofertas/solicitudes", None, None),
    ("C08_central_auditoria", "central", "/platform/network/auditoria?fuente=ORGANIZATION", {"n5c": True}, None),
]


def open_any(b, kind, url, scen, viewport):
    if kind == "org":
        return open_org(b, url, scen, viewport)
    if kind == "central":
        return open_central(b, url, scen, viewport)
    return open_cg(b, url, scen, viewport)


def capturas():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        for name, kind, url, scen, before in SCREENS:
            for vp_name, vp in (("movil", MOBILE), ("tablet", TABLET), ("escritorio", DESKTOP)):
                ctx, pg, _, errs = open_any(b, kind, url, scen, vp)
                if before:
                    before(pg)
                shot(pg, f"{name}_{vp_name}")
                ctx.close()
                assert not errs, (name, vp_name, errs)
        b.close()
    return True


CHECK_JS = (HERE.parent / "n2-capturas" / "accesibilidad.py").read_text().split('CHECK_JS = r"""')[1].split('"""')[0]
CHECK_JS = CHECK_JS.replace("""document.querySelectorAll('dialog[open], [role="dialog"]')""", """document.querySelectorAll('dialog[open], [role="dialog"], [role="menu"]')""")
CHECK_JS = CHECK_JS.replace("""const nav = [...document.querySelectorAll("nav")].find((n) =>""", """const nav = [...document.querySelectorAll("nav")].filter((n) => n.getBoundingClientRect().height > 0).find((n) =>""")


def accesibilidad(axe_path):
    sizes = [(320, 568), (375, 667), (390, 844), (768, 1024), (1280, 800)]
    report, problems, agg = {"pantallas": {}, "axe_390": {}}, [], {}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        for name, kind, url, scen, before in SCREENS:
            for w, h in sizes:
                ctx, pg, _, errs = open_any(b, kind, url, scen, (w, h))
                if before:
                    before(pg); pg.wait_for_timeout(300)
                r = pg.evaluate(CHECK_JS); r["consola"] = errs
                report["pantallas"].setdefault(name, {})[f"{w}x{h}"] = r
                if r["overflowX"] or r["covered"] or r["small"] or errs or (r["lastBelowNav"] is not None and r["lastBelowNav"] > 0):
                    problems.append((name, f"{w}x{h}", r["overflowX"], r["covered"], r["small"], r["lastBelowNav"], errs))
                if (w, h) == (390, 844):
                    pg.add_script_tag(path=axe_path)
                    vs = pg.evaluate("""async () => { const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa'] } });
                      return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(' ')) })); }""")
                    report["axe_390"][name] = vs
                    for v in vs:
                        for node in v["nodes"]:
                            agg.setdefault(f"{v['id']} ({v['impact']})", set()).add(f"{name}: {node[-90:]}")
                ctx.close()
        b.close()
    (OUT / "accesibilidad.json").write_text(json.dumps(report, ensure_ascii=False, indent=1))
    print("pantallas x tamaños con algún problema:", len(problems))
    for pr in problems:
        print(" ", pr)
    print("axe:", json.dumps({k: sorted(v) for k, v in agg.items()}, ensure_ascii=False, indent=1) if agg else "sin infracciones")
    return not problems and not agg


if MODE == "accesibilidad":
    sys.exit(0 if accesibilidad(AXE) else 1)
sys.exit(0 if {"interaccion": interaccion, "capturas": capturas}[MODE]() else 1)
