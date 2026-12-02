import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// 1-dic · Auditoría funcional: en un hogar con ponches, «Inicio» y «Turnos» mostraban «sin llegada» y «0 trabajando
// ahora» aunque el personal había ponchado, porque usaban la llegada de las agencias. Ahora usan la asistencia por
// ponches (la misma «Asistencia semanal» de la pantalla Asistencia). Agencias e independientes: sin cambios.
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const helper = read("src/features/residential/punchAttendance.ts");
const coverage = read("src/features/agency/shiftCoverage.ts");
const supervision = read("src/features/agency/useAgencySupervision.ts");
const board = read("src/pages/agency/overview/ShiftBoard.tsx");
const briefing = read("src/pages/agency/overview/Briefing.tsx");
const overview = read("src/pages/agency/AgencyOverviewPage.tsx");
const shiftsPage = read("src/pages/agency/AgencyShiftsPage.tsx");

test("solo hogares con HOGAR_PONCHES usan la asistencia por ponches", () => {
  assert.match(helper, /return isResidentialOrganization\(organization\) && hasOrgFeature\(organization\?\.features, "HOGAR_PONCHES"\);/);
});

test("reutiliza la Asistencia semanal existente (semana actual y anterior) y nunca rompe la pantalla", () => {
  assert.match(helper, /attendanceApi\.establishments\(organizationId, token\)/);
  assert.match(helper, /attendanceApi\.week\(organizationId, e\.id, w, token\)\.then\(\(r\) => r\.week\.rows\)\.catch\(\(\) => \[\] as WeekRow\[\]\)/);
  assert.match(helper, /\} catch \{\n\s+return \{\};/);
  assert.doesNotMatch(helper, /apiClient\.(post|put|delete)/);
});

test("sesión abierta = presente; entrada y salida ponchadas = salida ponchada; sin ponches, sin cambios", () => {
  assert.match(helper, /if \(state\.present\) return \{ \.\.\.shift, status: "in_progress" \};/);
  assert.match(helper, /if \(state\.firstInAt && state\.lastOutAt\) return \{ \.\.\.shift, status: "completed" \};/);
  assert.match(helper, /if \(!state \|\| shift\.status === "cancelled"\) return shift;/);
});

test("las palabras cambian solo en modo ponches; las de agencias quedan iguales", () => {
  assert.match(coverage, /late: "Sin llegada",/);
  assert.match(coverage, /in_progress: "Presente",\n\s+completed: "Salida ponchada",\n\s+late: "Sin ponche de entrada",/);
  assert.match(coverage, /\$\{punchAttendance \? "sin ponche de entrada" : "sin llegada"\}/);
  assert.match(coverage, /return \(punchAttendance \? punchCoverageLabel : coverageLabel\)\[state\];/);
});

test("Inicio: los turnos del día y «trabajando ahora» salen de los ponches en hogares", () => {
  assert.match(supervision, /const punches = punchAttendance \? await loadPunchAttendance\(organizationId, token\) : null;/);
  assert.match(supervision, /\.\.\.withPunchStatus\(shift, punches\),/);
  assert.match(overview, /punchAttendance=\{supervision\.punchAttendance\}/g);
  assert.match(briefing, /coverageProblems\(coverage, punchAttendance\)/);
  assert.match(board, /coverageProblems\(coverage, punchAttendance\)/);
});

test("Inicio: un turno del establecimiento muestra su nombre, no «Sin persona asignada»", () => {
  assert.match(board, /const shiftTitle = \(s: AdminShift\) => s\.recipient \|\| s\.establishment_name \? shiftRecipientName\(s, s\.recipient\) : "Sin persona asignada";/);
  assert.equal((board.match(/\{shiftTitle\(/g) ?? []).length, 2);
});

test("Turnos: la etiqueta de cada turno usa la asistencia por ponches en hogares", () => {
  assert.match(shiftsPage, /setPunches\(punchAttendance \? await loadPunchAttendance\(organizationId, token\) : null\);/);
  assert.match(shiftsPage, /coverageOf\(\{ \.\.\.withPunchStatus\(shift, punches\),/);
  assert.match(shiftsPage, /coverageLabelFor\(state, punchAttendance\)/);
});
