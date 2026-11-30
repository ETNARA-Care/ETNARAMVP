// 185 (hogares): «Reportar incidente» desde «Mis residentes» con el formulario existente del cuidador.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const page = read("src/pages/caregiver/CaregiverResidentsPage.tsx");
const shift = read("src/pages/caregiver/CaregiverShiftDetailPage.tsx");
const sheet = read("src/features/incidents/IncidentReportSheet.tsx");
const es = JSON.parse(read("src/i18n/locales/es/residential.json"));
const en = JSON.parse(read("src/i18n/locales/en/residential.json"));

test("el formulario de siempre (severidad, qué ocurrió, acciones) es un componente compartido; la ficha de turno de agencias lo usa igual", () => {
  for (const s of ["<option>Leve</option>", "<option>Moderado</option>", "<option>Grave</option>", "<option>Crítico</option>", 'label="¿Qué ocurrió?"', 'label="Acciones tomadas (opcional)"', '"Incidente reportado correctamente."'])
    assert.ok(sheet.includes(s), s);
  assert.match(sheet, /await createIncident\(organizationId, \{\n\s+careRecipientId,/);
  assert.match(shift, /<IncidentReportSheet open=\{incidentOpen\} onClose=\{\(\) => setIncidentOpen\(false\)\} organizationId=\{organizationId\}\n\s+careRecipientId=\{shift\?\.care_recipient_id\} errorMessage=\{\(requestError\) => actionError\(requestError, independent\)\} onBusyChange=\{setSaving\} \/>/);
  assert.doesNotMatch(shift, /async function saveIncident/);
});

test("«Mis residentes»: botón por residente; sin sesión se explica y recarga la lista; el backend decide", () => {
  assert.match(page, /<Button size="sm" variant="danger" onClick=\{\(\) => organizationId && setReporting\(\{ organizationId, resident: r \}\)\}>\{t\("incidents\.report"\)\}<\/Button>/);
  assert.match(page, /careRecipientId=\{reporting\?\.resident\.careRecipientId\}/);
  assert.match(page, /if \(code === "ATTENDANCE_SESSION_REQUIRED"\) \{ setReporting\(null\); void load\(\); return t\("incidents\.sessionClosed"\); \}/);
  for (const cat of [es, en]) for (const k of ["report", "sessionClosed", "notAssigned", "failed"]) assert.ok(cat.incidents[k], k);
});
