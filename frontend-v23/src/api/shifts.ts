import i18n from "@/i18n";
import { apiClient } from "./client";

export type ShiftStatus = "unassigned" | "confirmed" | "in_progress" | "completed" | "cancelled";

export interface Shift {
  id: string;
  organization_id: string;
  care_recipient_id: string | null;
  room_id: string | null;
  scheduled_start: string;
  scheduled_end: string;
  required_role: string;
  status: ShiftStatus;
  assignment_count?: number;
  assignment_id?: string;
  assignment_response_status?: "pending" | "accepted";
  /** Name only, for the caregiver's own visits (also past ones). */
  care_recipient_display_name?: string | null;
  /** 172: turno del calendario semanal de un hogar (sin residente): nombre del establecimiento. Nunca la habitación técnica. */
  establishment_name?: string | null;
  /** 181 (hogares con HOGAR_PONCHES): la asistencia de este turno se registra en «Ponchar», no con «Comenzar / Finalizar». */
  punch_mode?: boolean;
  /** 154: cierre sin servicio vigente (solo administración/supervisión). */
  closed_without_service?: boolean;
}

export interface CareRecipient { id:string; organization_id:string; first_name:string; last_name:string; preferred_name:string|null; date_of_birth:string|null; allergies:string[]|null; preferences:unknown; routines:unknown; status:string; room_id:string|null; created_at:string; updated_at:string; archived_at:string|null; }
export interface WorkerMembership { id:string; worker_id:string; status:string; internal_role:string; display_name:string|null; hired_at?:string|null; ended_at?:string|null; created_at?:string; }
export interface WorkerCredentialSummary { id:string; type_code:string; status:string; expires_at:string|null; }
export interface WorkerProfile { membership:Omit<WorkerMembership,"display_name">; credentialsSummary:WorkerCredentialSummary[]; }
export interface Assignment { id:string; shift_id:string; organization_worker_membership_id:string; response_status:"pending"|"accepted"|"rejected"; responded_at:string|null; response_reason:string|null; created_at?:string; }
export interface ShiftArrival { membershipId:string; occurredAt:string; proximity:"NEAR"|"FAR"|"NO_CONSENT"|"UNAVAILABLE"|"NO_REFERENCE"; distanceM:number|null; needsReview:boolean; reviewedAt:string|null; reviewNote:string|null; recordedOffline:boolean; }
export interface VisitVerification { shiftId:string; events:Array<{id:string;eventType:string;occurredAt:string;recordedOffline?:boolean;membershipId?:string}>; status:"not_started"|"in_progress"|"completed"; /** Gate 6: "Llegué" (result only). */ arrivals?:ShiftArrival[]; }
export interface CoverageCandidate { membershipId:string;displayName:string|null;internalRole:string;eligibility:"eligible"|"not_eligible";hasScheduleConflict:boolean;continuityCount:number;scheduledMinutesNext7Days:number;availabilityConfigured:boolean;matchesDeclaredAvailability:boolean;hasUnavailabilityPeriod:boolean;recommended:boolean;rank:number|null;reasons:string[];blockers:string[]; }

export async function listShifts(organizationId:string,token:string):Promise<Shift[]>{const r=await apiClient.get<{shifts:Shift[]}>(`/organizations/${organizationId}/shifts`,token);return r.shifts;}
/**
 * PR B (paginación): la lista de la agencia por páginas desde el servidor. `open` = solo turnos operativos (la misma
 * regla que la página aplicaba en el navegador). Un backend sin paginación ignora estos parámetros y devuelve todos
 * los turnos sin `nextCursor`: la página se comporta entonces exactamente como antes.
 */
export interface ShiftPage { shifts: Shift[]; nextCursor: string | null }
export const SHIFT_PAGE_SIZE = 50;
export async function listShiftsPage(organizationId: string, token: string, opts: { open?: boolean; limit?: number; cursor?: string | null } = {}): Promise<ShiftPage> {
  const params = new URLSearchParams();
  if (opts.open) params.set("open", "1");
  params.set("limit", String(opts.limit ?? SHIFT_PAGE_SIZE));
  if (opts.cursor) params.set("cursor", opts.cursor);
  const r = await apiClient.get<{ shifts: Shift[]; nextCursor?: string | null }>(`/organizations/${organizationId}/shifts?${params.toString()}`, token);
  return { shifts: r.shifts, nextCursor: r.nextCursor ?? null };
}
export async function listMyShifts(organizationId:string,token:string):Promise<Shift[]>{const r=await apiClient.get<{shifts:Shift[]}>(`/organizations/${organizationId}/me/shifts`,token);return r.shifts;}
export async function getShift(organizationId:string,shiftId:string,token:string):Promise<Shift>{const r=await apiClient.get<{shift:Shift}>(`/organizations/${organizationId}/shifts/${shiftId}`,token);return r.shift;}
export async function createShift(
  organizationId: string,
  // 27-nov (hogares): establishmentId = turno de todo el establecimiento, sin residente (el servidor lo resuelve).
  input: { careRecipientId?: string; establishmentId?: string; scheduledStart: string; scheduledEnd: string; requiredRole?: string; serviceLocationId?: string },
  token: string,
): Promise<Shift> {
  const r = await apiClient.post<{ shift: Shift }>(`/organizations/${organizationId}/shifts`, input, token);
  return r.shift;
}
export async function updateShift(
  organizationId: string,
  shiftId: string,
  input: { scheduledStart?: string; scheduledEnd?: string; requiredRole?: string },
  token: string,
): Promise<Shift> {
  const r = await apiClient.patch<{ shift: Shift }>(`/organizations/${organizationId}/shifts/${shiftId}`, input, token);
  return r.shift;
}
export async function cancelShift(organizationId:string,shiftId:string,token:string):Promise<Shift>{const r=await apiClient.post<{shift:Shift}>(`/organizations/${organizationId}/shifts/${shiftId}/cancel`,{},token);return r.shift;}
export async function listCareRecipients(organizationId:string,token:string):Promise<CareRecipient[]>{const r=await apiClient.get<{recipients:CareRecipient[]}>(`/organizations/${organizationId}/care-recipients`,token);return r.recipients;}
export async function getCareRecipient(organizationId:string,recipientId:string,token:string):Promise<CareRecipient>{const r=await apiClient.get<{recipient:CareRecipient}>(`/organizations/${organizationId}/care-recipients/${recipientId}`,token);return r.recipient;}
export async function listWorkers(organizationId:string,token:string):Promise<WorkerMembership[]>{const r=await apiClient.get<{memberships:WorkerMembership[]}>(`/organizations/${organizationId}/workers`,token);return r.memberships;}
export async function getWorkerProfile(organizationId:string,membershipId:string,token:string):Promise<WorkerProfile>{return apiClient.get(`/organizations/${organizationId}/workers/${membershipId}`,token);}
export async function listAssignments(organizationId:string,shiftId:string,token:string):Promise<Assignment[]>{const r=await apiClient.get<{assignments:Assignment[]}>(`/organizations/${organizationId}/shifts/${shiftId}/assignments`,token);return r.assignments;}
export async function assignShift(organizationId:string,shiftId:string,organizationWorkerMembershipId:string,token:string):Promise<Assignment>{const r=await apiClient.post<{assignment:Assignment}>(`/organizations/${organizationId}/shifts/${shiftId}/assignments`,{organizationWorkerMembershipId},token);return r.assignment;}
export async function getCoverageRecommendations(organizationId:string,input:{careRecipientId:string;scheduledStart:string;scheduledEnd:string;requiredRole?: string},token:string):Promise<CoverageCandidate[]>{const r=await apiClient.post<{candidates:CoverageCandidate[]}>(`/organizations/${organizationId}/coverage/recommendations`,input,token);return r.candidates;}
export async function respondToAssignment(organizationId:string,shiftId:string,decision:"accepted"|"rejected",reason:string|undefined,token:string):Promise<Assignment>{const r=await apiClient.post<{assignment:Assignment}>(`/organizations/${organizationId}/me/shifts/${shiftId}/respond`,{decision,...(reason?.trim()?{reason:reason.trim()}:{})},token);return r.assignment;}
export async function getVisitVerification(organizationId:string,shiftId:string,token:string):Promise<VisitVerification>{return apiClient.get(`/organizations/${organizationId}/shifts/${shiftId}/visit-verification`,token);}
/** offline (Phase 12.4): id del teléfono y hora real; reenviar el mismo id nunca duplica. */
export interface VisitEventOptions { clientEventId?:string; occurredAt?:string; recordedOffline?:boolean; }
export async function checkIn(organizationId:string,shiftId:string,token:string,offline:VisitEventOptions={}):Promise<void>{await apiClient.post(`/organizations/${organizationId}/shifts/${shiftId}/check-in`,{verificationMethodCode:"CAREGIVER_SESSION",...offline},token);}
export async function checkOut(organizationId:string,shiftId:string,token:string,offline:VisitEventOptions={}):Promise<void>{await apiClient.post(`/organizations/${organizationId}/shifts/${shiftId}/check-out`,{...offline},token);}
/** Private operational instructions: agency managers and the assigned caregiver only (null = none or no access). */
export async function getShiftPrivateInstructions(organizationId:string,shiftId:string,token:string):Promise<{instructions:string;updated_at:string}|null>{try{const r=await apiClient.get<{instructions:{instructions:string;updated_at:string}}>(`/organizations/${organizationId}/shifts/${shiftId}/private-instructions`,token);return r.instructions;}catch(error){if((error as {status?:number}).status===404)return null;throw error;}}
export async function saveShiftPrivateInstructions(organizationId:string,shiftId:string,instructions:string,token:string):Promise<{instructions:string;updated_at:string}>{const r=await apiClient.put<{instructions:{instructions:string;updated_at:string}}>(`/organizations/${organizationId}/shifts/${shiftId}/private-instructions`,{instructions},token);return r.instructions;}
/** Name of the person a shift is for: full record when visible, else the name /me/shifts carries. */
/** Título de un turno: la persona atendida o, en un turno del calendario de un hogar (172), «Turno del establecimiento · nombre». */
export function shiftRecipientName(shift:{care_recipient_display_name?:string|null;establishment_name?:string|null}|null|undefined,recipient:CareRecipient|undefined):string{if(recipient)return recipientName(recipient);if(shift?.care_recipient_display_name)return shift.care_recipient_display_name;if(shift?.establishment_name)return i18n.t("residential:schedule.establishmentShift",{name:shift.establishment_name});return recipientName(undefined);}
export function recipientName(recipient:CareRecipient|undefined):string{return recipient?.preferred_name||`${recipient?.first_name||"Persona"} ${recipient?.last_name||"atendida"}`.trim();}
