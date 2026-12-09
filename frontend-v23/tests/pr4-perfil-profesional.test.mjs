import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// PR 4 · Registro y Perfil Profesional (backend 190 + 194). Pruebas estáticas de fuente.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const app = read("src/App.tsx");
const api = read("src/api/professionalProfile.ts");
const ui = read("src/features/professional/ProfessionalUi.tsx");
const pages = read("src/pages/professional/ProfessionalPages.tsx");
const signup = read("src/pages/caregivers/CaregiverSignupPages.tsx");
const entry = read("src/features/professional/ProfessionalEntryCard.tsx");
const root = read("src/pages/RootRedirect.tsx");
const login = read("src/pages/LoginPage.tsx");
const caregiverProfile = read("src/pages/caregiver/CaregiverSupportPages.tsx");
const deploy = read("../.github/workflows/deploy.yml");

test("public signup routes live outside ProtectedRoute; portal routes inside it", () => {
  const protectedAt = app.indexOf("<Route element={<ProtectedRoute/>}>");
  for (const path of ["/cuidadores", "/cuidadores/registro", "/cuidadores/registro/verificar"]) {
    const at = app.indexOf(`path="${path}"`);
    assert.ok(at > 0 && at < protectedAt, `${path} es público`);
  }
  const portal = app.indexOf('path="/profesional"');
  assert.ok(portal > protectedAt, "/profesional exige sesión");
  for (const sub of ["perfil", "perfil/datos", "perfil/experiencia", "perfil/municipios", "perfil/disponibilidad", "perfil/preferencias", "privacidad", "crear"]) {
    assert.match(app, new RegExp(`path="${sub}" element=\\{<Professional`));
  }
  // PR 5: los correos de vencimiento enlazan a /cuidadores/cartera, que ahora abre la Wallet.
  assert.match(app, /path="\/cuidadores\/cartera" element=\{<Navigate to="\/profesional\/cartera" replace\/>\}/);
});

test("signup: uniform answer, honeypot, Turnstile only with a site key, closed shows «Muy pronto»", () => {
  assert.match(signup, /name="website"/);
  assert.match(signup, /Muy pronto/);
  assert.match(ui, /if \(!TURNSTILE_SITE_KEY\)/);
  assert.match(ui, /VITE_TURNSTILE_SITE_KEY/);
  assert.match(deploy, /VITE_TURNSTILE_SITE_KEY: \$\{\{ vars\.TURNSTILE_SITE_KEY \}\}/);
  assert.doesNotMatch(signup + ui, /secret/i, "ningún secreto en el frontend");
  assert.match(signup, /minLength=\{12\}|\.length < 12|>= 12/);
});

test("zero organizations → /profesional only with a profile or open creation; everyone else exactly as before", () => {
  const hook = read("src/features/professional/useZeroOrgDestination.ts");
  assert.match(hook, /status === "authenticated" && !isPlatformAdmin && organizations\.length === 0/);
  assert.match(hook, /s\.hasProfile \|\| s\.canCreateFromAccount \? "\/profesional" : null/);
  assert.match(hook, /\.catch\(\(\) => done\(null\)\)/);
  assert.match(hook, /if \(!applies\) return null;/, "sin llamada para cuentas con organizaciones o administradoras");
  for (const src of [root, login]) {
    assert.match(src, /useZeroOrgDestination\(\)/);
    assert.doesNotMatch(src, /organizations\.length === 0/);
    assert.ok(src.indexOf("organizations.length > 1") < src.indexOf("zeroOrg &&") || src.indexOf("organizations.length > 1") < src.indexOf("if (zeroOrg)"), "la selección de organización sigue primero");
  }
});

test("caregiver «Mi perfil» card is hidden unless the profile exists or creation is open", () => {
  assert.match(caregiverProfile, /<ProfessionalEntryCard \/>/);
  assert.match(entry, /if \(!status \|\| \(!status\.hasProfile && !status\.canCreateFromAccount\)\) return null;/);
  assert.match(entry, /\.catch\(\(\) => undefined\)/, "un error no rompe la pantalla actual");
});

test("P3 preferences: the three lists, the two switches, up to 10 municipalities", () => {
  for (const code of ["DOMICILIO", "HOGAR_ENVEJECIENTES", "CENTRO_DIURNO", "TIEMPO_COMPLETO", "TIEMPO_PARCIAL", "POR_TURNOS", "DIURNA", "NOCTURNA", "FINES_DE_SEMANA"]) {
    assert.match(api, new RegExp(`"${code}"`));
  }
  assert.match(api, /MAX_MUNICIPALITIES = 10/);
  assert.match(pages, /emergencyShifts/);
  assert.match(pages, /openToOpportunities/);
  assert.match(pages, /No cambian tu elegibilidad/);
});

test("P4 phone: optional, private, never presented as a login", () => {
  assert.match(pages, /contactPhone: form\.contactPhone\.trim\(\) \|\| null/);
  assert.match(pages, /Solo tú lo ves; no sirve para entrar/);
});

test("P5 export: authenticated binary download with the fixed file name", () => {
  assert.match(api, /getBinary\("\/me\/professional-profile\/export", token\)/);
  assert.match(pages, /download: "etnara-mis-datos\.json"/);
  assert.match(pages, /URL\.revokeObjectURL/);
  assert.match(pages, /No incluye datos de otras personas ni notas internas/);
});

test("P1 create from account: needs approved legal versions and explicit acceptance", () => {
  assert.match(pages, /disabled=\{!municipality \|\| !accept \|\| !legalOk\}/);
  assert.match(pages, /if \(!status\?\.canCreateFromAccount \|\| unavailable\)/);
});

test("P6 identity: shared bottom bar, safe areas, 44 px targets, privacy note on every section", () => {
  assert.match(pages, /<PortalBottomNav tabs=\{\[\.\.\.TABS\]\} \/>/);
  assert.match(pages, /safe-area-inset-top/);
  assert.match(pages, /min-h-11/);
  assert.ok((pages.match(/<PrivacyNote \/>/g) ?? []).length >= 6);
  assert.match(ui, /role="switch"/);
});

test("no public profile, no third-party scripts besides Turnstile, no personal data in URLs", () => {
  assert.doesNotMatch(pages, /navigator\.share|isPublic|publicProfile|\/p\/[:$]/);
  assert.doesNotMatch(pages + signup, /\?email=|&email=/);
  const scripts = (ui.match(/https:\/\/[a-z.]+\//g) ?? []);
  assert.deepEqual([...new Set(scripts)], ["https://challenges.cloudflare.com/"]);
});

test("revisión de Rafa (8-dic): CTA visible en Únete, 21 franjas, legales consultables, ayudas legibles solo aquí", () => {
  assert.match(signup, /data-testid="join-cta"[\s\S]{0,400}Crear mi perfil gratis/);
  assert.ok(signup.indexOf('data-testid="join-cta"') < signup.indexOf('aria-label="Qué incluye"'), "el botón está en la cabecera, antes de la lista");
  assert.match(api, /MAX_AVAILABILITY_SLOTS = 21;/);
  const legal = read("src/features/professional/LegalLinks.tsx");
  assert.doesNotMatch(legal + deploy, /VITE_LEGAL_/, "las direcciones vienen del servidor (196), no de variables de compilación");
  assert.match(legal, /u\.protocol === "https:"/);
  assert.match(legal, /rel="noopener noreferrer"/);
  assert.match(legal, /todavía no está publicado\. No podrás aceptarlo/);
  assert.match(signup, /<LegalAcceptText /);
  assert.match(pages, /<LegalAcceptText /);
  assert.doesNotMatch(signup + pages, /Acepto los Términos y condiciones \(versión/);
  const css = read("src/features/professional/professional.css");
  assert.match(css, /^\[data-portal="profesional"\] p\.text-/m);
  assert.doesNotMatch(read("src/components/ui/Form.tsx"), /text-\[length:var\(--text-caption\)\]/, "el kit compartido no cambia");
  assert.match(ui, /import "\.\/professional\.css";/);
  assert.match(pages, /pb-\[calc\(104px\+env\(safe-area-inset-bottom\)\)\]/);
});

test("196: sin documentos aprobados Y publicados no se puede aceptar ni completar el registro", () => {
  assert.match(api, /export const legalReady = \(v: LegalVersions \| null \| undefined\) => Boolean\(v\?\.terms && v\.privacy && v\.termsUrl && v\.privacyUrl\);/);
  assert.match(api, /terms: r\.termsVersion \?\? null/, "el registro lee las claves reales del servidor (termsVersion/privacyVersion)");
  assert.match(signup, /setState\(legalReady\(v\) \? "open" : "closed"\)/);
  assert.match(signup, /disabled=\{!legalReady\(versions\)\}/);
  assert.match(signup, /if \(!canSubmit \|\| !legalReady\(versions\)/);
  assert.match(pages, /const legalOk = legalReady\(versions\);/);
  assert.match(pages, /disabled=\{!legalOk\} onChange=\{\(e\) => setAccept/);
});
