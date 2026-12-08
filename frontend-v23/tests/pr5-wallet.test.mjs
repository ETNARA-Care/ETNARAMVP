import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// PR 5 · Wallet de credenciales (backend 191–193). Reglas puras ejecutadas tal cual + pruebas estáticas de fuente
// para navegación móvil, permisos y consentimiento. Todo apagado: nada aquí enciende interruptores.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const rules = await import(new URL("../src/api/walletRules.ts", import.meta.url));
const app = read("src/App.tsx");
const api = read("src/api/wallet.ts");
const pages = read("src/pages/professional/WalletPages.tsx");
const org = read("src/pages/agency/AgencyWalletPages.tsx");
const ui = read("src/features/wallet/WalletUi.tsx");
const professional = read("src/pages/professional/ProfessionalPages.tsx");
const layout = read("src/layouts/AgencyLayout.tsx");
const modality = read("src/features/practice/modality.ts");
const bell = read("src/features/notifications/NotificationBell.tsx");
const notifications = read("src/api/notifications.ts");
const features = read("src/auth/orgFeatures.tsx");
const workerProfile = read("src/pages/agency/AgencyWorkerProfilePage.tsx");

const TODAY = "2026-12-08";
const cred = (over = {}) => ({ id: "c1", type: { code: "CPR", name: "CPR", restricted: false, uploadsEnabled: true }, issuingEntityName: null, issuedAt: null, expiresAt: null, status: "active", createdAt: "", updatedAt: "", files: [], ...over });

// ------------------------------------------------------------------------------------------- vigencia ≠ verificación
test("validez por fechas: vigente, por vencer (≤60 días), vencida y sin vencimiento", () => {
  assert.equal(rules.validityOf(cred({ expiresAt: "2027-08-02" }), TODAY), "valid");
  assert.equal(rules.validityOf(cred({ expiresAt: "2027-02-06" }), TODAY), "expiring"); // 60 días exactos
  assert.equal(rules.validityOf(cred({ expiresAt: "2027-02-07" }), TODAY), "valid");    // 61 días
  assert.equal(rules.validityOf(cred({ expiresAt: "2026-12-07" }), TODAY), "expired");
  assert.equal(rules.validityOf(cred({ expiresAt: "2027-08-02", status: "expired" }), TODAY), "expired"); // manda el servidor
  assert.equal(rules.validityOf(cred(), TODAY), "no-expiry");
  assert.equal(rules.validityLabel("expiring", "2026-12-26", TODAY), "Vence en 18 días");
  assert.equal(rules.validityLabel("expiring", TODAY, TODAY), "Vence hoy");
  assert.equal(rules.validityLabel("valid", "2027-08-02", TODAY), "Vigente");
});

test("contadores y aviso del vencimiento más próximo", () => {
  const list = [cred({ id: "a", expiresAt: "2027-08-02" }), cred({ id: "b", expiresAt: "2026-12-26" }), cred({ id: "c", expiresAt: "2026-12-20" }), cred({ id: "d", expiresAt: "2026-11-30" }), cred({ id: "e" })];
  assert.deepEqual(rules.walletCounts(list, TODAY), { valid: 2, expiring: 2, expired: 1 });
  assert.equal(rules.nextExpiring(list, TODAY).id, "c");
  assert.equal(rules.nextExpiring([cred({ expiresAt: "2026-01-01" })], TODAY), null, "una vencida no es «próxima»");
});

test("solo una verificación VIGENTE y APROBADA cuenta como «Verificada por <organización>»", () => {
  const v = (over) => ({ id: "v", credentialId: "c1", organization: { id: "o1", name: "Hogar" }, decision: "approved", state: "CURRENT", ...over });
  const r = rules.verificationsFor("c1", [v({ id: "1" }), v({ id: "2", decision: "rejected", organization: { id: "o2", name: "Agencia" } }), v({ id: "3", state: "HISTORICAL" }), v({ id: "4", state: "ANNULLED" }), v({ id: "5", credentialId: "c2" })]);
  assert.deepEqual(r.approved.map((x) => x.id), ["1"]);
  assert.deepEqual(r.rejected.map((x) => x.id), ["2"]);
  assert.deepEqual(r.history.map((x) => x.id).sort(), ["3", "4"]);
  // Componentes distintos: la insignia de vigencia nunca dice «Verificada» y el sello de verificación nunca habla de fechas.
  const validity = ui.slice(ui.indexOf("export function ValidityBadge"), ui.indexOf("/** Revisión documental de UNA organización"));
  assert.doesNotMatch(validity, /Verificad/);
  assert.match(ui, /Verificada por \$\{organizationName\}/);
  assert.match(pages, /<ValidityBadge credential=\{c\} \/>/);
  assert.match(pages, /<VerifiedChip key=\{x\.id\} organizationName=\{x\.organization\.name\} \/>/);
});

// ------------------------------------------------------------------------------------------- consentimiento
test("compartir exige interruptor, consentimiento aprobado y documento publicado en https", () => {
  const ok = { sharingAvailable: true, consentVersion: "2026-12-01", consentUrl: "https://etnaracare.com/legal/compartir", organizations: [], grants: [] };
  assert.equal(rules.shareReady(ok), true);
  assert.equal(rules.shareReady({ ...ok, sharingAvailable: false }), false);
  assert.equal(rules.shareReady({ ...ok, consentVersion: null }), false);
  assert.equal(rules.shareReady({ ...ok, consentUrl: undefined }), false, "sin documento publicado no se ofrece compartir");
  assert.equal(rules.shareReady({ ...ok, consentUrl: "http://etnaracare.com/x" }), false);
  assert.equal(rules.shareReady({ ...ok, consentUrl: "javascript:alert(1)" }), false);
  assert.equal(rules.shareReady(null), false);
});

test("el formulario de compartir: casilla de consentimiento sin marcar, versión del servidor y enlace al documento", () => {
  assert.match(pages, /const \[consent, setConsent\] = useState\(false\)/);
  assert.match(pages, /disabled=\{!org \|\| !scope \|\| !consent\}/);
  assert.match(pages, /if \(!credential \|\| !ready \|\| !org \|\| !scope \|\| !consent \|\| !grants\?\.consentVersion\) return;/);
  assert.match(pages, /consentVersion: grants\.consentVersion/);
  assert.match(pages, /href=\{consentUrl\} target="_blank" rel="noopener noreferrer"/);
  assert.match(pages, /const ready = shareReady\(grants\)/);
  assert.match(pages, /Compartir aún no está disponible/);
  // El alcance no viene marcado y «Datos y documento» exige documento subido.
  assert.match(pages, /useState<GrantScope \| "">\(""\)/);
  assert.match(pages, /option\("DOCUMENT", "Datos y documento",[^)]*!hasDocument\)/);
});

test("retirar es inmediato y no hay «Deshacer»; volver a compartir pide consentimiento nuevo", () => {
  // Ni botón ni acción de deshacer (los comentarios que explican la regla no cuentan).
  const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  for (const src of [pages, org, api]) { assert.doesNotMatch(code(src), /Deshacer/); assert.doesNotMatch(code(src), /\bundo\b/i); } // «No se puede deshacer» es un aviso, no una acción
  assert.match(api, /export const revokeGrant = [^\n]*apiClient\.delete/);
  assert.match(api, /revokeOrganization = [\s\S]{0,120}?\/me\/wallet\/grants\?organizationId=/);
  assert.match(pages, /choice === "ALL"\) await revokeOrganization\(token, target\.organizationId\)/);
  assert.match(pages, /Para volver a compartir tendrás que dar tu consentimiento otra vez/);
  // Con la cartera apagada se puede seguir retirando accesos.
  assert.match(pages, /Los accesos se consultan siempre: retirar uno funciona aunque la cartera esté apagada/);
  assert.match(pages, /Revisar o retirar accesos/);
  const shared = pages.slice(pages.indexOf("export function WalletSharedPage"), pages.indexOf("// ------------------------------------------------------------------------------------------------ 10"));
  assert.doesNotMatch(shared, /<RequireWallet>/, "la pantalla de accesos no exige la cartera encendida");
});

test("eliminar credencial: confirmación explícita, aviso de organizaciones y verificaciones, backend existente", () => {
  assert.match(api, /export const deleteCredential = \(token: string, id: string\) => apiClient\.delete<void>\(`\/me\/wallet\/credentials\/\$\{enc\(id\)\}`, token\)/);
  const sheet = pages.slice(pages.indexOf("function DeleteCredentialSheet"), pages.indexOf("// ------------------------------------------------------------------------------------------------ 6"));
  assert.match(sheet, /const \[understood, setUnderstood\] = useState\(false\)/);
  assert.match(sheet, /disabled=\{!understood\}/);
  assert.match(sheet, /Perderán el acceso de inmediato/);
  assert.match(sheet, /dejará de valer para asignaciones nuevas/);
  assert.match(sheet, /los turnos ya asignados siguen sus reglas/);
  assert.match(sheet, /se conservan; nadie puede borrarlos/);
  assert.match(sheet, /No se puede deshacer/);
  assert.match(pages, /organizations=\{\[\.\.\.new Set\(shares\.map\(\(g\) => g\.organizationName\)\)\]\} verifiedBy=\{ver\.approved\.map/);
  assert.match(api, /WALLET_RETENTION_HOLD: "Hay un documento en retención/);
});

// ------------------------------------------------------------------------------------------- tipos restringidos
test("Ley 300 y antecedentes siguen deshabilitados: nunca se ofrecen ni se suben", () => {
  const types = [{ code: "CPR", restricted: false }, { code: "LEY_300", restricted: true }, { code: "BACKGROUND_CHECK", restricted: true }];
  assert.deepEqual(rules.addableTypes(types).map((t) => t.code), ["CPR"]);
  assert.equal(rules.canUpload(cred({ type: { code: "LEY_300", name: "Ley 300", restricted: true, uploadsEnabled: true } })), false);
  assert.equal(rules.canUpload(cred({ type: { code: "CPR", name: "CPR", restricted: false, uploadsEnabled: false } })), false);
  assert.match(pages, /setTypes\(addableTypes\(t\)\)/);
  for (const src of [pages, org, api]) assert.doesNotMatch(src, /LEY_300|BACKGROUND_CHECK/);
});

test("archivos: PDF, JPG o PNG hasta 10 MB; mensajes iguales a los del PR de seguridad de subidas", () => {
  assert.equal(rules.precheckFile({ type: "application/pdf", size: 1000 }), null);
  assert.match(rules.precheckFile({ type: "image/heic", size: 1000 }), /Formato no admitido/);
  assert.match(rules.precheckFile({ type: "image/png", size: 10 * 1024 * 1024 + 1 }), /10 MB/);
  assert.match(rules.precheckFile({ type: "image/png", size: 0 }), /vacío/);
  assert.match(api, /WALLET_ACCEPT = "application\/pdf,image\/jpeg,image\/png"/);
  for (const code of ["WALLET_FILE_TYPE_NOT_ALLOWED", "WALLET_FILE_TYPE_MISMATCH", "WALLET_FILE_EMPTY", "WALLET_FILE_TOO_LARGE", "WALLET_FILE_UNREADABLE", "WALLET_IMAGE_TOO_SMALL", "WALLET_PDF_ENCRYPTED", "WALLET_PDF_ACTIVE_CONTENT", "WALLET_PDF_MALFORMED", "WALLET_FILE_COMPRESSION_LIMIT", "WALLET_LIMIT_DAILY_UPLOADS", "WALLET_LIMIT_STORAGE", "WALLET_LIMIT_CREDENTIALS"]) {
    assert.match(api, new RegExp(`${code}: "`), code);
  }
  assert.match(api, /El PDF está protegido con contraseña\. Guárdalo sin protección e intenta de nuevo\./);
});

// ------------------------------------------------------------------------------------------- navegación móvil
test("navegación móvil: pestaña Cartera en el Perfil Profesional y las rutas de las 11 pantallas", () => {
  assert.match(professional, /\{ to: "\/profesional\/cartera", label: "Cartera", icon: Wallet \}/);
  const tabs = professional.slice(professional.indexOf("const TABS"), professional.indexOf("] as const;"));
  assert.deepEqual([...tabs.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]), ["Inicio", "Perfil", "Cartera", "Privacidad"]);
  assert.match(professional, /<NotificationBell onDark \/>/);
  assert.match(professional, /to="\/profesional\/cartera" className=/, "Inicio enlaza a la cartera");
  assert.match(app, /<Route path="cartera" element=\{<WalletLayout\/>\}>/);
  for (const [path, page] of [["nueva", "WalletAddPage"], ["avisos", "WalletNoticesPage"], ["compartido", "WalletSharedPage"], ["historial", "WalletAccessLogPage"], ["credencial/:id", "WalletCredentialPage"], ["credencial/:id/actualizar", "WalletUpdatePage"], ["credencial/:id/ver/:fileId", "WalletViewerPage"], ["credencial/:id/compartir", "WalletSharePage"]]) {
    assert.match(app, new RegExp(`<Route path="${path.replace(/[/:]/g, (c) => `\\${c}`)}" element=\\{<${page}/>\\}/>`), path);
  }
  assert.ok(app.indexOf('path="cartera"') > app.indexOf("<Route element={<ProtectedRoute/>}>"), "la cartera exige sesión");
  assert.match(app, /path="\/cuidadores\/cartera" element=\{<Navigate to="\/profesional\/cartera" replace\/>\}/);
  // Botones y filas táctiles de 44 px o más, y el visor siempre tiene cómo cerrar.
  assert.match(pages, /aria-label="Cerrar visor"/);
  assert.doesNotMatch(pages + org, /min-h-(8|9)\b|h-9 w-9/);
});

test("interruptor apagado: «Muy pronto» para la cuidadora; nada visible para la organización", () => {
  assert.match(api, /export const isNotAvailable = [^\n]*status === 404 && [^\n]*code === "NOT_AVAILABLE"/);
  assert.match(pages, /if \(isNotAvailable\(e\)\) \{ setNotAvailable\(true\)/);
  assert.match(pages, /<StateCard kind="soon" title="Muy pronto"/);
  assert.match(pages, /function RequireWallet[\s\S]*if \(notAvailable \|\| !wallet\) return <Navigate to="\/profesional\/cartera" replace \/>/);
  assert.match(features, /\| "CARTERA_VERIFICACION"/);
  assert.match(layout, /walletCredentials \|\| item\.to !== "\/agency\/credenciales"/);
});

// ------------------------------------------------------------------------------------------- permisos de la organización
test("organización: solo con CARTERA_VERIFICACION, solo gestión y nunca en la modalidad independiente", () => {
  assert.match(org, /hasOrgFeature\(activeOrganization\?\.features, "CARTERA_VERIFICACION"\)\s*&& !isIndependentOrganization\(activeOrganization\) && isManager/);
  assert.match(org, /const isManager = isAdmin \|\| roles\.includes\("SUPERVISOR"\)/);
  assert.match(org, /if \(!enabled \|\| \(adminOnly && !isAdmin\)\) return <Navigate to="\/agency" replace \/>/);
  for (const page of ["AgencyWalletQueuePage", "AgencyWalletWorkerPage", "AgencyWalletVerifyPage", "AgencyWalletAffectedPage"]) {
    const body = org.slice(org.indexOf(`export function ${page}`));
    assert.match(body.slice(0, body.indexOf("\n}\n")), /<WalletOrgRoute>/, page);
  }
  assert.match(org.slice(org.indexOf("export function AgencyWalletViewersPage")), /<WalletOrgRoute adminOnly>/);
  assert.match(modality, /"\/agency\/credenciales",/, "ruta cerrada para independientes en el layout");
  assert.match(app, /<Route path="credenciales" element=\{<AgencyWalletQueuePage\/>\}\/>/);
  assert.match(workerProfile, /<WorkerWalletLink workerId=\{worker\.worker_id\} \/>/);
  assert.match(org, /export function WorkerWalletLink[\s\S]*if \(!enabled\) return null;/);
});

test("verificar: abrir el documento antes de decidir, motivo obligatorio al no aprobar, vencida no se aprueba", () => {
  assert.match(org, /disabled=\{!docUrl \|\| !decision \|\| \(decision === "rejected" && !reason\)\}/);
  assert.match(org, /disabled=\{value === "approved" && expired\}/);
  assert.match(org, /Debes abrir el documento antes de decidir/);
  assert.match(org, /\.\.\.\(decision === "rejected" \? \{ rejectionReason: reason as RejectionReason \} : \{\}\)/);
  assert.match(org, /placeholder="Solo la ve tu organización"/);
  // El documento llega por el backend (sin enlace firmado), solo PDF o imagen, y vive en memoria mientras se ve.
  assert.match(api, /openSharedDocument = [\s\S]{0,120}?apiClient\.getBinary\(`\$\{org\(organizationId\)\}\/workers\/\$\{enc\(workerId\)\}\/shared-credentials\/\$\{enc\(grantId\)\}\/download`/);
  assert.doesNotMatch(api, /shared-credentials\/[^`]*download-url/);
  assert.match(org, /declared === "application\/pdf" \|\| declared === "image\/jpeg" \|\| declared === "image\/png" \? declared : ""/);
  assert.match(org, /URL\.revokeObjectURL\(docUrl\)/);
  assert.match(org, /Esta consulta queda en el historial de la cuidadora con tu nombre profesional/);
});

test("autorizar a quién ve documentos exige nombre profesional; anular solo por fraude o impedimento legal", () => {
  assert.match(org, /editing\.authorize && professionalName\.trim\(\)\.length < 2/);
  assert.match(org, /\.\.\.\(editing\.authorize \? \{ professionalName: professionalName\.trim\(\) \} : \{\}\)/);
  assert.match(api, /ANNUL_REASONS = \[\s*\{ value: "FRAUD_CONFIRMED"[^\]]*"LEGAL_IMPEDIMENT"/);
  assert.match(org, /isAdmin && st\.current\?\.decision === "approved"/);
  assert.match(org, /navigate\(`\/agency\/credenciales\/anulaciones\/\$\{annulling\.id\}`\)/);
});

// ------------------------------------------------------------------------------------------- avisos
test("avisos de la Wallet: textos propios y destino de cada uno", () => {
  for (const type of ["WALLET_CREDENTIAL_EXPIRING", "WALLET_CREDENTIAL_EXPIRED", "WALLET_GRANT_CREATED", "WALLET_GRANT_REVOKED", "WALLET_VIEWER_GRANTED", "WALLET_VIEWER_REVOKED", "WALLET_VERIFICATION_APPROVED", "WALLET_VERIFICATION_REJECTED", "WALLET_VERIFICATION_ANNULLED", "WALLET_VERIFICATION_ASSIGNMENTS_AFFECTED", "WALLET_VERIFICATION_EXISTING_BLOCKED"]) {
    assert.match(notifications, new RegExp(`  ${type}: "`), type);
  }
  assert.match(bell, /`\/profesional\/cartera\/credencial\/\$\{entityId\}`/);
  assert.match(bell, /navigate\("\/profesional\/cartera\/avisos"\)/);
  assert.match(bell, /`\/agency\/credenciales\/anulaciones\/\$\{entityId\}`/);
  assert.match(pages, /n\.type\.startsWith\("WALLET_CREDENTIAL_"\) \|\| n\.type\.startsWith\("WALLET_VERIFICATION_"\)/);
  // Los avisos nunca abren un documento: solo la credencial.
  assert.doesNotMatch(bell.slice(bell.indexOf("PR 5 · Wallet"), bell.indexOf("PR 5 · Wallet") + 1600), /\/ver\//);
});

// ------------------------------------------------------------------------------------------- privacidad del visor y alcance
test("visor de la cuidadora: enlace temporal de 60 s, solo https, sin referer y marca en pantalla", () => {
  assert.match(pages, /setUrl\(safeHttpsUrl\(r\.url\) \?\? null\)/);
  assert.match(pages, /referrerPolicy="no-referrer"/);
  assert.match(pages, /Enlace temporal de 60 segundos\. Solo lo ves tú\./);
  assert.match(pages, /Solo para ti · ETNARA/);
  assert.match(pages, /pointer-events-none absolute inset-0/);
});

test("fuera de alcance: sin fotografía de perfil, sin servicios nuevos y sin almacenamiento local de documentos", () => {
  for (const src of [pages, org, api, ui]) {
    assert.doesNotMatch(src, /avatarUrl|profilePhoto|foto de perfil/i);
    assert.doesNotMatch(src, /localStorage|sessionStorage|indexedDB/);
    assert.doesNotMatch(src, /https:\/\/(?!etnaracare\.com)[a-z0-9.-]+\.[a-z]{2,}/i, "ninguna dirección externa fija");
  }
  assert.doesNotMatch(api, /VITE_|railway|storageapi/i);
});
