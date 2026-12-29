"""
N2 · desplazamiento completo y accesibilidad de las pantallas de la cuidadora en varios tamaños (datos ficticios N2_FICTICIO,
los mismos de capturas.py; nada de esto entra en la app).

Para cada pantalla y tamaño comprueba:
  1. Sin desplazamiento horizontal.
  2. Al final del desplazamiento, el último contenido queda por encima de la barra inferior.
  3. Cada control (botón, enlace, casilla con su etiqueta, selector, campo) se puede llevar a la vista y en su centro está
     el propio control: ni la barra inferior ni la cabecera lo tapan.
  4. Objetivos táctiles de 44 × 44 px o más (los enlaces dentro de un párrafo quedan exentos, WCAG 2.5.8).
  5. axe-core 4.10.3 (WCAG 2 A/AA, 2.1 AA) a 390 px.

Uso: python3 scripts/n2-capturas/accesibilidad.py <salida> <url-base> <ruta-axe.min.js>
"""
import json
import sys
from pathlib import Path

OUT_DIR, BASE_URL, AXE = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
sys.argv = [sys.argv[0], str(OUT_DIR / "_capturas_no_usadas"), BASE_URL]
sys.path.insert(0, str(Path(__file__).parent))
import capturas as C  # noqa: E402

OUT_DIR.mkdir(parents=True, exist_ok=True)
SIZES = [(320, 568), (375, 667), (390, 844), (430, 932), (667, 375)]

CHECK_JS = r"""
async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const dialog = [...document.querySelectorAll('dialog[open], [role="dialog"]')].filter((d) => d.getBoundingClientRect().height > 0).pop();
  const root = dialog ?? document.querySelector("main");
  const nav = [...document.querySelectorAll("nav")].find((n) => getComputedStyle(n).position === "fixed" || getComputedStyle(n.parentElement).position === "fixed");
  const out = { overflowX: document.documentElement.scrollWidth > innerWidth + 1, covered: [], small: [], lastBelowNav: null, controls: 0 };
  const name = (el) => (el.getAttribute("data-testid") || el.getAttribute("aria-label") || el.textContent || el.tagName).trim().replace(/\s+/g, " ").slice(0, 60);
  const sel = 'a[href], button, select, textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]), label:has(input[type="checkbox"]), label:has(input[type="radio"])';
  const els = [...root.querySelectorAll(sel)].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; });
  out.controls = els.length;
  for (const el of els) {
    const inText = el.tagName === "A" && getComputedStyle(el).display === "inline" && el.closest("p, span, li") && el.closest("p, span, li") !== el;
    const r0 = el.getBoundingClientRect();
    if (!inText && (r0.height < 43.5 || r0.width < 43.5)) out.small.push(`${name(el)} (${Math.round(r0.width)}×${Math.round(r0.height)})`);
    el.scrollIntoView({ block: "center", inline: "nearest" });
    await sleep(30);
    const r = el.getBoundingClientRect();
    const pts = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + Math.min(12, r.width / 2), r.top + Math.min(12, r.height / 2)]];
    for (const [x, y] of pts) {
      const hit = document.elementFromPoint(x, y);
      // Un botón desactivado no recibe el puntero: basta con que el punto caiga en su contenedor inmediato.
      const disabledOk = el.disabled && hit && hit.contains(el) && hit === el.parentElement;
      if (!hit || !(el === hit || el.contains(hit) || disabledOk || (inText && hit.closest("p, span, li")?.contains(el)))) {
        out.covered.push(`${name(el)} ← ${hit ? (hit.closest("nav, header") ? hit.closest("nav, header").tagName.toLowerCase() : hit.tagName.toLowerCase()) : "nada"}`);
        break;
      }
    }
  }
  if (!dialog && nav) {
    window.scrollTo(0, document.documentElement.scrollHeight);
    await sleep(80);
    const last = [...document.querySelectorAll("main > *")].filter((e) => e.getBoundingClientRect().height > 0).pop();
    if (last) out.lastBelowNav = Math.round(last.getBoundingClientRect().bottom - nav.getBoundingClientRect().top);
  }
  return out;
}
"""

report = {"tamaños": [f"{w}x{h}" for w, h in SIZES], "pantallas": {}, "axe_390": {}}
problems = 0
with C.sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for name, url, scenario, wait, before, _ in C.SCENES:
        if name == "06_cargando":
            continue
        for w, h in SIZES:
            ctx, page, errors = C.open_page(b, url, scenario, wait, before, viewport=(w, h), scale=1)
            r = page.evaluate(CHECK_JS)
            r["consola"] = errors
            bad = r["overflowX"] or r["covered"] or r["small"] or errors or (r["lastBelowNav"] is not None and r["lastBelowNav"] > 0)
            problems += bool(bad)
            report["pantallas"].setdefault(name, {})[f"{w}x{h}"] = r
            if (w, h) == (390, 844):
                page.add_script_tag(path=AXE)
                axe = page.evaluate("""async () => { const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa'] } });
                  return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(' ')) })); }""")
                report["axe_390"][name] = axe
            ctx.close()
    b.close()

(OUT_DIR / "accesibilidad.json").write_text(json.dumps(report, ensure_ascii=False, indent=1))
print("pantallas x tamaños con algún problema:", problems)
for name, sizes in report["pantallas"].items():
    for size, r in sizes.items():
        issues = [k for k in ("overflowX",) if r[k]] + ([f"tapados: {r['covered']}"] if r["covered"] else []) + ([f"pequeños: {r['small']}"] if r["small"] else []) \
            + ([f"último contenido bajo la barra: {r['lastBelowNav']} px"] if r["lastBelowNav"] is not None and r["lastBelowNav"] > 0 else []) + ([f"consola: {r['consola']}"] if r["consola"] else [])
        if issues:
            print(name, size, "; ".join(issues))
axe_ids = {}
for name, vs in report["axe_390"].items():
    for v in vs:
        axe_ids.setdefault((v["id"], v["impact"]), set()).update(v["nodes"])
print("axe:", {f"{k[0]} ({k[1]})": sorted(v)[:6] for k, v in axe_ids.items()} or "sin infracciones")
