// 182 (hogares): con HOGAR_PONCHES, «Mis residentes» y las actividades requieren la sesión de asistencia abierta.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const page = read("src/pages/caregiver/CaregiverResidentsPage.tsx");
const queue = read("src/features/caregiver/careEventQueue.ts");
const es = JSON.parse(read("src/i18n/locales/es/residential.json"));
const en = JSON.parse(read("src/i18n/locales/en/residential.json"));

test("sin sesión abierta (con ponches) la lista vacía lleva a «Ponchar»; sin ponches, el mensaje de siempre", () => {
  assert.match(page, /const punches = useOrgFeature\("HOGAR_PONCHES"\);/);
  assert.match(page, /punches \? \([\s\S]*data-testid="residents-need-session"[\s\S]*navigate\("\/caregiver\/ponchar"\)[\s\S]*\) : <EmptyState title=\{t\("assignments\.mine\.emptyTitle"\)\}/);
  for (const cat of [es, en]) {
    assert.ok(cat.assignments.mine.sessionTitle && cat.assignments.mine.sessionDetail);
    assert.ok(cat.activities.errors.sessionClosed);
  }
});

test("si el backend responde ATTENDANCE_SESSION_REQUIRED, se explica, se cierra el registro y se recarga la lista (el backend decide)", () => {
  assert.match(page, /if \(code === "ATTENDANCE_SESSION_REQUIRED"\) \{ toast\.show\(t\("activities\.errors\.sessionClosed"\), "danger"\); onSessionClosed\(\); return; \}/);
  assert.match(page, /onSessionClosed=\{\(\) => \{ setRecording\(null\); void load\(\); \}\}/);
  assert.match(queue, /apiError\?\.code === "ATTENDANCE_SESSION_REQUIRED"/);
});

test("la alerta de control de la 182 tiene su texto en ambos idiomas", () => {
  for (const cat of [es, en]) assert.ok(cat.attendance.alerts.kind.activity_after_punch_out);
});

test("portal administrativo: cada tipo de alerta del backend (incluida la 182) tiene texto en español e inglés y la pestaña lo muestra por su tipo", () => {
  const api = read("src/api/residentialAttendance.ts");
  const page = read("src/pages/agency/residential/ResidentialAttendancePage.tsx");
  const kinds = JSON.parse(api.match(/ATTENDANCE_ALERT_KINDS = (\[[^\]]+\])/)[1]);
  assert.ok(kinds.includes("activity_after_punch_out"));
  for (const cat of [es, en]) for (const k of kinds) assert.ok(cat.attendance.alerts.kind[k], k);
  assert.deepEqual(Object.keys(es.attendance.alerts.kind).sort(), [...kinds].sort());
  assert.deepEqual(Object.keys(en.attendance.alerts.kind).sort(), [...kinds].sort());
  assert.match(page, /\{t\(`attendance\.alerts\.kind\.\$\{a\.kind\}`\)\}/);
});
