import type { ShiftStatus } from "@/api/shifts";

/**
 * Una sola regla de cobertura para todo el portal de agencia, igual a la del
 * Centro operacional (backend operations.service):
 *  - cubierto = el cuidador ACEPTÓ (o ya registró llegada / terminó)
 *  - asignado pero sin respuesta = esperando respuesta (no está cubierto)
 *  - aceptado, pasaron 15 min del inicio y no hay llegada = sin llegada
 */
export type CoverageState = "cancelled" | "completed" | "in_progress" | "late" | "covered" | "awaiting" | "open"
  // Solo turnos del establecimiento de un hogar con ponches (features/residential/punchAttendance):
  | "punched_out" | "attendance_unavailable";

/**
 * Asistencia por ponches de un turno del establecimiento de un hogar con HOGAR_PONCHES (sin valor = turno tradicional:
 * se usa la llegada de siempre). «punched_out» es la salida ponchada, no el fin del turno: el turno no se completa por eso.
 */
export type PunchAttendanceState = "present" | "punched_out" | "none" | "unavailable";

export interface CoverageInput {
  status: ShiftStatus;
  scheduled_start: string;
  scheduled_end: string;
  assignmentResponse?: "pending" | "accepted" | null;
  attendance?: PunchAttendanceState;
}

export const LATE_AFTER_MS = 15 * 60_000;

export function coverageOf(shift: CoverageInput, now: number = Date.now()): CoverageState {
  if (shift.status === "cancelled") return "cancelled";
  if (shift.status === "completed") return "completed";
  if (shift.attendance === "present") return "in_progress";
  if (shift.attendance === "punched_out") return "punched_out";
  if (shift.status === "in_progress") return "in_progress";
  if (shift.assignmentResponse === "accepted") {
    const start = new Date(shift.scheduled_start).getTime();
    const end = new Date(shift.scheduled_end).getTime();
    const overdue = now > start + LATE_AFTER_MS && now < end;
    // Sin datos de asistencia no se afirma que nadie ponchó.
    if (overdue && shift.attendance === "unavailable") return "attendance_unavailable";
    return overdue ? "late" : "covered";
  }
  if (shift.assignmentResponse === "pending") return "awaiting";
  return "open";
}

/** Cuenta como cubierto solo lo confirmado: aceptado, en curso o terminado. */
export function isConfirmed(state: CoverageState): boolean {
  return state === "covered" || state === "late" || state === "in_progress" || state === "completed"
    || state === "punched_out" || state === "attendance_unavailable";
}

export interface CoverageSummary {
  total: number;
  confirmed: number;
  awaiting: number;
  open: number;
  late: number;
  /** Turnos del establecimiento con ponches: sin ponche de entrada pasada la tolerancia. */
  noPunch: number;
  unavailable: number;
}

export function summarizeCoverage(shifts: CoverageInput[], now: number = Date.now()): CoverageSummary {
  const rows = shifts.map((shift) => ({ state: coverageOf(shift, now), punch: Boolean(shift.attendance) })).filter((r) => r.state !== "cancelled");
  const states = rows.map((r) => r.state);
  return {
    total: states.length,
    confirmed: states.filter(isConfirmed).length,
    awaiting: states.filter((state) => state === "awaiting").length,
    open: states.filter((state) => state === "open").length,
    late: rows.filter((r) => r.state === "late" && !r.punch).length,
    noPunch: rows.filter((r) => r.state === "late" && r.punch).length,
    unavailable: states.filter((state) => state === "attendance_unavailable").length,
  };
}

/** "1 esperando respuesta · 1 sin cuidador · 1 sin llegada", o null si todo está bien. */
export function coverageProblems(summary: CoverageSummary): string | null {
  const parts = [
    summary.open ? `${summary.open} sin cuidador` : "",
    summary.awaiting ? `${summary.awaiting} esperando respuesta` : "",
    summary.late ? `${summary.late} sin llegada` : "",
    summary.noPunch ? `${summary.noPunch} sin ponche de entrada` : "",
    summary.unavailable ? `asistencia no disponible (${summary.unavailable})` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

export const coverageLabel: Record<CoverageState, string> = {
  cancelled: "Cancelado",
  completed: "Completado",
  in_progress: "En curso",
  late: "Sin llegada",
  covered: "Confirmado",
  awaiting: "Esperando respuesta",
  open: "Sin cuidador",
  punched_out: "Salida ponchada",
  attendance_unavailable: "Asistencia no disponible",
};

/** Turnos del establecimiento con ponches: la asistencia es el ponche, no la llegada de las agencias. */
const punchCoverageLabel: Record<CoverageState, string> = {
  ...coverageLabel,
  in_progress: "Presente",
  late: "Sin ponche de entrada",
};

/** Etiqueta del turno: la de ponches solo si el turno tiene asistencia por ponches; si no, la de siempre. */
export function shiftCoverageLabel(state: CoverageState, shift: { attendance?: PunchAttendanceState }): string {
  return (shift.attendance ? punchCoverageLabel : coverageLabel)[state];
}

export const coverageTone: Record<CoverageState, "neutral" | "accent" | "success" | "warning" | "danger"> = {
  cancelled: "neutral",
  completed: "neutral",
  in_progress: "accent",
  late: "danger",
  covered: "success",
  awaiting: "warning",
  open: "danger",
  punched_out: "neutral",
  attendance_unavailable: "warning",
};
