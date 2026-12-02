import { attendanceApi, type WeekRow } from "@/api/residentialAttendance";
import type { ShiftStatus } from "@/api/shifts";
import { hasOrgFeature } from "@/auth/orgFeatures";
import { isResidentialOrganization } from "./modality";

/**
 * Hogares con HOGAR_PONCHES: la asistencia real de un turno sale de los ponches (la misma «Asistencia semanal» de la
 * pantalla Asistencia, 173–175), no del registro de llegada de las agencias. Inicio y Turnos usan esto para mostrar
 * quién está presente y el estado del turno. Agencias e independientes: nunca se usa.
 */
export function usesPunchAttendance(organization: { type?: string | null; features?: readonly string[] | null } | null | undefined): boolean {
  return isResidentialOrganization(organization) && hasOrgFeature(organization?.features, "HOGAR_PONCHES");
}

export interface PunchShiftState { present: boolean; firstInAt: string | null; lastOutAt: string | null }
export type PunchAttendance = Record<string, PunchShiftState>;

/** Lunes (AAAA-MM-DD) de la semana de `date` en la hora de Puerto Rico, que es como el backend define la semana. */
export function puertoRicoWeekStart(date: Date): string {
  const local = new Date(date.toLocaleString("en-US", { timeZone: "America/Puerto_Rico" }));
  const monday = new Date(local.getFullYear(), local.getMonth(), local.getDate() - ((local.getDay() + 6) % 7));
  return `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`;
}

/** Une las filas (turno × persona) de la Asistencia semanal en un estado por turno. */
export function mergeWeekRows(rows: WeekRow[]): PunchAttendance {
  const out: PunchAttendance = {};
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
 * Carga la asistencia por ponches de la semana actual y de la anterior (turnos de noche que cruzan el lunes) de cada
 * establecimiento. Es secundaria: si falla, devuelve {} y las pantallas siguen con los turnos.
 */
export async function loadPunchAttendance(organizationId: string, token: string, now = new Date()): Promise<PunchAttendance> {
  try {
    const { establishments } = await attendanceApi.establishments(organizationId, token);
    const weeks = [puertoRicoWeekStart(new Date(now.getTime() - 7 * 86_400_000)), puertoRicoWeekStart(now)];
    const results = await Promise.all(establishments.flatMap((e) => weeks.map((w) =>
      attendanceApi.week(organizationId, e.id, w, token).then((r) => r.week.rows).catch(() => [] as WeekRow[]))));
    return mergeWeekRows(results.flat());
  } catch {
    return {};
  }
}

/**
 * Estado del turno según los ponches: con una sesión abierta, «en curso» (presente); con entrada y salida ponchadas y
 * ninguna sesión abierta, «completado» (salida ponchada). Sin ponches, el turno queda como está, y la regla común de
 * cobertura lo marca «sin ponche de entrada» pasada la tolerancia.
 */
export function withPunchStatus<T extends { id: string; status: ShiftStatus }>(shift: T, attendance: PunchAttendance | null | undefined): T {
  const state = attendance?.[shift.id];
  if (!state || shift.status === "cancelled") return shift;
  if (state.present) return { ...shift, status: "in_progress" };
  if (state.firstInAt && state.lastOutAt) return { ...shift, status: "completed" };
  return shift;
}
