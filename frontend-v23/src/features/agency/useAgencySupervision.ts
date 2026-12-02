import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { getToken } from "@/auth/token";
import { listRecipientCareEvents, type CareEvent } from "@/api/careEvents";
import {
  listAssignments,
  listCareRecipients,
  listShifts,
  listWorkers,
  type CareRecipient,
  type Shift,
  type WorkerMembership,
} from "@/api/shifts";
import { loadPunchAttendance, usesPunchAttendance, withPunchAttendance } from "@/features/residential/punchAttendance";
import type { PunchAttendanceState } from "@/features/agency/shiftCoverage";

export interface AdminShift extends Shift {
  recipient?: CareRecipient;
  caregiver?: WorkerMembership;
  /** Respuesta de el cuidador asignado: solo "accepted" cuenta como cubierto. */
  assignmentResponse?: "pending" | "accepted" | null;
  /** Hogar con ponches, turno del establecimiento: asistencia por ponches (sin valor = turno tradicional). */
  attendance?: PunchAttendanceState;
}

export interface AdminCareEvent extends CareEvent {
  recipient?: CareRecipient;
  caregiver?: WorkerMembership;
}

interface AgencySupervisionState {
  loading: boolean;
  error: boolean;
  recipients: CareRecipient[];
 workers: WorkerMembership[];
  shifts: AdminShift[];
  events: AdminCareEvent[];
  /** Hogar con HOGAR_PONCHES: el estado de los turnos sale de los ponches (presente / salida ponchada). */
  punchAttendance: boolean;
  reload: () => Promise<void>;
}

export function isToday(value: string): boolean {
  const date = new Date(value);
  const today = new Date();
  return date.getFullYear() === today.getFullYear()
    && date.getMonth() === today.getMonth()
    && date.getDate() === today.getDate();
}

export function useAgencySupervision(): AgencySupervisionState {
  const { activeOrganization } = useAuth();
  const organizationId = activeOrganization?.id;
  const punchAttendance = usesPunchAttendance(activeOrganization);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [recipients, setRecipients] = useState<CareRecipient[]>([]);
 const [workers, setWorkers] = useState<WorkerMembership[]>([]);
  const [shifts, setShifts] = useState<AdminShift[]>([]);
  const [events, setEvents] = useState<AdminCareEvent[]>([]);

  const reload = useCallback(async () => {
    const token = getToken();
    if (!organizationId || !token) return;
    setError(false);
    try {
      const [recipientRows, workerRows, shiftRows] = await Promise.all([
        listCareRecipients(organizationId, token),
        listWorkers(organizationId, token),
        listShifts(organizationId, token),
      ]);
      const [assignmentRows, recipientEventRows] = await Promise.all([
        Promise.all(shiftRows.map(async (shift) => ({
          shiftId: shift.id,
          assignments: await listAssignments(organizationId, shift.id, token),
        }))),
        Promise.all(recipientRows.map(async (recipient) => ({
          recipientId: recipient.id,
          events: await listRecipientCareEvents(organizationId, recipient.id, token),
        }))),
      ]);

      // Hogares con ponches: la asistencia de la pantalla Asistencia (secundaria; si falla, los turnos siguen igual).
      const punches = punchAttendance ? await loadPunchAttendance(organizationId, token) : null;
      const recipientById = Object.fromEntries(recipientRows.map((recipient) => [recipient.id, recipient]));
      const workerByMembershipId = Object.fromEntries(workerRows.map((worker) => [worker.id, worker]));
      const activeAssignmentByShiftId = Object.fromEntries(assignmentRows.map(({ shiftId, assignments }) => [
        shiftId,
        assignments.find((assignment) => assignment.response_status === "accepted")
          ?? assignments.find((assignment) => assignment.response_status === "pending"),
      ]));

 setWorkers(workerRows);
      setRecipients(recipientRows);
      setShifts(shiftRows.map((shift) => ({
        ...withPunchAttendance(shift, punchAttendance, punches),
        recipient: recipientById[shift.care_recipient_id ?? ""],
        caregiver: workerByMembershipId[activeAssignmentByShiftId[shift.id]?.organization_worker_membership_id ?? ""],
        assignmentResponse: (activeAssignmentByShiftId[shift.id]?.response_status as "pending" | "accepted" | undefined) ?? null,
      })));
      setEvents(recipientEventRows.flatMap(({ recipientId, events: rows }) => rows.map((event) => ({
        ...event,
        recipient: recipientById[recipientId],
        caregiver: workerByMembershipId[event.organization_worker_membership_id],
      }))));
    } catch {
      setRecipients([]);
 setWorkers([]);
      setShifts([]);
      setEvents([]);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [organizationId, punchAttendance]);

  useEffect(() => {
    void reload();
    const interval = window.setInterval(() => void reload(), 30_000);
    const onFocus = () => void reload();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [reload]);
 return useMemo(() => ({ loading, error, recipients, workers, shifts, events, punchAttendance, reload }), [loading, error, recipients, workers, shifts, events, punchAttendance, reload]);
}
