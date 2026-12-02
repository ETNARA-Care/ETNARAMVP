import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// 1-dic · Auditoría funcional: en un hogar con ponches, «Inicio» y «Turnos» mostraban «sin llegada» y «0 trabajando
// ahora» aunque el personal había ponchado. Ahora los turnos del establecimiento usan la asistencia por ponches (la misma
// «Asistencia semanal» de la pantalla Asistencia). 2-dic (auditoría de GPT): si la asistencia no responde se dice
// «Asistencia no disponible»; los turnos tradicionales conservan la llegada; la salida ponchada no completa el turno.
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const ts = (await import("typescript")).default;
const load = async (path, prelude = "", strip = []) => {
  let src = read(path);
  for (const re of strip) src = src.replace(re, "");
  const js = ts.transpileModule(prelude + src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);
};
const cov = await load("src/features/agency/shiftCoverage.ts");
const pa = await load("src/features/residential/punchAttendance.ts",
  `const attendanceApi = globalThis.__attendanceApi;
   const hasOrgFeature = (f, x) => (f ?? []).includes(x);
   const isResidentialOrganization = (o) => o?.type === "RESIDENTIAL_CARE_HOME";\n`,
  [/^import .*$/gm]);

const now = Date.parse("2026-12-02T15:00:00Z");
const base = { status: "confirmed", scheduled_start: "2026-12-02T13:00:00Z", scheduled_end: "2026-12-02T21:00:00Z", assignmentResponse: "accepted" };
const est = { ...base, id: "e1", establishment_name: "Casa" };
const traditional = { ...base, id: "t1", establishment_name: null, care_recipient_id: "r1" };
const row = (shiftId, o) => ({ shiftId, firstInAt: null, lastOutAt: null, openSession: false, ...o });

test("solo hogares con HOGAR_PONCHES usan la asistencia por ponches", () => {
  assert.equal(pa.usesPunchAttendance({ type: "RESIDENTIAL_CARE_HOME", features: ["HOGAR_PONCHES"] }), true);
  assert.equal(pa.usesPunchAttendance({ type: "RESIDENTIAL_CARE_HOME", features: [] }), false);
  assert.equal(pa.usesPunchAttendance({ type: "HOME_CARE_AGENCY", features: ["HOGAR_PONCHES"] }), false);
});

test("presente, salida ponchada y sin ponche de entrada, solo en turnos del establecimiento", () => {
  const att = pa.mergeWeekRows([row("e1", { firstInAt: "2026-12-02T13:05:00Z", openSession: true })]);
  const present = pa.withPunchAttendance(est, true, att);
  assert.equal(cov.coverageOf(present, now), "in_progress");
  assert.equal(cov.shiftCoverageLabel("in_progress", present), "Presente");
  const out = pa.withPunchAttendance(est, true, pa.mergeWeekRows([row("e1", { firstInAt: "2026-12-02T13:05:00Z", lastOutAt: "2026-12-02T14:30:00Z" })]));
  assert.equal(cov.coverageOf(out, now), "punched_out");
  assert.equal(cov.shiftCoverageLabel("punched_out", out), "Salida ponchada");
  const none = pa.withPunchAttendance(est, true, {});
  assert.equal(cov.coverageOf(none, now), "late");
  assert.equal(cov.shiftCoverageLabel("late", none), "Sin ponche de entrada");
});

test("la salida ponchada no completa el turno ni cambia su estado", () => {
  const out = pa.withPunchAttendance(est, true, pa.mergeWeekRows([row("e1", { firstInAt: "a", lastOutAt: "b" })]));
  assert.equal(out.status, "confirmed");
  assert.notEqual(cov.coverageOf(out, now), "completed");
  assert.equal(cov.isConfirmed("punched_out"), true);
});

test("si la Asistencia semanal falla: «Asistencia no disponible», nunca «sin ponche de entrada»", async () => {
  globalThis.__attendanceApi = { establishments: async () => ({ establishments: [{ id: "l1" }, { id: "l2" }] }),
    week: async (_o, l) => { if (l === "l2") throw new Error("500"); return { week: { rows: [] } }; } };
  const att = await pa.loadPunchAttendance("o", "t", new Date(now));
  assert.equal(att, null);
  const shift = pa.withPunchAttendance(est, true, att);
  assert.equal(cov.coverageOf(shift, now), "attendance_unavailable");
  assert.equal(cov.shiftCoverageLabel("attendance_unavailable", shift), "Asistencia no disponible");
  const summary = cov.summarizeCoverage([shift], now);
  assert.deepEqual([summary.noPunch, summary.late, summary.unavailable], [0, 0, 1]);
  assert.equal(cov.coverageProblems(summary), "asistencia no disponible (1)");
});

test("los turnos tradicionales (de un residente) conservan la llegada de siempre", () => {
  const t = pa.withPunchAttendance(traditional, true, null);
  assert.equal(t.attendance, undefined);
  assert.equal(cov.coverageOf(t, now), "late");
  assert.equal(cov.shiftCoverageLabel("late", t), "Sin llegada");
  const summary = cov.summarizeCoverage([t, pa.withPunchAttendance(est, true, {})], now);
  assert.equal(cov.coverageProblems(summary), "1 sin llegada · 1 sin ponche de entrada");
});

test("agencias: sin modo ponches nada cambia", () => {
  const agencyShift = pa.withPunchAttendance(est, false, null);
  assert.equal(agencyShift.attendance, undefined);
  assert.equal(cov.coverageOf({ ...base, status: "in_progress" }, now), "in_progress");
  assert.equal(cov.shiftCoverageLabel("late", {}), "Sin llegada");
  assert.equal(cov.shiftCoverageLabel("in_progress", {}), "En curso");
  assert.equal(cov.coverageProblems(cov.summarizeCoverage([{ ...base }], now)), "1 sin llegada");
});

test("Inicio y Turnos aplican la misma regla", () => {
  const supervision = read("src/features/agency/useAgencySupervision.ts");
  const shiftsPage = read("src/pages/agency/AgencyShiftsPage.tsx");
  const board = read("src/pages/agency/overview/ShiftBoard.tsx");
  const workforce = read("src/pages/agency/overview/WorkforcePanel.tsx");
  const briefing = read("src/pages/agency/overview/Briefing.tsx");
  assert.match(supervision, /\.\.\.withPunchAttendance\(shift, punchAttendance, punches\),/);
  assert.match(shiftsPage, /punchAttendance \? loadPunchAttendance\(organizationId, token\) : Promise\.resolve\(null\),/);
  assert.match(shiftsPage, /shiftCoverageLabel\(state, row\)/);
  assert.match(board, /shiftCoverageLabel\(state, s\)/);
  assert.match(board, /const shiftTitle = \(s: AdminShift\) => s\.recipient \|\| s\.establishment_name \? shiftRecipientName\(s, s\.recipient\) : "Sin persona asignada";/);
  assert.match(workforce, /coverageOf\(s\) === "in_progress" && s\.caregiver/);
  assert.match(briefing, /todayShifts\.filter\(\(s\) => coverageOf\(s\) === "in_progress"\)/);
});
