import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// N5D · accesibilidad y usabilidad (WCAG 2.2 AA). Componentes compartidos de los cuatro portales y Central móvil.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const token = (css, name) => css.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`))[1];

test("#347-2 · texto atenuado ≥ 4.5:1 sobre los fondos principales (base, Familia y Administración); el 400 queda para decoración", () => {
  const base = read("src/styles/tokens.css"), admin = read("src/styles/admin-theme.css");
  assert.match(base, /--color-text-muted: var\(--color-slate-500\);/);
  assert.match(admin, /--color-text-muted: var\(--color-slate-500\);/);
  const b = token(base, "color-slate-500"), a = token(admin, "color-slate-500");
  // Revisión independiente de N5D: también sobre marfil 100/200 y los fondos de color 100 (éxito, aviso, peligro, acento).
  const baseBgs = ["#FFFFFF", "#FBF8F2", "#f8f5ee", ...["ivory-100", "ivory-200", "success-100", "warning-100", "danger-100", "accent-100"].map((n) => token(base, `color-${n}`))];
  const adminBgs = ["#FFFFFF", ...["ivory-50", "ivory-100", "ivory-200", "success-100", "warning-100", "danger-100", "accent-100"].map((n) => token(admin, `color-${n}`))];
  for (const bg of baseBgs) for (const n of ["color-slate-500", "color-slate-600"]) assert.ok(ratio(token(base, n), bg) >= 4.5, `${n} ${token(base, n)} sobre ${bg}: ${ratio(token(base, n), bg).toFixed(2)}`);
  for (const bg of adminBgs) for (const n of ["color-slate-500", "color-slate-600"]) assert.ok(ratio(token(admin, n), bg) >= 4.5, `admin ${n} sobre ${bg}: ${ratio(token(admin, n), bg).toFixed(2)}`);
  for (const [css, bgs] of [[base, baseBgs], [admin, adminBgs]]) for (const n of ["warning-700", "success-700", "danger-700", "accent-700"])
    assert.ok(ratio(token(css, `color-${n}`), token(css, `color-${n.replace("700", "100")}`)) >= 4.5, `${n} sobre su fondo 100`);
  assert.ok(ratio(b, "#FFFFFF") < ratio(token(base, "color-slate-600"), "#FFFFFF"), "sigue más claro que el secundario (jerarquía)");
  assert.ok(ratio(a, "#FFFFFF") < ratio(token(admin, "color-slate-600"), "#FFFFFF"), "también en Administración");
});

test("#347-1, 3 · todo lo táctil del encabezado mide 44 px: «Marcar todas», idioma, menú de la cuenta y sus opciones", () => {
  assert.match(read("src/features/notifications/NotificationBell.tsx"), /className="min-h-11 rounded-md px-2 text-\[var\(--text-caption\)\]/);
  assert.match(read("src/features/i18n/LanguageSwitcher.tsx"), /min-h-11 min-w-11 rounded-full/);
  const menu = read("src/layouts/AccountMenu.tsx");
  assert.match(menu, /const item = "flex min-h-11 w-full/);
  assert.match(menu, /min-h-11 min-w-11 items-center justify-center gap-2\.5 rounded-\[10px\] p-\[5px\]/);
  assert.doesNotMatch(read("src/layouts/PlatformLayout.tsx"), /scale-90/, "el idioma de Central ya no se encoge en el teléfono");
});

test("#347-3 · el menú de la cuenta es un panel desplegable (sin role=menu), con aria-controls y Esc que devuelve el foco", () => {
  const menu = read("src/layouts/AccountMenu.tsx");
  const code = menu.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(code, /role="menu"|role="menuitem"|aria-haspopup/);
  assert.match(menu, /aria-expanded=\{open\} aria-controls=\{panelId\}/);
  assert.match(menu, /if \(e\.key === "Escape"\) \{ close\(\); trigger\.current\?\.focus\(\{ preventScroll: true \}\); \}/);
});

test("#347-4, 5 · logotipo «ETNARA Care» como imagen con nombre (exento de contraste, WCAG 1.4.3); rótulos de grupo legibles", () => {
  for (const f of ["src/components/admin/AdminUI.tsx", "src/layouts/FamilyLayout.tsx"]) assert.match(read(f), /role="img" aria-label="ETNARA Care"/);
  assert.match(read("src/components/admin/AdminUI.tsx"), /"text-\[#567A60\]"\}`\}>Care<\/span>/, "el logotipo conserva el verde de la marca");
  assert.match(read("src/layouts/admin/AdminSidebar.tsx"), /text-xs text-white\/70">\{g\.label\}/);
  assert.ok(ratio("#B3B9C3", "#0C1C36") >= 4.5, "blanco al 70 % sobre el azul de la barra (≈ #B3B9C3)");
});

test("WCAG 2.4.11 · el foco no queda bajo el encabezado ni la barra inferior (márgenes de desplazamiento)", () => {
  const css = read("src/styles/tokens.css");
  assert.match(css, /scroll-padding-top: calc\(var\(--demo-banner-offset, 0px\) \+ 5\.5rem\);/);
  assert.match(css, /scroll-padding-bottom: calc\(env\(safe-area-inset-bottom, 0px\) \+ 6\.5rem\);/);
});

test("WCAG 2.4.3 / 2.1.2 · hojas «Más»: foco dentro, Esc, el tabulador no sale y el foco vuelve a la pestaña", () => {
  const hook = read("src/layouts/useSheetFocus.ts");
  assert.match(hook, /querySelector<HTMLElement>\("\[data-sheet-close\]"\)\?\.focus\(\{ preventScroll: true \}\)/);
  assert.match(hook, /if \(e\.key === "Escape"\) \{ e\.preventDefault\(\); close\(\); return; \}/);
  assert.match(hook, /if \(restore\.current && back\) requestAnimationFrame/);
  for (const f of ["src/layouts/PortalBottomNav.tsx", "src/layouts/admin/AdminMobileNav.tsx"]) {
    const s = read(f);
    assert.match(s, /useSheetFocus\(sheet, closeSheet\)/, f);
    assert.match(s, /data-sheet-close/, f);
    assert.match(s, /tabIndex=\{-1\} aria-hidden className="absolute inset-0/, `${f}: el fondo ya no es un segundo «Cerrar» para el lector`);
  }
  assert.match(read("src/layouts/admin/AdminMobileNav.tsx"), /grid h-11 w-11 place-items-center rounded-full/);
});

test("Campana: foco al panel, Esc, aria-expanded y «Sin leer» para el lector de pantalla (no solo el punto de color)", () => {
  const bell = read("src/features/notifications/NotificationBell.tsx");
  assert.match(bell, /aria-expanded=\{open\}/);
  assert.match(bell, /panelRef\.current\?\.focus\(\{ preventScroll: true \}\)/);
  assert.match(bell, /\{!n\.readAt && <span className="sr-only">\{t\("notifications\.unreadPrefix"\)\}<\/span>\}/);
  assert.equal(JSON.parse(read("src/i18n/locales/es/common.json")).notifications.unreadPrefix, "Sin leer: ");
  assert.equal(JSON.parse(read("src/i18n/locales/en/common.json")).notifications.unreadPrefix, "Unread: ");
});

test("Observaciones móviles de Central 1–7", () => {
  const c = read("src/pages/platform/network/NetworkCentralPages.tsx");
  assert.match(c, /<SectionTabs tabs=/, "1: pestañas con indicador de más contenido");
  assert.match(c, /data-testid="tabs-more-right"/);
  assert.match(c, /scrollIntoView\(\{ block: "nearest", inline: "center" \}\)/);
  assert.match(c, /if \(onSummary\) return <Notice testId="switch-notice">\{SWITCH_NOTICE\}<\/Notice>;/, "2: completo en el Resumen");
  assert.match(c, /<details data-testid="switch-notice"/, "2: una línea desplegable en las demás");
  assert.ok(c.indexOf('data-testid="identity-list"') < c.indexOf('testId="identity-alerts-notice"'), "3: el aviso va debajo de la lista");
  assert.match(c, /to=\{`\/platform\/organizations\?organizacion=\$\{encodeURIComponent\(i\.organizationId\)\}`\}/, "4: abre la ficha");
  // WCAG 2.5.3: el nombre accesible empieza con el texto visible.
  assert.match(c, /aria-label=\{`Renovar en Organizaciones: \$\{i\.organizationName\}`\}/);
  assert.match(c, /aria-label=\{`Ver sus ofertas: \$\{i\.organizationName\}`\}/);
  const orgs = read("src/pages/platform/PlatformOrganizationsPage.tsx");
  assert.match(orgs, /next\.delete\("organizacion"\); setParams\(next, \{ replace: true \}\);/, "4: al cerrar se quita el parámetro");
  assert.match(orgs, /\[data-org-overview="\$\{id\}"\]/, "4: y el foco vuelve a su «Ver resumen»");
  assert.match(read("src/pages/platform/PlatformOrganizationsPage.tsx"), /const id = params\.get\("organizacion"\);/);
  assert.match(c, /\[&>\*:last-child:nth-child\(odd\)\]:col-span-2/, "5: casilla impar a lo ancho");
  assert.match(c, /function GroupReports</, "6: grupos plegables");
  assert.match(c, /setExpandAll\(true\); void paged\.loadMore\(\)/);
  assert.match(read("src/layouts/PlatformLayout.tsx"), /<Link to="\/agency" aria-label=\{t\("platform\.organization"\)\}/, "7: enlace con nombre");
});

test("Sin anchos con nombre del tema (colisión conocida: max-w-xs = 12 px)", () => {
  assert.doesNotMatch(read("src/pages/platform/network/NetworkCentralPages.tsx"), /max-w-xs\b/);
});

test("Revisión independiente: sin saltos de la página al enfocar el encabezado o las barras, pestañas sin recortar, gris de Familia", () => {
  const css = read("src/styles/tokens.css");
  assert.match(css, /header\.sticky \*, \[data-portal-nav\] \*, \[data-ui="platform-bottom-nav"\] \* \{/);
  for (const [f, re] of [["src/features/notifications/NotificationBell.tsx", /panelRef\.current\?\.focus\(\{ preventScroll: true \}\)/],
                         ["src/layouts/AccountMenu.tsx", /trigger\.current\?\.focus\(\{ preventScroll: true \}\)/],
                         ["src/layouts/useSheetFocus.ts", /back\.focus\(\{ preventScroll: true \}\)/]]) assert.match(read(f), re, f);
  assert.match(read("src/features/notifications/NotificationBell.tsx"), /void markAllRead\(\); panelRef\.current\?\.focus/, "«Marcar todas» no deja el foco en el documento");
  assert.match(read("src/layouts/PortalBottomNav.tsx"), /repeat\(\$\{count\}, minmax\(2\.75rem, auto\)\)/);
  for (const f of ["FamilyTodayPage", "FamilyHistoryPage", "FamilySupportPages"]) assert.doesNotMatch(read(`src/pages/family/${f}.tsx`), /text-\[#98a2b3\]/);
});

test("revisión N5D · la lista de avisos se desplaza sola al tabular (el margen del encabezado fijo no la deja tapada)", () => {
  const bell = read("src/features/notifications/NotificationBell.tsx");
  assert.match(bell, /data-ui="notification-list"[\s\S]{0,200}onFocus=\{\(e\) => \{/);
  assert.match(bell, /list\.scrollTop -= c\.top - r\.top/);
  assert.match(bell, /list\.scrollTop \+= r\.bottom - c\.bottom/);
});
