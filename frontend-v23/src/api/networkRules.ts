/**
 * N2 · ETNARA Network: reglas puras del portal de la cuidadora (sin red, sin React, sin reloj del dispositivo).
 * Contratos: rutas /me/network/* del backend N1 (migración 198, commit 84aeac1). Toda autorización vive en el servidor:
 * aquí solo se decide QUÉ ofrecer a partir de lo que el servidor devuelve (estado, `offerActionable`, `offerPaused`).
 * Nunca se usa la hora del teléfono para permitir o negar una acción; las fechas solo se muestran.
 */

export type CareSetting = "DOMICILIO" | "HOGAR_ENVEJECIENTES" | "CENTRO_DIURNO";
export type PayType = "HOURLY" | "PER_SHIFT";
export type ApplicationStatus =
  | "SUBMITTED" | "SHORTLISTED" | "SELECTED" | "ACCEPTED" | "HIRED"
  | "REJECTED" | "WITHDRAWN" | "DECLINED" | "EXPIRED" | "CLOSED";
export type ReportReason = "PAY_MISLEADING" | "FAKE_ORGANIZATION" | "ASKS_FOR_MONEY" | "PERSONAL_DATA" | "INAPPROPRIATE" | "OTHER";

/** Fila de `app_network_cg_offers` (198). Solo el municipio: la oferta nunca trae dirección. */
export interface NetworkOffer {
  id: string;
  organizationName: string;
  identityVerified: boolean;
  hasLogo: boolean;
  title: string;
  description: string | null;
  role: string;
  careSetting: CareSetting;
  municipality: string;
  startsAt: string;
  endsAt: string;
  payType: PayType;
  payAmountCents: number;
  estimatedTotalCents: number | null;
  seatsLeft: number;
  expiresAt: string;
  requiredCredentialCodes: string[];
  compatible: boolean;
  myApplicationId: string | null;
  myApplicationStatus: ApplicationStatus | null;
}

/** Fila de `app_network_cg_applications` (198). */
export interface NetworkApplication {
  /** N5C (215): si la organización liberó la solicitud aceptada, SOLO la categoría y la fecha (nunca su nota interna). */
  release?: { reasonCode: string; reasonLabel: string; releasedAt: string } | null;
  id: string;
  offerId: string;
  status: ApplicationStatus;
  organizationName: string;
  careAndNetwork: boolean;
  title: string;
  municipality: string;
  startsAt: string;
  endsAt: string;
  payType: PayType;
  payAmountCents: number;
  estimatedTotalCents: number | null;
  createdAt: string;
  selectedAt: string | null;
  acceptanceDeadline: string | null;
  acceptedAt: string | null;
  hiredAt: string | null;
  hireMode: string | null;
  sharePhone: boolean;
  shareEmail: boolean;
  credentialsIncluded: number;
  joinConsent: boolean;
  offerStatus: string;
  offerPaused: boolean;
  offerActionable: boolean;
}

export interface NetworkConsent { version: string | null; url: string | null; available: boolean }

export const CARE_SETTING_LABELS: Record<CareSetting, string> = {
  DOMICILIO: "En el hogar de la persona",
  HOGAR_ENVEJECIENTES: "Hogar de envejecientes",
  CENTRO_DIURNO: "Centro diurno",
};

export const REPORT_REASONS: ReadonlyArray<{ value: ReportReason; label: string }> = [
  { value: "PAY_MISLEADING", label: "La paga no es la que dice" },
  { value: "FAKE_ORGANIZATION", label: "La organización no parece real" },
  { value: "ASKS_FOR_MONEY", label: "Me pidieron dinero" },
  { value: "PERSONAL_DATA", label: "Piden datos personales innecesarios" },
  { value: "INAPPROPRIATE", label: "Contenido inapropiado" },
  { value: "OTHER", label: "Otro motivo" },
];

const USD = new Intl.NumberFormat("es-PR", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
export function formatMoney(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) return "—";
  return USD.format(cents / 100);
}

/** «$18.00 por hora» o «$140.00 por turno»: siempre explícito. */
export function payLabel(o: { payType: PayType; payAmountCents: number }): string {
  return `${formatMoney(o.payAmountCents)} ${o.payType === "HOURLY" ? "por hora" : "por turno"}`;
}

/** Total estimado del turno según el servidor; por hora se aclara que es estimado. */
export function estimateLabel(o: { payType: PayType; estimatedTotalCents: number | null }): string | null {
  if (o.estimatedTotalCents === null || o.estimatedTotalCents === undefined) return null;
  return o.payType === "HOURLY" ? `Total estimado del turno: ${formatMoney(o.estimatedTotalCents)}` : `Total del turno: ${formatMoney(o.estimatedTotalCents)}`;
}

export const REMUNERATION_NOTICE =
  "La paga la publica la organización. ETNARA no es tu empleador ni garantiza la paga ni las condiciones: confírmalas con la organización antes de comenzar.";

/** Identidad verificada ≠ garantía. El texto nunca promete nada sobre el empleador. */
export function identityLabel(verified: boolean): { label: string; detail: string } {
  return verified
    ? { label: "Identidad verificada por ETNARA", detail: "ETNARA comprobó que la organización existe y quién la representa. No es una garantía sobre el empleo, la paga ni el trato." }
    : { label: "Identidad sin verificar", detail: "ETNARA no ha comprobado la identidad de esta organización." };
}

const TZ = "America/Puerto_Rico";
export function formatShift(startsAt: string, endsAt: string): string {
  const s = new Date(startsAt), e = new Date(endsAt);
  const day = new Intl.DateTimeFormat("es-PR", { weekday: "short", day: "numeric", month: "short", timeZone: TZ }).format(s);
  const time = new Intl.DateTimeFormat("es-PR", { hour: "numeric", minute: "2-digit", timeZone: TZ });
  const sameDay = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(s) === new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(e);
  const endDay = sameDay ? "" : `${new Intl.DateTimeFormat("es-PR", { weekday: "short", day: "numeric", month: "short", timeZone: TZ }).format(e)}, `;
  return `${day}, ${time.format(s)} – ${endDay}${time.format(e)}`;
}
export function formatMoment(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("es-PR", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ }).format(new Date(iso));
}

export const STATUS_LABELS: Record<ApplicationStatus, { label: string; tone: "info" | "action" | "success" | "muted" | "danger" }> = {
  SUBMITTED: { label: "Enviada", tone: "info" },
  SHORTLISTED: { label: "En revisión", tone: "info" },
  SELECTED: { label: "Te seleccionaron", tone: "action" },
  ACCEPTED: { label: "Aceptaste · falta la confirmación", tone: "info" },
  HIRED: { label: "Contratación confirmada", tone: "success" },
  REJECTED: { label: "No seleccionada", tone: "muted" },
  WITHDRAWN: { label: "Retirada", tone: "muted" },
  DECLINED: { label: "Rechazaste la selección", tone: "muted" },
  EXPIRED: { label: "Venció", tone: "muted" },
  CLOSED: { label: "La oferta se cerró", tone: "muted" },
};
export const statusLabel = (s: string) => STATUS_LABELS[s as ApplicationStatus] ?? { label: "Estado desconocido", tone: "muted" as const };

const OPEN: ReadonlyArray<ApplicationStatus> = ["SUBMITTED", "SHORTLISTED", "SELECTED", "ACCEPTED"];
export const isOpen = (s: string) => (OPEN as readonly string[]).includes(s);

/**
 * Qué acciones se ofrecen, solo con datos del servidor. El servidor vuelve a comprobarlo todo:
 * - retirar y rechazar una selección: siempre que la solicitud siga abierta, también con la oferta pausada;
 * - aceptar: solo si la selección está viva y la oferta es accionable (no pausada, organización activa, identidad vigente);
 * - revocar consentimientos: solo aceptada y con algo que revocar.
 */
export function applicationActions(a: Pick<NetworkApplication, "status" | "offerActionable" | "joinConsent" | "sharePhone" | "shareEmail">) {
  return {
    withdraw: isOpen(a.status),
    accept: a.status === "SELECTED" && a.offerActionable === true,
    decline: a.status === "SELECTED",
    revokeConsent: a.status === "ACCEPTED" && (a.joinConsent || a.sharePhone || a.shareEmail),
  };
}

/** Lo que pide el servidor para aceptar: con Care hay que aceptar unirse; con solo Network el contacto es opcional. */
export function acceptPayload(a: Pick<NetworkApplication, "careAndNetwork">, choice: { join: boolean; phone: boolean; email: boolean }) {
  return a.careAndNetwork
    ? { accept: true, joinOrganization: choice.join === true }
    : { accept: true, sharePhone: choice.phone === true, shareEmail: choice.email === true };
}
export const canSubmitAccept = (a: Pick<NetworkApplication, "careAndNetwork">, choice: { join: boolean }) => !a.careAndNetwork || choice.join === true;

/**
 * Care o solo Network: el servidor es la fuente de verdad.
 * - Antes de aceptar, `careAndNetwork` (lista) y la regla de `cg_respond` leen la MISMA columna (`organizations.care_enabled`,
 *   vía app_org_has_product): solo difieren si ETNARA Central cambia los productos de la organización entre que se cargó la
 *   lista y se pulsa «Aceptar». Entonces el servidor responde uno de estos códigos y la pantalla recarga y vuelve a preguntar.
 * - Después de aceptar, el modo queda fijado por el servidor: `joinConsent` (ACCEPTED) y `hireMode` (HIRED), no `careAndNetwork`.
 */
export const MODE_CHANGED_CODES = ["NETWORK_JOIN_REQUIRED", "NETWORK_JOIN_NOT_APPLICABLE", "NETWORK_CONTACT_NOT_APPLICABLE"] as const;
export const isModeChanged = (e: unknown) => (MODE_CHANGED_CODES as readonly string[]).includes((e as { code?: string } | undefined)?.code ?? "");
export const MODE_CHANGED_MESSAGE = "Las condiciones de esta organización cambiaron mientras respondías. Revisa las opciones (están desmarcadas) y vuelve a aceptar.";
/** Modo fijado por el servidor para una solicitud aceptada o contratada; null mientras no se ha aceptado. */
export function fixedMode(a: Pick<NetworkApplication, "status" | "joinConsent" | "hireMode">): "IN_ETNARA" | "EXTERNAL" | null {
  if (a.status === "HIRED") return a.hireMode === "IN_ETNARA" ? "IN_ETNARA" : a.hireMode === "EXTERNAL" ? "EXTERNAL" : null;
  if (a.status === "ACCEPTED") return a.joinConsent ? "IN_ETNARA" : "EXTERNAL";
  return null;
}

/**
 * Nombres comprensibles de las credenciales que pide una oferta. El código interno no cambia (es lo que viaja y lo que
 * compara el servidor); solo se traduce para mostrarlo. Un código desconocido se muestra legible, nunca se oculta.
 */
const REQUIREMENT_LABELS: Record<string, string> = {
  IDENTITY: "Identificación oficial con foto",
  CPR: "Certificación de RCP (CPR)",
  BLS: "Soporte vital básico (BLS)",
  PROFESSIONAL_LICENSE: "Licencia profesional",
  LEY_300: "Certificación de la Ley 300 (SICHDe)",
  BACKGROUND_CHECK: "Certificado de antecedentes penales",
};
export function requirementLabel(code: string): string {
  return REQUIREMENT_LABELS[code] ?? code.toLowerCase().replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
}

/** Credenciales que se pueden incluir: nunca Ley 300 ni antecedentes (el servidor las rechaza igual). */
const NOT_SHAREABLE = new Set(["LEY_300", "BACKGROUND_CHECK"]);
export function shareableCredentials<T extends { type: { code: string; restricted?: boolean } }>(list: T[]): T[] {
  return list.filter((c) => !c.type.restricted && !NOT_SHAREABLE.has(c.type.code));
}
/** Con credenciales marcadas hace falta el consentimiento vigente y publicado; sin credenciales no se pide. */
export function applyReady(selected: string[], consent: NetworkConsent | null, consentChecked: boolean): boolean {
  if (selected.length === 0) return true;
  return Boolean(consent?.available && consent.version && consent.url && consentChecked);
}

export const NETWORK_MESSAGES: Record<string, string> = {
  NOT_AVAILABLE: "Las ofertas de trabajo todavía no están disponibles.",
  NETWORK_PROFILE_REQUIRED: "Necesitas tu perfil profesional para usar las ofertas de trabajo.",
  NETWORK_OFFER_NOT_FOUND: "Esta oferta ya no está disponible.",
  NETWORK_OFFER_NOT_OPEN: "Esta oferta ya no recibe solicitudes.",
  NETWORK_OFFER_PAUSED: "La oferta está en pausa. Puedes retirar tu solicitud o rechazar la selección.",
  NETWORK_ORGANIZATION_UNAVAILABLE: "La organización no está disponible en este momento.",
  NETWORK_IDENTITY_REQUIRED: "La identidad de la organización no está vigente. No se puede avanzar por ahora.",
  NETWORK_ALREADY_APPLIED: "Ya enviaste una solicitud para esta oferta.",
  NETWORK_APPLICATION_LIMIT: "Llegaste al máximo de solicitudes activas. Retira alguna para enviar otra.",
  NETWORK_CREDENTIALS_NOT_ALLOWED: "Alguna credencial no se puede incluir. Revisa tu selección.",
  NETWORK_CONSENT_REQUIRED: "Para incluir credenciales tienes que aceptar el consentimiento vigente.",
  NETWORK_APPLICATION_NOT_FOUND: "Esa solicitud ya no existe.",
  NETWORK_APPLICATION_STATE: "La solicitud cambió de estado. Actualiza la lista.",
  NETWORK_ACCEPTANCE_EXPIRED: "El plazo para responder terminó.",
  NETWORK_JOIN_REQUIRED: "Para aceptar tienes que marcar que aceptas unirte a la organización.",
  NETWORK_JOIN_NOT_APPLICABLE: "Esta organización no usa ETNARA Care: no hay unión que aceptar.",
  NETWORK_CONTACT_NOT_APPLICABLE: "Con esta organización no se comparte contacto: te unirás dentro de ETNARA.",
  NETWORK_CONTACT_PHONE_MISSING: "Tu perfil no tiene teléfono de contacto. Añádelo en Datos y presentación o comparte solo tu correo.",
  NETWORK_ALREADY_REPORTED: "Ya reportaste esta oferta. ETNARA la está revisando.",
  NETWORK_REPORT_LIMIT: "Llegaste al máximo de reportes por hoy. Inténtalo mañana.",
  NETWORK_EMAIL_NOT_VERIFIED: "Para reportar necesitas tener tu correo verificado.",
  NETWORK_TEXT_NOT_ALLOWED: "La nota no puede incluir teléfonos, correos, redes sociales ni datos de salud.",
  INVALID_PAYLOAD: "Revisa los datos e inténtalo de nuevo.",
};
export function networkErrorMessage(error: unknown, fallback = "Algo no salió bien. Inténtalo de nuevo."): string {
  const e = error as { status?: number; code?: string } | undefined;
  if (e?.status === 0) return "No pudimos conectar con ETNARA. Revisa tu conexión e inténtalo de nuevo.";
  if (e?.code && NETWORK_MESSAGES[e.code]) return NETWORK_MESSAGES[e.code];
  if (e?.status === 429) return "Demasiados intentos. Espera un momento.";
  if (e?.status === 401) return "Tu sesión terminó. Vuelve a iniciar sesión.";
  return fallback;
}
export const isNetworkOff = (e: unknown) => {
  const x = e as { status?: number; code?: string } | undefined;
  return x?.status === 404 && x.code === "NOT_AVAILABLE";
};
/** Estados en que el servidor acepta un reporte (cg_report, 198): publicada, en pausa o vencida. */
export const canReportOffer = (offerStatus: string) => ["PUBLISHED", "PAUSED", "EXPIRED"].includes(offerStatus);

/** Oferta inexistente o con un identificador inválido: «ya no está disponible», sin reintento. */
export const isGone = (e: unknown) => {
  const x = e as { status?: number; code?: string } | undefined;
  return x?.code === "NETWORK_OFFER_NOT_FOUND" || (x?.status === 400 && x.code === "INVALID_ID");
};
export const isOffline = (e: unknown) => (e as { status?: number } | undefined)?.status === 0;

/** Avisos de Network para la cuidadora (198): texto general, sin datos de la organización ni de la oferta. */
export const NETWORK_SUMMARIES: Record<string, string> = {
  NETWORK_OFFER_MATCH: "Hay una oferta de trabajo nueva en uno de tus municipios",
  NETWORK_APPLICATION_SELECTED: "Te seleccionaron para una oferta de trabajo. Responde a tiempo.",
  NETWORK_HIRE_CONFIRMED: "La organización confirmó tu contratación",
  NETWORK_APPLICATION_REJECTED: "Una solicitud tuya no fue seleccionada",
  NETWORK_APPLICATION_EXPIRED: "Venció una solicitud tuya",
  NETWORK_APPLICATION_CLOSED: "Se cerró una oferta a la que solicitaste",
  // N5C (215)
  NETWORK_APPLICATION_RELEASED: "La organización liberó una solicitud que habías aceptado",
  NETWORK_OFFER_PAUSED_BY_ORG: "La organización pausó una oferta a la que solicitaste",
  NETWORK_OFFER_RESUMED_BY_ORG: "La organización reanudó una oferta a la que solicitaste",
};
export const isNetworkCaregiverNotice = (type: string) => Object.prototype.hasOwnProperty.call(NETWORK_SUMMARIES, type);

/** Filtros de la lista que acepta el servidor (198). */
export function offersQuery(f: { municipality?: string | null; careSetting?: CareSetting | null; compatibleOnly?: boolean }): string {
  const p = new URLSearchParams();
  if (f.municipality) p.set("municipalities", f.municipality);
  if (f.careSetting) p.set("careSetting", f.careSetting);
  if (f.compatibleOnly) p.set("compatible", "true");
  const s = p.toString();
  return s ? `?${s}` : "";
}
