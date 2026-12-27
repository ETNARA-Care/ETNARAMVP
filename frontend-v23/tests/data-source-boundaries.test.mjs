import { shellEs } from "./_shellCatalog.mjs";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

const realDataModules = [
  "src/features/agency/useAgencySupervision.ts",
  "src/features/messaging/ConversationUI.tsx",
  "src/features/notifications/NotificationBell.tsx",
  "src/features/notifications/useNotifications.ts",
  "src/layouts/AgencyLayout.tsx",
  "src/layouts/CaregiverLayout.tsx",
  "src/layouts/FamilyLayout.tsx",
  "src/layouts/TopHeader.tsx",
  "src/pages/agency/AgencyIncidentsPage.tsx",
  "src/pages/agency/AgencyIncidentDetailPage.tsx",
  "src/pages/agency/AgencyOverviewPage.tsx",
  "src/pages/agency/AgencyResidentProfilePage.tsx",
  "src/pages/agency/AgencyShiftsPage.tsx",
  "src/pages/agency/AgencyShiftDetailPage.tsx",
  "src/pages/agency/AgencySupportPages.tsx",
  "src/pages/agency/AgencyWorkerProfilePage.tsx",
  "src/pages/agency/AccessInvitationPanel.tsx",
  "src/api/agencyCredentials.ts",
  "src/pages/ActivateInvitationPage.tsx",
  "src/pages/caregiver/CaregiverShiftDetailPage.tsx",
  "src/pages/caregiver/CaregiverShiftsPage.tsx",
  "src/pages/caregiver/CaregiverSupportPages.tsx",
  "src/pages/family/FamilyMessagesPage.tsx",
  "src/pages/family/FamilyIncidentDetailPage.tsx",
  "src/pages/family/FamilyHistoryPage.tsx",
  "src/pages/family/FamilySupportPages.tsx",
  "src/pages/family/FamilyTodayPage.tsx",
];

test("real-data modules never import the demo store", async () => {
  for (const path of realDataModules) {
    const source = await readFile(new URL(`../${path}`, import.meta.url), "utf8");
    assert.equal(
      source.includes("@/mocks/"),
      false,
      `${path} must fail visibly when the API is unavailable; it cannot fall back to demo data`,
    );
  }
});

test("agency credential management uses the secured API and database catalog", async () => {
  const page = await readFile(new URL("../src/pages/agency/AgencyWorkerProfilePage.tsx", import.meta.url), "utf8");
  const api = await readFile(new URL("../src/api/agencyCredentials.ts", import.meta.url), "utf8");

  assert.match(page, /Agregar credencial/);
  assert.match(page, /Revocar credencial/);
  assert.match(page, /listCredentialTypes/);
  assert.match(api, /\/credential-types/);
  assert.match(api, /workers\/\$\{workerId\}\/credentials/);
  assert.doesNotMatch(page, /@\/mocks\//);
});

test("Phase 5.9 uploads private credential documents and preserves version history", async () => {
  const page = await readFile(new URL("../src/pages/agency/AgencyWorkerProfilePage.tsx", import.meta.url), "utf8");
  const api = await readFile(new URL("../src/api/agencyCredentials.ts", import.meta.url), "utf8");

  assert.match(page, /Documento privado/);
  assert.match(page, /Cada reemplazo crea una versión nueva/);
  assert.match(page, /Aprobar documento/);
  assert.match(page, /Rechazar documento/);
  assert.match(api, /documents\/upload-url/);
  assert.match(api, /documents\/\$\{initiated\.upload\.fileId\}\/content/);
  assert.match(api, /apiClient\.postBinary/);
  assert.match(api, /CredentialDocumentUploadError/);
  assert.match(page, /Código:/);
  assert.doesNotMatch(api, /fetch\(initiated\.upload\.uploadUrl/);
  assert.match(api, /documents\/\$\{initiated\.upload\.fileId\}\/complete/);
  assert.match(api, /download-url/);
  assert.match(page, /window\.location\.assign\(downloadUrl\)/);
  assert.doesNotMatch(api, /localStorage|DemoStore/);
});

test("Phase 5.9 credential expiry notices open the correct worker profile", async () => {
  const bell = await readFile(new URL("../src/features/notifications/NotificationBell.tsx", import.meta.url), "utf8");
  const notifications = await readFile(new URL("../src/api/notifications.ts", import.meta.url), "utf8");

  assert.match(notifications, /CREDENTIAL_EXPIRING/);
  assert.match(notifications, /CREDENTIAL_EXPIRED/);
  assert.match(bell, /entityType === "credential"/);
  assert.match(bell, /\/agency\/workers\/\$\{workerMembershipId\}/);
});

test("the API client requires an explicit backend URL", async () => {
  const source = await readFile(new URL("../src/api/client.ts", import.meta.url), "utf8");
  assert.match(source, /if \(!raw\)/);
  assert.doesNotMatch(source, /mocks\/|DemoStore/);
});

test("operational DemoStore imports remain confined to the audited files", async () => {
  const pagesRoot = new URL("../src/pages/", import.meta.url);
  const paths = await readdir(pagesRoot, { recursive: true });
  const actual = [];

  for (const relativePath of paths.filter((path) => path.endsWith(".tsx"))) {
    const source = await readFile(new URL(relativePath, pagesRoot), "utf8");
    if (source.includes("@/mocks/DemoStoreContext")) actual.push(relativePath);
  }

  assert.deepEqual(actual.sort(), []);
});

test("validation fixes use curated real endpoints", async () => {
  const today = await readFile(new URL("../src/pages/family/FamilyTodayPage.tsx", import.meta.url), "utf8");
  const caregiver = await readFile(new URL("../src/pages/caregiver/CaregiverSupportPages.tsx", import.meta.url), "utf8");
  const incident = await readFile(new URL("../src/pages/caregiver/CaregiverShiftDetailPage.tsx", import.meta.url), "utf8");
  const family = await readFile(new URL("../src/pages/family/FamilySupportPages.tsx", import.meta.url), "utf8");

  assert.match(today, /listFamilyShifts/);
  assert.match(today, /caregiver\?\.displayName/);
  assert.match(caregiver, /listMyCredentials/);
  // 185: el formulario de incidente es un componente compartido con «Mis residentes» (Hogares).
  const incidentSheet = await readFile(new URL("../src/features/incidents/IncidentReportSheet.tsx", import.meta.url), "utf8");
  assert.match(incidentSheet, /createIncident/);
  assert.match(incident, /<IncidentReportSheet /);
  assert.match(incident, /Reportar incidente/);
  assert.match(family, /Credenciales verificadas/);
  assert.match(family, /documentos y datos privados permanecen protegidos/);
});

test("incidents and notification surfaces use the real API", async () => {
  const incidents = await readFile(new URL("../src/pages/agency/AgencyIncidentsPage.tsx", import.meta.url), "utf8");
  const notificationBell = await readFile(new URL("../src/features/notifications/NotificationBell.tsx", import.meta.url), "utf8");
  const notificationsHook = await readFile(new URL("../src/features/notifications/useNotifications.ts", import.meta.url), "utf8");
  const notificationsApi = await readFile(new URL("../src/api/notifications.ts", import.meta.url), "utf8");
  const family = await readFile(new URL("../src/pages/family/FamilySupportPages.tsx", import.meta.url), "utf8");
  const agencyLayout = await readFile(new URL("../src/layouts/AgencyLayout.tsx", import.meta.url), "utf8");

  assert.match(incidents, /listIncidents/);
  assert.match(incidents, /listCareRecipients/);
  assert.match(notificationBell, /useNotifications/);
  assert.match(notificationsHook, /listMyNotifications/);
  assert.match(notificationsHook, /markNotificationRead/);
  assert.match(notificationsApi, /notification_type/);
  assert.match(notificationsApi, /read_at/);
  assert.match(family, /markAllRead/);
  assert.doesNotMatch(agencyLayout, /badge:\s*2/);
});

test("incident notifications navigate to role-appropriate detail pages", async () => {
  const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const bell = await readFile(new URL("../src/features/notifications/NotificationBell.tsx", import.meta.url), "utf8");
  const familyNotifications = await readFile(new URL("../src/pages/family/FamilySupportPages.tsx", import.meta.url), "utf8");

  assert.match(app, /path="incidents\/:incidentId" element={<FamilyIncidentDetailPage/);
  assert.match(app, /path="incidents\/:incidentId" element={<AgencyIncidentDetailPage/);
  assert.match(app, /path="residents\/:residentId" element={<AgencyResidentProfilePage/);
  assert.match(bell, /\/family\/incidents\/\$\{entityId\}/);
  assert.match(bell, /\/agency\/incidents\/\$\{entityId\}/);
  assert.match(familyNotifications, /\/family\/incidents\/\$\{notification\.relatedEntityId\}/);
});

test("Family incident detail uses only the curated family-safe contract", async () => {
  const familyDetail = await readFile(new URL("../src/pages/family/FamilyIncidentDetailPage.tsx", import.meta.url), "utf8");
  const incidentsApi = await readFile(new URL("../src/api/incidents.ts", import.meta.url), "utf8");

  assert.match(familyDetail, /listFamilyIncidents/);
  assert.doesNotMatch(familyDetail, /getIncident/);
  assert.doesNotMatch(familyDetail, /actions_taken|assigned_to_user_id|resolution/);
  assert.match(incidentsApi, /family-incidents/);
});

test("Administration detail and resident profile use real organization APIs", async () => {
  const incidentDetail = await readFile(new URL("../src/pages/agency/AgencyIncidentDetailPage.tsx", import.meta.url), "utf8");
  const residentProfile = await readFile(new URL("../src/pages/agency/AgencyResidentProfilePage.tsx", import.meta.url), "utf8");

  assert.match(incidentDetail, /getIncident/);
  assert.match(incidentDetail, /listIncidentTimeline/);
  assert.match(incidentDetail, /getCareRecipient/);
  assert.match(residentProfile, /getCareRecipient/);
  assert.match(residentProfile, /listIncidents/);
  assert.match(residentProfile, /useAgencySupervision/);
  assert.doesNotMatch(incidentDetail, /@\/mocks\//);
  assert.doesNotMatch(residentProfile, /@\/mocks\//);
});

test("Family History uses only family-safe shifts and timeline", async () => {
  const history = await readFile(new URL("../src/pages/family/FamilyHistoryPage.tsx", import.meta.url), "utf8");

  assert.match(history, /listMyCareRecipients/);
  assert.match(history, /listFamilyShifts/);
  assert.match(history, /getFamilyTimeline/);
  assert.doesNotMatch(history, /DemoStore|@\/mocks\//);
  assert.match(history, /status === "completed"/);
});

test("Family Today never invents a wellbeing update", async () => {
  const today = await readFile(new URL("../src/pages/family/FamilyTodayPage.tsx", import.meta.url), "utf8");

  assert.doesNotMatch(today, /Buenos días, Ana|está bien hoy/);
  assert.match(today, /getFamilyTimeline/);
  assert.match(today, /Todavía no hay actualizaciones hoy/);
  assert.match(today, /lastEntry\.title/);
});

test("Administration Workers uses real organization workers and credential summaries", async () => {
  const workers = await readFile(new URL("../src/pages/agency/AgencySupportPages.tsx", import.meta.url), "utf8");
  const shiftsApi = await readFile(new URL("../src/api/shifts.ts", import.meta.url), "utf8");

  assert.match(workers, /listWorkers/);
  assert.match(workers, /getWorkerProfile/);
  assert.match(workers, /credentialsSummary/);
  assert.doesNotMatch(workers, /DemoStore|useWorkers|available/);
  assert.match(shiftsApi, /\/workers\/\$\{membershipId\}/);
});

test("Phase 5 assignment response is real and blocks care until accepted", async () => {
  const api = await readFile(new URL("../src/api/shifts.ts", import.meta.url), "utf8");
  const caregiver = await readFile(new URL("../src/pages/caregiver/CaregiverShiftDetailPage.tsx", import.meta.url), "utf8");
  const agency = await readFile(new URL("../src/pages/agency/AgencyShiftsPage.tsx", import.meta.url), "utf8");

  assert.match(api, /respondToAssignment/);
  assert.match(api, /\/me\/shifts\/\$\{shiftId\}\/respond/);
  assert.match(caregiver, /¿Puedes cubrir este turno\?/);
  assert.match(caregiver, /assignmentAccepted/);
  assert.match(caregiver, /respond\("accepted"\)/);
  assert.match(caregiver, /respond\("rejected"\)/);
  // La etiqueta vive en la regla compartida de cobertura (features/agency/shiftCoverage.ts).
  const coverage = await readFile(new URL("../src/features/agency/shiftCoverage.ts", import.meta.url), "utf8");
  assert.match(agency, /shiftCoverageLabel\(state, row\)/);
  assert.match(coverage, /awaiting: "Esperando respuesta"/);
  assert.match(agency, /response_status === "accepted"/);
});

test("Administration keeps expired shifts out of the operational list", async () => {
  const agency = await readFile(new URL("../src/pages/agency/AgencyShiftsPage.tsx", import.meta.url), "utf8");

  assert.match(agency, /isOperationalShift/);
  assert.match(agency, /shift\.status === "completed" \|\| shift\.status === "cancelled"/);
  assert.match(agency, /shift\.status === "in_progress"/);
  assert.match(agency, /new Date\(shift\.scheduled_end\)\.getTime\(\) > now\.getTime\(\)/);
  assert.match(agency, /shiftRows\.filter\(\(shift\) => isOperationalShift\(shift\)\)/);
  assert.match(agency, /No hay turnos activos/);
});

test("Phase 5.4 notifications open real destinations and preserve read navigation context", async () => {
  const bell = await readFile(new URL("../src/features/notifications/NotificationBell.tsx", import.meta.url), "utf8");
  const hook = await readFile(new URL("../src/features/notifications/useNotifications.ts", import.meta.url), "utf8");
  const messaging = await readFile(new URL("../src/features/messaging/ConversationUI.tsx", import.meta.url), "utf8");

  assert.match(bell, /\/agency\/shifts\/\$\{shiftId\}/);
  assert.match(bell, /\/caregiver\/shifts\/\$\{shiftId\}/);
  assert.match(bell, /messages\?thread=\$\{entityId\}/);
  assert.match(bell, /\/family\/activity/);
  assert.match(hook, /\{ \.\.\.item, readAt: updated\.readAt \}/);
  assert.match(messaging, /requestedThreadId/);
});

test("Phase 5.4 Admin can inspect responses, safely cancel, and open compact worker profiles", async () => {
  const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const api = await readFile(new URL("../src/api/shifts.ts", import.meta.url), "utf8");
  const shift = await readFile(new URL("../src/pages/agency/AgencyShiftDetailPage.tsx", import.meta.url), "utf8");
  const workers = await readFile(new URL("../src/pages/agency/AgencySupportPages.tsx", import.meta.url), "utf8");
  const workerProfile = await readFile(new URL("../src/pages/agency/AgencyWorkerProfilePage.tsx", import.meta.url), "utf8");
  const layout = await readFile(new URL("../src/layouts/AgencyLayout.tsx", import.meta.url), "utf8");

  assert.match(app, /path="shifts\/:shiftId" element={<AgencyShiftDetailPage/);
  assert.match(app, /path="workers\/:membershipId" element={<AgencyWorkerProfilePage/);
  assert.match(api, /\/shifts\/\$\{shiftId\}\/cancel/);
  assert.match(shift, /Sin motivo indicado/);
  assert.match(shift, /status === "unassigned" \|\| shift\.status === "confirmed"/);
  assert.match(shift, /Sí, cancelar turno/);
  assert.match(workers, /\/agency\/workers\/\$\{worker\.id\}/);
  assert.match(workerProfile, /Información laboral/);
  assert.match(layout, /k: "overview"/); assert.equal(shellEs("agency.items.overview"), "Resumen");
  assert.match(layout, /activeOrganization\?\.name/);
  assert.doesNotMatch(layout, /Residencial Los Almendros|Rafael Vega/);
});

test("Phase 5.5 Administration compliance uses real eligibility and credential contracts", async () => {
  const complianceApi = await readFile(new URL("../src/api/compliance.ts", import.meta.url), "utf8");
  const page = await readFile(new URL("../src/pages/agency/AgencySupportPages.tsx", import.meta.url), "utf8");

  assert.match(complianceApi, /\/workers\/\$\{membershipId\}\/compliance/);
  assert.match(page, /getWorkerCompliance/);
  assert.match(page, /getWorkerProfile/);
  assert.match(page, /aria-expanded/);
  assert.match(page, /Requieren atención/);
  assert.match(page, /ORGANIZATION_REVIEW_MISSING/);
  assert.doesNotMatch(page, /DemoStore|@\/mocks\//);
});

test("Phase 5.6 Administration manages real residents and workforce without deleting history", async () => {
  const rosterApi = await readFile(new URL("../src/api/roster.ts", import.meta.url), "utf8");
  const pages = await readFile(new URL("../src/pages/agency/AgencySupportPages.tsx", import.meta.url), "utf8");
  const residentProfile = await readFile(new URL("../src/pages/agency/AgencyResidentProfilePage.tsx", import.meta.url), "utf8");
  const workerProfile = await readFile(new URL("../src/pages/agency/AgencyWorkerProfilePage.tsx", import.meta.url), "utf8");
  const shifts = await readFile(new URL("../src/pages/agency/AgencyShiftsPage.tsx", import.meta.url), "utf8");

  assert.match(rosterApi, /createCareRecipient/);
  assert.match(rosterApi, /updateCareRecipient/);
  assert.match(rosterApi, /createWorker/);
  assert.match(rosterApi, /updateWorker/);
  assert.match(pages, /Añadir residente/);
  assert.match(pages, /Añadir personal/);
  assert.match(residentProfile, /status: nextStatus/);
  assert.match(workerProfile, /endedAt: active \? null/);
  assert.match(shifts, /recipientRows\.filter\(\(recipient\) => recipient\.status === "active"\)/);
  assert.doesNotMatch(rosterApi, /DemoStore|@\/mocks\//);
});

test("Phase 5.7 uses real, single-use access invitation contracts", async () => {
  const api = await readFile(new URL("../src/api/accessInvitations.ts", import.meta.url), "utf8");
  const panel = await readFile(new URL("../src/pages/agency/AccessInvitationPanel.tsx", import.meta.url), "utf8");
  const activation = await readFile(new URL("../src/pages/ActivateInvitationPage.tsx", import.meta.url), "utf8");
  const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");

  assert.match(api, /\/access-invitations\/activate/);
  assert.match(api, /\/access-invitations\/accept/);
  assert.match(panel, /Crear invitación/);
  // DUET-B-025: «Reenviar» issues a new link that the server sends only to the invited address.
  assert.match(panel, /Reenviar/);
  assert.match(panel, /Revocar/);
  assert.match(panel, /Desactivar acceso/);
  // DUET-B-025: the panel no longer builds the link; the server's email links to /activate#token=… (same page below).
  assert.ok(!/window\.location\.origin/.test(panel));
  assert.match(activation, /new URLSearchParams\(window\.location\.hash\.slice\(1\)\)/);
  assert.match(activation, /minLength=\{12\}/);
  assert.match(app, /path="\/activate" element={<ActivateInvitationPage/);
  assert.doesNotMatch(api, /DemoStore|@\/mocks\//);
});

test("Phase 5.10 separates active membership from work eligibility", async () => {
  const shifts = await readFile(new URL("../src/pages/agency/AgencyShiftsPage.tsx", import.meta.url), "utf8");
  const workerProfile = await readFile(new URL("../src/pages/agency/AgencyWorkerProfilePage.tsx", import.meta.url), "utf8");
  const compliance = await readFile(new URL("../src/pages/agency/AgencySupportPages.tsx", import.meta.url), "utf8");

  assert.match(shifts, /getWorkerCompliance/);
  assert.match(shifts, /disabled=\{reason !== null\}/);
  assert.match(shifts, /No hay personal apto/);
  assert.match(workerProfile, /Membresía activa/);
  assert.match(workerProfile, /Apto para trabajar/);
  assert.match(workerProfile, /solo podrá recibir asignaciones e iniciar turnos cuando cumpla/);
  assert.match(compliance, /"Apto" : "No apto"/);
  assert.match(compliance, /CREDENTIAL_REVOKED/);
});

test("Phase 6 synchronizes truthful shift state across Admin and Family", async () => {
  const supervision = await readFile(new URL("../src/features/agency/useAgencySupervision.ts", import.meta.url), "utf8");
  const shiftDetail = await readFile(new URL("../src/pages/agency/AgencyShiftDetailPage.tsx", import.meta.url), "utf8");
  const familyToday = await readFile(new URL("../src/pages/family/FamilyTodayPage.tsx", import.meta.url), "utf8");
  const bell = await readFile(new URL("../src/features/notifications/NotificationBell.tsx", import.meta.url), "utf8");
  const notifications = await readFile(new URL("../src/api/notifications.ts", import.meta.url), "utf8");

  assert.match(supervision, /assignments\.find\(\(assignment\) => assignment\.response_status === "accepted"\)/);
  assert.match(supervision, /assignments\.find\(\(assignment\) => assignment\.response_status === "pending"\)/);
  assert.match(supervision, /setInterval\(\(\) => void reload\(\), 30_000\)/);
  assert.match(shiftDetail, /setInterval\(\(\) => void load\(\), 30_000\)/);
  // Fotos E3 (31-oct-2026): «Hoy» sigue actualizándose cada 30 s, ahora con el hook común
  // (10 s solo con el visor de fotos abierto, nada con la app oculta, en seguida al volver).
  const familyRefresh = await readFile(new URL("../src/features/activityPhotos/familyRefresh.ts", import.meta.url), "utf8");
  assert.match(familyToday, /useFamilyRefresh\(load\);/);
  assert.match(familyRefresh, /export const PAGE_REFRESH_MS = 30_000;/);
  assert.doesNotMatch(familyToday, /shifts\.find\(\(item\) => item\.status !== "cancelled"\)/);
  assert.match(notifications, /SHIFT_STARTED/);
  assert.match(notifications, /SHIFT_COMPLETED/);
  assert.match(bell, /type === "SHIFT_STARTED" \|\| type === "SHIFT_COMPLETED"/);
  assert.match(bell, /portal === "family" \? "\/family" : `\/agency\/shifts\/\$\{shiftId\}`/);
});
