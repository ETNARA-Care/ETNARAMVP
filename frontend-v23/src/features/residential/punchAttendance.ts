import { attendanceApi, type WeekRow } from "@/api/residentialAttendance";
import { hasOrgFeature } from "@/auth/orgFeatures";
import type { PunchAttendanceState } from "@/features/agency/shiftCoverage";
import { isResidentialOrganization } from "./modality";

/**
 * Hogares con HOGAR_PONCHES: la asistencia de un turno del establecimiento sale de los ponches (la misma «Asistencia
 * semanal» de la pantalla Asistencia, 173–175), no del registro de llegada de las agencias. Inicio y Turnos la usan para
 * mostrar quién está presente. Los turnos tradicionales (de un residente) conservan la llegada de siempre, y agencias e
 * independientes nunca pasan por aquí.
 */
export function usesPunchAttendance(organization: { type?: string | null; features?: readonly string[] | null } | null | undefined): boolean {
  return isResidentialOrganization(organization) && hasOrgFeature(organization?.features, "HOGAR_PONCHES");
}

/** Turno del establecimiento (calendario del hogar, 172): es el que la Asistencia semanal cubre. */
export function isPunchShift(shift: { establishment_name?: string | null }): boolean {
  return Boolean(shift.establishment_name);
}

export interface PunchShiftState { present: boolean; firstInAt: string | null; lastOutAt: string | null }
/** null = la Asistencia semanal no respondió: no se sabe quién ponchó. */
export type PunchAttendance = Record<string, PunchShiftState> | null;

/** Lunes (AAAA-MM-DD) de la semana de `date` en la hora de Puerto Rico, que es como el backend define la semana. */
export function puertoRicoWeekStart(date: Date): string {
  const local = new Date(date.toLocaleString("en-US", { timeZone: "America/Puerto_Rico" }));
  const monday = new Date(local.getFullYear(), local.getMonth(), local.getDate() - ((local.getDay() + 6) % 7));
  return `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`;
}

/** Une las filas (turno × persona) de la Asistencia semanal en un estado por turno. */
export function mergeWeekRows(rows: WeekRow[]): Record<string, PunchShiftState> {
  const out: Record<string, PunchShiftState> = {};
  for (const row of rows) {
    const prev = out[row.shiftId] ?? { present: false, firstInAt: null, lastOutAt: null };
    out[row.shiftId] = {
      present: prev.present || row.openSession,
      firstInAt: [prev.firstInAt, row.firstInAt].filter(Boolean).sort()[0] ?? null,
      lastOutAt: [prev.lastOutAt, row.lastOutAt].filter(Boolean).sort().at(-1) ?? null,
    };
  }
  return out;
}

/**
 * Asistencia por ponches de la semana actual y de la anterior (turnos de noche que cruzan el lunes) de cada
 * establecimiento. Solo lectura. Si cualquier consulta falla devuelve null («Asistencia no disponible»), nunca un
 * resultado parcial que haría parecer que alguien no ponchó.
 */
export async function loadPunchAttendance(organizationId: string, token: string, now = new Date()): Promise<PunchAttendance> {
  try {
    const { establishments } = await attendanceApi.establishments(organizationId, token);
    const weeks = [puertoRicoWeekStart(new Date(now.getTime() - 7 * 86_400_000)), puertoRicoWeekStart(now)];
    const results = await Promise.all(establishments.flatMap((e) => weeks.map((w) =>
      attendanceApi.week(organizationId, e.id, w, token).then((r) => r.week.rows))));
    return mergeWeekRows(results.flat());
  } catch {
    return null;
  }
}

/** Estado de asistencia por ponches de un turno, o undefined si el turno no es del establecimiento (tradicional). */
export function punchStateOf(shift: { id: string; establishment_name?: string | null }, attendance: PunchAttendance): PunchAttendanceState | undefined {
  if (!isPunchShift(shift)) return undefined;
  if (attendance === null) return "unavailable";
  const state = attendance[shift.id];
  if (state?.present) return "present";
  if (state?.firstInAt && state.lastOutAt) return "punched_out";
  return "none";
}

/**
 * Añade al turno su asistencia por ponches (solo turnos del establecimiento y solo con el modo encendido). No cambia
 * el estado del turno: la salida ponchada no lo completa.
 */
export function withPunchAttendance<T extends { id: string; establishment_name?: string | null }>(shift: T, enabled: boolean, attendance: PunchAttendance): T & { attendance?: PunchAttendanceState } {
  if (!enabled) return shift;
  const state = punchStateOf(shift, attendance);
  return state ? { ...shift, attendance: state } : shift;
}
