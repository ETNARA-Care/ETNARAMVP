import { apiClient } from "./client";
import { NETWORK_SUMMARIES } from "./networkRules";
import { NETWORK_ADMIN_SUMMARIES } from "./networkAdminRules";
import { NETWORK_CENTRAL_SUMMARIES } from "./networkCentralRules";

export interface NotificationItem {
  id: string;
  type: string;
  summary: string;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  careRecipientId: string | null;
  shiftId: string | null;
  workerMembershipId: string | null;
  createdAt: string;
  readAt: string | null;
  /** 144: solo en PHOTO_LEGAL_HOLD_REVIEW_OVERDUE (cuántas revisiones legales vencidas; nada más). */
  itemCount?: number | null;
}

export interface NotificationPage {
  items: NotificationItem[];
  nextCursor: string | null;
}

interface NotificationMutationRow {
  id: string;
  notification_type: string;
  related_entity_type: string | null;
  related_entity_id: string | null;
  created_at: string;
  read_at: string | null;
}

function notificationSummary(type: string): string {
  if (type === "NEW_MESSAGE") return "Nuevo mensaje";
  if (type === "NEW_CARE_EVENT") return "Nueva actividad de cuidado";
  if (type === "NEW_INCIDENT") return "Nuevo incidente";
  if (type === "SHIFT_ASSIGNMENT_PENDING") return "Nuevo turno pendiente de respuesta";
  if (type === "SHIFT_ASSIGNMENT_ACCEPTED") return "Turno aceptado por el cuidador";
  if (type === "SHIFT_ASSIGNMENT_REJECTED") return "Turno rechazado por el cuidador";
  if (type === "OPEN_SHIFT_OFFER") return "Nuevo turno disponible";
  if (type === "OPEN_SHIFT_INTERESTED") return "Un cuidador está disponible para un turno";
  if (type === "OPEN_SHIFT_DECLINED") return "Respuesta a una oferta de turno";
  if (type === "SMARTMATCH_APPLICATION_SUBMITTED") return "Nueva solicitud en SmartMatch";
  if (type === "SMARTMATCH_APPLICATION_APPROVED") return "Tu solicitud fue aprobada";
  if (type === "SMARTMATCH_APPLICATION_REJECTED") return "Tu solicitud no fue aprobada";
  if (type === "SMARTMATCH_APPLICATION_CLOSED") return "La oportunidad se cubrió con otra persona";
  if (type === "SMARTMATCH_OPPORTUNITY_CANCELLED") return "La agencia canceló una oportunidad que tenías aprobada";
  if (type === "SMARTMATCH_APPLICATION_OPPORTUNITY_CANCELLED") return "La agencia canceló una oportunidad a la que te postulaste";
  if (type === "SMARTMATCH_APPLICATION_OPPORTUNITY_EXPIRED") return "Venció una oportunidad a la que te postulaste";
  // Backend 155: a new SmartMatch opportunity in the caregiver's agency (general text only).
  if (type === "SMARTMATCH_OPPORTUNITY_PUBLISHED") return "Hay una nueva oportunidad en SmartMatch";
  if (type === "SHIFT_LATE_ARRIVAL") return "Turno sin llegada registrada (15 min)";
  if (type === "SHIFT_ARRIVAL_NEEDS_REVIEW") return "Llegada pendiente de revisión";
  if (type === "TIMESHEET_NEEDS_REVIEW") return "Visita de más de 48 h: revisa las horas";
  if (type === "SHIFT_LOCATION_CHANGED") return "Cambió la dirección de uno de tus turnos";
  if (type === "LOCATION_CHANGE_REQUESTED") return "Un familiar solicitó corregir una dirección";
  if (type === "LOCATION_CHANGE_APPROVED") return "La agencia aplicó tu corrección de dirección";
  if (type === "LOCATION_CHANGE_REJECTED") return "La agencia revisó tu corrección de dirección";
  // Gate 7 «En camino»: never an address, a location or an estimated time.
  if (type === "FAMILY_CAREGIVER_EN_ROUTE") return "El cuidador va en camino";
  if (type === "FAMILY_CAREGIVER_DELAYED") return "El cuidador informó un retraso";
  if (type === "FAMILY_CAREGIVER_ARRIVED") return "Llegada registrada";
  // Migration 113: cancellations and reassignments are announced (never an address or a name).
  if (type === "SHIFT_CANCELLED") return "La agencia canceló uno de tus turnos";
  if (type === "SHIFT_UNASSIGNED") return "Ya no tienes asignado un turno";
  if (type === "FAMILY_VISIT_CANCELLED") return "La agencia canceló una visita";
  if (type === "FAMILY_CAREGIVER_CHANGED") return "Cambió el cuidador de una visita";
  if (type === "SHIFT_NOT_EN_ROUTE") return "Aún no registra salida (turno en 30 min)";
  if (type === "SHIFT_DELAY_REPORTED") return "Retraso de 30 min o más informado";
  if (type === "SHIFT_STARTED") return "El cuidador comenzó el turno";
  if (type === "SHIFT_COMPLETED") return "El cuidador finalizó el turno";
  if (type === "SHIFT_REPORT_READY") return "Tu informe de turno está listo para revisar";
  if (type === "SHIFT_REPORT_RETURNED") return "La agencia devolvió tu informe de turno";
  if (type === "CREDENTIAL_EXPIRING") return "Credencial próxima a vencer";
  if (type === "CREDENTIAL_EXPIRED") return "Credencial vencida";
  if (type === "CREDENTIAL_REVIEW_PENDING") return "Credencial pendiente de revisión";
  if (type === "CREDENTIAL_REVIEW_APPROVED") return "Credencial aprobada";
  if (type === "CREDENTIAL_REVIEW_REJECTED") return "Credencial rechazada";
  if (type === "OPERATIONAL_ALERT_ESCALATED") return "Alerta operacional escalada";
  if (type === "PHOTO_LEGAL_HOLD_REVIEW_OVERDUE") return "Fotografías con retención legal tienen la revisión vencida";
  const wallet = WALLET_SUMMARIES[type];
  if (wallet) return wallet;
  // N2 · ETNARA Network (198): el servidor aún responde «Notificación» para estos tipos.
  const network = NETWORK_SUMMARIES[type];
  if (network) return network;
  // N3 · avisos de Network para la administración (el servidor también responde «Notificación»).
  const networkAdmin = NETWORK_ADMIN_SUMMARIES[type];
  if (networkAdmin) return networkAdmin;
  // N4 · aviso de Network para ETNARA Central (nuevo reporte; nunca dice quién reportó).
  const networkCentral = NETWORK_CENTRAL_SUMMARIES[type];
  if (networkCentral) return networkCentral;
  return "Notificación";
}

/**
 * PR 5 · Wallet (backend 191–193). Textos sin tipo de credencial ni datos del documento: el detalle lo pone la
 * pantalla de Avisos de la cuidadora, que sí puede leer su propia cartera.
 */
export const WALLET_SUMMARIES: Record<string, string> = {
  WALLET_CREDENTIAL_EXPIRING: "Una credencial de tu cartera vence pronto",
  WALLET_CREDENTIAL_EXPIRED: "Una credencial de tu cartera venció",
  WALLET_VERIFICATION_APPROVED: "Una organización aprobó la revisión documental de una credencial tuya",
  WALLET_VERIFICATION_REJECTED: "Una organización rechazó la revisión documental de una credencial tuya",
  WALLET_VERIFICATION_ANNULLED: "Una organización anuló la revisión documental de una credencial tuya",
};

/** Texto detallado de un aviso de la Wallet para la propia cuidadora (pantalla Avisos). */
export function walletNotificationText(
  type: string,
  ctx: { credentialName: string | null; expiresAt: string | null; organizationName: string | null; rejectionReason: string | null },
  today: string,
): { title: string; detail: string | null; tone: "success" | "warning" | "danger" } {
  const name = ctx.credentialName ?? "credencial";
  const days = ctx.expiresAt ? Math.round((Date.parse(`${ctx.expiresAt}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) : null;
  const org = ctx.organizationName ?? "Una organización";
  switch (type) {
    case "WALLET_CREDENTIAL_EXPIRING":
      return { title: days !== null && days >= 0 ? `Tu ${name} vence en ${days} días` : `Tu ${name} vence pronto`, detail: ctx.expiresAt ? `Vence el ${ctx.expiresAt.split("-").reverse().join("/")}. Sube la renovación.` : null, tone: "warning" };
    case "WALLET_CREDENTIAL_EXPIRED":
      return { title: `Tu ${name} venció`, detail: "Sube la renovación; las organizaciones con acceso verán que está vencida.", tone: "danger" };
    case "WALLET_VERIFICATION_APPROVED":
      return { title: `${org} verificó tu ${name}`, detail: "Revisaron el documento y lo aprobaron.", tone: "success" };
    case "WALLET_VERIFICATION_REJECTED":
      return { title: `${org} no aprobó tu ${name}`, detail: ctx.rejectionReason ? `Motivo: ${ctx.rejectionReason.toLowerCase()}. Puedes subir una versión nueva.` : "Puedes subir una versión nueva.", tone: "danger" };
    case "WALLET_VERIFICATION_ANNULLED":
    case "WALLET_VERIFICATION_EXISTING_BLOCKED":
      return { title: `${org} anuló la revisión de tu ${name}`, detail: null, tone: "danger" };
    default:
      return { title: WALLET_SUMMARIES[type] ?? "Aviso de tu cartera", detail: null, tone: "warning" };
  }
}

export async function listMyNotifications(token: string): Promise<NotificationPage> {
  const page = await apiClient.get<NotificationPage>("/me/notifications", token);
  // El servidor aún no tiene texto propio para los vencimientos de la cartera (191): se pone aquí.
  // N2: los avisos de Network de la cuidadora también llevan texto propio (nunca datos de la oferta ni de la organización).
  return { ...page, items: page.items.map((n) => (n.type.startsWith("WALLET_CREDENTIAL_") || NETWORK_SUMMARIES[n.type] || NETWORK_ADMIN_SUMMARIES[n.type] || NETWORK_CENTRAL_SUMMARIES[n.type] ? { ...n, summary: notificationSummary(n.type) } : n)) };
}

export async function markNotificationRead(notificationId: string, token: string): Promise<NotificationItem> {
  const result = await apiClient.patch<{ notification: NotificationMutationRow }>(
    `/me/notifications/${notificationId}/read`,
    {},
    token,
  );
  const row = result.notification;
  return {
    id: row.id,
    type: row.notification_type,
    summary: notificationSummary(row.notification_type),
    relatedEntityType: row.related_entity_type,
    relatedEntityId: row.related_entity_id,
    careRecipientId: null,
    shiftId: null,
    workerMembershipId: null,
    createdAt: row.created_at,
    readAt: row.read_at,
  };
}

export async function markAllNotificationsRead(token: string): Promise<number> {
  const result = await apiClient.post<{ markedRead: number }>("/me/notifications/read-all", {}, token);
  return result.markedRead;
}
