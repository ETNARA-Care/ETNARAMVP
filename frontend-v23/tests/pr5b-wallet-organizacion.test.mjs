import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// PR 5b · pantallas de la organización de la Wallet (separadas del PR 5; borrador sin autorización de implementación). Reglas puras ejecutadas tal cual + pruebas estáticas de fuente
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

