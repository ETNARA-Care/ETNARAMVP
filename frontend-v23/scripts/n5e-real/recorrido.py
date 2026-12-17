"""N5E · L3 — Recorrido de todos los portales contra el BACKEND REAL local (datos ficticios).

Por cada cuenta del escenario (scripts/n5e/servidorE2E.ts del backend): inicia sesión por la pantalla real, abre cada
enlace interno de su navegación (barra lateral, barra inferior y hoja «Más») y registra errores de consola, errores de
página y respuestas del backend >= 400. Escribe /tmp/n5e-real/recorrido.json y una captura por pantalla.

  python3 scripts/n5e-real/recorrido.py http://127.0.0.1:4183 /tmp/n5e-escenario.json
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright

URL, ESC = sys.argv[1], json.load(open(sys.argv[2]))
OUT = os.environ.get("N5E_OUT_DIR", "/tmp/n5e-real")
os.makedirs(OUT, exist_ok=True)
CHROME = "/usr/bin/google-chrome"
API = ESC["base"]
CUENTAS = [  # (clave, cuenta, organización a elegir si pide)
    ("org_brisa", "adminA", "Agencia Ficticia Brisa"), ("org_red", "adminN", None), ("central", "central", None),
    ("cuidadora_ana", "ana", None), ("demo_admin", "demoAdmin", None), ("demo_supervisor", "supervisor", None),
    ("demo_maria", "maria", None), ("demo_carlos", "carlos", None), ("demo_familia", "familia", None),
    ("hogar_admin", "adminH", None), ("hogar_familia", "famH", None), ("hogar_cuidadora", "cgH", None),
]


def entrar(pg, cuenta, orgname):
    pg.goto(URL + "/login")
    pg.get_by_label("Correo electrónico o teléfono").fill(ESC["accounts"][cuenta])
    pg.get_by_label("Contraseña").fill(ESC["password"])
    pg.get_by_role("button", name="Iniciar sesión").click()
    pg.wait_for_load_state("networkidle")
    pg.wait_for_timeout(800)
    if "/select-organization" in pg.url:
        btn = pg.get_by_role("button", name=re.compile(re.escape(orgname or ""), re.I)).first if orgname else pg.get_by_role("button").first
        btn.click(); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(800)


def enlaces(pg):
    hrefs = pg.evaluate("""() => [...document.querySelectorAll('nav a[href], aside a[href], header a[href], [data-portal-nav] a[href]')]
        .map(a => a.getAttribute('href')).filter(h => h && h.startsWith('/') && !h.startsWith('//'))""")
    mas = pg.get_by_role("button", name=re.compile(r"^Más$")).first
    if mas.count():
        try:
            mas.click(); pg.wait_for_timeout(300)
            hrefs += pg.evaluate("() => [...document.querySelectorAll('[role=dialog] a[href]')].map(a => a.getAttribute('href')).filter(h => h && h.startsWith('/'))")
            pg.keyboard.press("Escape")
        except Exception:
            pass
    seen, out = set(), []
    for h in hrefs:
        h = h.split("#")[0]
        if h not in seen and not re.search(r"/(login|logout|salir)", h):
            seen.add(h); out.append(h)
    return out


res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    for clave, cuenta, orgname in CUENTAS:
        ctx = b.new_context(viewport={"width": 390, "height": 844}, locale="es-PR")
        pg = ctx.new_page()
        consola, http = [], []
        pg.on("console", lambda m, c=consola: c.append(m.text[:200]) if m.type == "error" else None)
        pg.on("pageerror", lambda e, c=consola: c.append("PAGEERROR " + str(e)[:200]))
        pg.on("response", lambda r, h=http: h.append(f"{r.status} {r.request.method} {re.sub(r'[0-9a-f-]{36}', ':id', r.url.replace(API, ''))}") if r.url.startswith(API) and r.status >= 400 else None)
        r = {"inicio": None, "pantallas": []}
        try:
            entrar(pg, cuenta, orgname)
            r["inicio"] = pg.url.replace(URL, "")
            for h in enlaces(pg)[:30]:
                c0, h0 = len(consola), len(http)
                pg.goto(URL + h); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(500)
                nombre = re.sub(r"[^a-z0-9]+", "_", h.lower()).strip("_") or "inicio"
                pg.screenshot(path=f"{OUT}/{clave}__{nombre}.png")
                r["pantallas"].append({"ruta": h, "final": pg.url.replace(URL, ""), "consola": consola[c0:], "http": http[h0:],
                                       "vacia": pg.evaluate("() => (document.querySelector('main')?.innerText || document.body.innerText).trim().length < 20")})
        except Exception as e:  # se registra y se sigue con la siguiente cuenta
            r["error"] = str(e)[:300]
        r["consola_total"], r["http_total"] = consola, http
        res[clave] = r
        print(clave, r["inicio"], len(r["pantallas"]), "pantallas;", len(consola), "errores de consola;", len(http), "respuestas >=400", r.get("error", ""), flush=True)
        ctx.close()
    b.close()
json.dump(res, open(f"{OUT}/recorrido.json", "w"), ensure_ascii=False, indent=1)
