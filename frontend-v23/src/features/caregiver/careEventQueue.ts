import { createContext, useContext } from "react";
import type { ApiError } from "@/api/client";
import type { CareEventTypeCode, CreateCareEventInput } from "@/api/careEvents";

/**
 * Cola de registros sin señal: cuidados, llegada y salida.
 *
 * Phase 12.4 (aprobado por Rafa 2026-10-22) y C3 (auditoría 31-oct-2026): la
 * cola se guarda CIFRADA en el teléfono, en la bóveda de la cuenta que la creó
 * (offline/pendingVault), y se borra al enviarse, al descartarla ella o a los
 * 7 días. Terminar la sesión (401, vencida, revocada) ya no la borra.
 *
 * Cada registro lleva un clientEventId generado aquí y la hora real
 * (occurredAt). El backend devuelve el registro ya guardado si llega dos
 * veces, así que reintentar nunca duplica. Se envían en orden, uno a la vez:
 * llegada, cuidados y salida conservan su secuencia.
 */
export type QueueStatus = "pending" | "sending" | "failed";
export type QueuedKind = "care_event" | "check_in" | "check_out" | "en_route" | "arrival";

export interface VisitEventInput {
  clientEventId?: string;
  occurredAt?: string;
  /** Se guardó en el teléfono por falta de señal (el servidor lo marca). */
  recordedOffline?: boolean;
}

export interface QueuedCareEvent {
  clientEventId: string;
  kind: QueuedKind;
  organizationId: string;
  shiftId: string;
  typeCode?: CareEventTypeCode;
  label: string;
  input: CreateCareEventInput | VisitEventInput;
  status: QueueStatus;
  failure?: string;
  /** Cuándo se creó en el teléfono (para borrarlo a los 7 días). */
  createdAt: string;
}

export type SubmitResult = "sent" | "queued";

export interface CareEventQueueState {
  items: QueuedCareEvent[];
  /** Sube cada vez que un registro pendiente llega al servidor. */
  deliveredVersion: number;
  /** La cola se guarda cifrada en el teléfono (sesión de cuidador/a). */
  persisted: boolean;
  submit: (args: { organizationId: string; shiftId: string; label: string; input: Omit<CreateCareEventInput, "clientEventId" | "occurredAt"> }) => Promise<SubmitResult>;
  /** Como submit; eventId llega cuando el registro se guardó en el servidor en el momento (para adjuntar una foto). */
  submitWithEventId: (args: { organizationId: string; shiftId: string; label: string; input: Omit<CreateCareEventInput, "clientEventId" | "occurredAt"> }) => Promise<{ outcome: SubmitResult; eventId?: string }>;
  checkIn: (organizationId: string, shiftId: string) => Promise<SubmitResult>;
  checkOut: (organizationId: string, shiftId: string) => Promise<SubmitResult>;
  /** Gate 7 «Voy en camino» and «Llegué» (sin lectura de ubicación cuando no hay señal). */
  enRoute: (organizationId: string, shiftId: string) => Promise<SubmitResult>;
  arrive: (organizationId: string, shiftId: string) => Promise<SubmitResult>;
  retryNow: () => void;
  discard: (clientEventId: string) => void;
  /** La sesión terminó (401) con registros guardados: se conservan hasta que ella vuelva a entrar. */
  sessionEnded: boolean;
  /** Descarta todos los registros de esta cuenta (confirmado por ella): se borran con su llave. */
  discardAll: () => Promise<void>;
  /** Cierra la sesión local conservando los registros y lleva a la entrada. */
  signInAgain: () => void;
}

export const CareEventQueueContext = createContext<CareEventQueueState>({
  items: [],
  deliveredVersion: 0,
  persisted: false,
  submit: async () => "sent",
  submitWithEventId: async () => ({ outcome: "sent" }),
  checkIn: async () => "sent",
  checkOut: async () => "sent",
  enRoute: async () => "sent",
  arrive: async () => "sent",
  retryNow: () => {},
  discard: () => {},
  sessionEnded: false,
  discardAll: async () => {},
  signInAgain: () => {},
});

export function useCareEventQueue(): CareEventQueueState {
  return useContext(CareEventQueueContext);
}

/** Sin conexión: el request nunca llegó o no volvió. Se reintenta. */
export function isConnectivityError(error: unknown): boolean {
  const apiError = error as ApiError;
  return apiError?.status === 0 || apiError?.isNetworkError === true;
}

/** Mensaje para un registro que el servidor rechazó al reintentar. */
export function failureMessage(error: unknown): string {
  const apiError = error as ApiError;
  if (apiError?.code === "ALREADY_CHECKED_IN") return "El turno ya tenía una llegada registrada.";
  if (apiError?.code === "NO_ACTIVE_CHECK_IN") return "No había una llegada activa para esta salida.";
  if (apiError?.code === "ASSIGNMENT_NOT_ACCEPTED") return "El turno no estaba aceptado.";
  if (apiError?.code === "SHIFT_CANCELLED" || apiError?.code === "JOURNEY_SHIFT_NOT_ACTIVE") return "El turno fue cancelado.";
  if (apiError?.code === "JOURNEY_ASSIGNMENT_NOT_ACCEPTED") return "El turno ya no estaba aceptado.";
  if (apiError?.code === "JOURNEY_ALREADY_ARRIVED" || apiError?.code === "ALREADY_ARRIVED") return "La llegada ya estaba registrada.";
  if (apiError?.code === "JOURNEY_OUTSIDE_WINDOW" || apiError?.code === "ARRIVAL_OUTSIDE_WINDOW" || apiError?.code === "JOURNEY_TIME_INVALID")
    return "Llegó demasiado tarde para el horario del turno.";
  if (apiError?.code === "NOT_FOUND") return "El turno fue cancelado, se asignó a otra persona o ya terminó.";
  if (apiError?.code === "NO_ACTIVE_VISIT" || apiError?.status === 404) return "El turno ya terminó y no se pudo enviar.";
  if (apiError?.code === "OCCURRED_AT_OUT_OF_RANGE") return "La hora del registro quedó fuera del turno.";
  if (apiError?.code === "CHECK_IN_OUTSIDE_WINDOW") return "El turno ya había terminado; no se pudo registrar el inicio.";
  if (apiError?.code === "RESIDENTIAL_USE_PUNCHES") return "En este hogar la entrada se registra en «Ponchar»; este inicio no se envió.";
  if (apiError?.code === "NO_APPLICABLE_REQUIREMENT_SET") return "Tu agencia todavía no configuró los requisitos de tu puesto; no se pudo registrar el inicio.";
  if (apiError?.code === "ATTENDANCE_SESSION_REQUIRED") return "Tu entrada no estaba ponchada a esa hora; la actividad no se envió.";
  if (apiError?.code === "CLIENT_EVENT_ID_CONFLICT") return "El registro no coincide con uno ya guardado.";
  return "No se pudo enviar.";
}

/** «En camino» / «Llegué» guardados en el teléfono que aún esperan señal. */
export function queuedJourneyState(items: QueuedCareEvent[], shiftId: string): { enRoute: boolean; arrived: boolean } {
  const mine = items.filter((item) => item.shiftId === shiftId && item.status !== "failed");
  return { enRoute: mine.some((item) => item.kind === "en_route"), arrived: mine.some((item) => item.kind === "arrival") };
}

/** Estado de la visita según lo que aún espera en la cola del teléfono. */
export function queuedVisitState(items: QueuedCareEvent[], shiftId: string): "checked_in" | "checked_out" | null {
  let state: "checked_in" | "checked_out" | null = null;
  for (const item of items) {
    if (item.shiftId !== shiftId || item.status === "failed") continue;
    if (item.kind === "check_in") state = "checked_in";
    if (item.kind === "check_out") state = "checked_out";
  }
  return state;
}
