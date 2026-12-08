import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// PR 5 · Cartera de credenciales del cuidador (solo interfaz; backend 191, 192 y 193 ya existentes). Pruebas estáticas.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const app = read("src/App.tsx");
const api = read("src/api/caregiverWallet.ts");
const pages = read("src/pages/professional/WalletPages.tsx");
const entry = read("src/features/professional/WalletEntryCard.tsx");
const portal = read("src/pages/professional/ProfessionalPages.tsx");

test("las rutas de la cartera viven dentro del portal profesional, con sesión", () => {
  const protectedAt = app.indexOf("<Route element={<ProtectedRoute/>}>");
  const portalAt = app.indexOf('path="/profesional"');
  assert.ok(portalAt > protectedAt);
  for (const [sub, page] of [["cartera", "WalletHomePage"], ["cartera/nueva", "WalletNewCredentialPage"], ["cartera/credenciales/:credentialId", "WalletCredentialPage"],
    ["cartera/compartir", "WalletSharingPage"], ["cartera/accesos", "WalletAccessLogPage"], ["cartera/verificaciones", "WalletVerificationsPage"]]) {
    const at = app.indexOf(`path="${sub}" element={<${page}/>}`);
    assert.ok(at > portalAt, `${sub} dentro de /profesional`);
  }
});

test("solo usa rutas /me/wallet existentes: nada de organización, plataforma, cierre de cuenta ni Turnos", () => {
  const paths = [...api.matchAll(/`(\/[^`]*)`|"(\/[^"]*)"/g)].map((m) => m[1] ?? m[2]).filter((p) => p.startsWith("/"));
  assert.ok(paths.length >= 10);
  for (const p of paths) assert.match(p, /^\/me\/wallet(\/|\?|$)/, `${p} es una ruta del titular`);
  assert.doesNotMatch(api + pages, /\/organizations\/|\/platform\/|account-closure|wallet-viewers|shared-credentials|smartmatch|turnos-disponibles/i);
});

test("con CAREGIVER_WALLET apagado (404 NOT_AVAILABLE) no se muestra nada de la cartera", () => {
  assert.match(api, /e\?\.status === 404 && \(e\.code === "NOT_AVAILABLE"/);
  assert.match(pages, /if \(state === "off"\) return <Navigate to="\/profesional" replace \/>/);
  // Cada pantalla pasa por la puerta.
  const screens = ["WalletHomePage", "WalletNewCredentialPage", "WalletCredentialPage", "WalletSharingPage", "WalletAccessLogPage", "WalletVerificationsPage"];
  for (const s of screens) {
    const body = pages.slice(pages.indexOf(`export function ${s}`));
    const end = body.indexOf("\nexport function ", 10);
    assert.match(end > 0 ? body.slice(0, end) : body, /<WalletGate state=\{state\}/, `${s} usa WalletGate`);
  }
  // En el Inicio la tarjeta queda «Próximamente» sin enlace hasta que /me/wallet responde.
  assert.match(entry, /Próximamente/);
  assert.match(entry, /if \(available\) return <Link to="\/profesional\/cartera"/);
  assert.match(portal, /<WalletEntryCard \/>/);
  assert.match(portal, /ETNARA Turnos Disponibles<\/p><p[^>]*>Próximamente/, "Turnos Disponibles sigue apagado");
});

test("Ley 300 y antecedentes (restringidos) no se pueden cargar ni compartir", () => {
  assert.match(pages, /const available = \(types \?\? \[\]\)\.filter\(\(t\) => !t\.restricted\)/);
  assert.match(pages, /available\.map\(\(t\) => <option/);
  assert.match(pages, /todavía no se pueden cargar\. Requieren una aprobación legal previa/);
  assert.match(pages, /credential\.type\.uploadsEnabled && !credential\.type\.restricted \?/);
  assert.match(pages, /const shareable = \(wallet\?\.credentials \?\? \[\]\)\.filter\(\(c\) => !c\.type\.restricted\)/);
});

test("compartir: por documento y organización, alcance elegido y consentimiento explícito cada vez", () => {
  assert.match(pages, /scope: GrantScope \| ""; consent: boolean/);
  assert.match(pages, /\{ credentialId: "", organizationId: "", scope: "", consent: false \}/, "empieza sin alcance ni consentimiento");
  assert.match(pages, /if \(!grants\?\.consentVersion \|\| !form\.consent \|\| !form\.scope\) return;/);
  assert.match(pages, /consentVersion: grants\.consentVersion/, "la versión viene del servidor");
  // Cambiar documento, organización o alcance obliga a consentir de nuevo; tras compartir el formulario vuelve a cero.
  assert.equal((pages.match(/consent: false \}\)/g) ?? []).length >= 4, true);
  assert.match(pages, /!grants\.sharingAvailable \?/);
  assert.match(pages, /grants\.organizations\.map/, "solo organizaciones que devuelve el servidor (con relación de trabajo)");
  assert.match(api, /METADATA: \{ title: "Solo los datos"/);
  assert.match(api, /DOCUMENT: \{ title: "Datos y documento"/);
});

test("retirar un permiso o todos los de una organización se refleja al recargar del servidor", () => {
  assert.match(pages, /await revokeGrant\(tokenOrThrow\(\), id\); await load\(\);/);
  assert.match(pages, /await revokeOrganizationGrants\(tokenOrThrow\(\), orgId\); await load\(\);/);
  assert.match(api, /apiClient\.delete<\{ revoked: number \}>\(`\/me\/wallet\/grants\?organizationId=\$\{encodeURIComponent\(organizationId\)\}`/);
  const code = pages.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  assert.doesNotMatch(code, /restoreGrant|reactivate|restaurar/i, "restaurar = conceder de nuevo, nunca implícito");
});

test("archivos: comprobación local de tipo y tamaño, mensajes de subida como #326, enlace de 60 s nunca guardado", () => {
  assert.match(api, /WALLET_MAX_FILE_BYTES = 10 \* 1024 \* 1024/);
  assert.match(api, /\["application\/pdf", "image\/jpeg", "image\/png"\]/);
  assert.match(pages, /accept="application\/pdf,image\/jpeg,image\/png"/);
  for (const code of ["WALLET_FILE_TOO_LARGE", "WALLET_FILE_TYPE_MISMATCH", "WALLET_PDF_ACTIVE_CONTENT", "WALLET_PDF_ENCRYPTED", "WALLET_LIMIT_DAILY_UPLOADS"]) assert.match(api, new RegExp(`${code}: "`));
  assert.match(api, /El PDF contiene elementos activos \(scripts o archivos incrustados\) y no se acepta por seguridad/);
  assert.match(pages, /window\.open\(url, "_blank", "noopener,noreferrer"\)/);
  assert.doesNotMatch(pages + api, /localStorage|sessionStorage|indexedDB/, "nada de la cartera se guarda en el teléfono");
});

test("los mensajes nunca muestran códigos internos y el registro de accesos usa los eventos reales del backend", () => {
  assert.match(api, /export function walletErrorMessage/);
  assert.doesNotMatch(pages, /\{(e|error|err)\.code\}|setProblem\([^)]*\.code\)/, "ningún código de error en pantalla");
  for (const ev of ["GRANT_CREATED", "GRANT_REVOKED", "ORG_VIEWED", "ORG_DOWNLOADED"]) assert.match(api, new RegExp(`${ev}: "`));
  for (const st of ["CURRENT", "HISTORICAL", "REJECTED"]) assert.match(api, new RegExp(`${st}: "`));
});
