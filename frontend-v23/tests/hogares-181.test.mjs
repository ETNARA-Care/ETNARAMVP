// 181 (hogares, 29-nov-2026): una sola vía de asistencia con HOGAR_PONCHES, avisos de discrepancia e indicador.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const detail = read("src/pages/caregiver/CaregiverShiftDetailPage.tsx");
const shifts = read("src/pages/agency/AgencyShiftsPage.tsx");
const queue = read("src/features/caregiver/careEventQueue.ts");
const mySchedule = read("src/pages/caregiver/CaregiverSchedulePage.tsx");
const adminSchedule = read("src/pages/agency/residential/ResidentialSchedulePage.tsx");
const scheduleApi = read("src/api/residentialSchedule.ts");
const shiftsApi = read("src/api/shifts.ts");
const es = JSON.parse(read("src/i18n/locales/es/residential.json"));
const en = JSON.parse(read("src/i18n/locales/en/residential.json"));

test("detalle del turno: en modo ponches no hay «Comenzar»; se ofrece «Ponchar» y una visita ya comenzada se puede finalizar", () => {
  assert.match(shiftsApi, /punch_mode\?: boolean/);
  assert.match(detail, /const punchMode = shift\.punch_mode === true && visitStatus === "not_started";/);
  assert.match(detail, /const canStart = !punchMode && assignmentAccepted/);
  assert.match(detail, /navigate\("\/caregiver\/ponchar"\)/);
  assert.match(detail, /data-testid="punch-mode-notice"/);
  // canFinish no depende del modo: finalizar una visita abierta antes de encender sigue disponible.
  assert.match(detail, /const canFinish = visitStatus === "in_progress";/);
  assert.match(detail, /shift\.punch_mode !== true && isOverdueUnstarted/);
});

test("«Turnos» en un hogar con ponches: solo turnos del establecimiento, y el error del servidor se explica", () => {
  assert.match(shifts, /const punchesOn = residentialHome && hasOrgFeature\(activeOrganization\?\.features, "HOGAR_PONCHES"\);/);
  assert.match(shifts, /const forEstablishment = establishmentShifts && \(punchesOn \|\| target === "establishment"\);/);
  assert.match(shifts, /\{establishmentShifts && !punchesOn && \(/);
  assert.match(shifts, /RESIDENTIAL_USE_ESTABLISHMENT_SHIFT/);
});

test("un «Comenzar» guardado sin conexión que el servidor rechaza por ponches se explica y no se reintenta", () => {
  assert.match(queue, /apiError\?\.code === "RESIDENTIAL_USE_PUNCHES"/);
});

test("indicador de asistencia en el calendario y en «Mi horario», con textos es/en", () => {
  assert.match(scheduleApi, /export type AttendanceIndicator = "in_progress" \| "finished";/);
  assert.equal((scheduleApi.match(/attendance\?: AttendanceIndicator \| null;/g) ?? []).length, 3);
  assert.match(mySchedule, /schedule\.attendance\.\$\{s!\.attendance\}/);
  assert.equal((adminSchedule.match(/data-testid="attendance-indicator"/g) ?? []).length, 2);
  for (const cat of [es, en]) {
    assert.ok(cat.schedule.attendance.in_progress && cat.schedule.attendance.finished);
    for (const k of ["late", "early_leave", "absence", "open_session", "absence_cleared"]) assert.ok(cat.attendance.alerts.kind[k], k);
    for (const k of ["title", "body", "cta"]) assert.ok(cat.attendance.punchMode[k], k);
    for (const k of ["RESIDENTIAL_USE_PUNCHES", "RESIDENTIAL_USE_ESTABLISHMENT_SHIFT"]) assert.ok(cat.attendance.errors[k], k);
  }
  assert.match(es.attendance.punchMode.body, /Si sales antes, marca tu salida igual/);
});
