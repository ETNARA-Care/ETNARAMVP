/**
 * N4 · ETNARA Network en ETNARA Central — reglas puras (sin React ni red), para poder probarlas directamente.
 *
 * Contratos: backend N1 (migración 198, commit 84aeac1) y migración 197 (productos), leídos en solo lectura.
 * - Las rutas de Central NO dependen de SHIFT_BOARD: funcionan con Network apagado. Ese interruptor no protege nada de
 *   lo que se hace aquí (verificar identidad, límites, pausar, cerrar o moderar tienen efecto inmediato en la base).
 * - La interfaz no usa el reloj del dispositivo para decidir: el estado es el que guarda el servidor. Con SHIFT_BOARD apagado
 *   la tarea periódica no vence nada, así que una oferta puede seguir «Publicada» con el plazo ya pasado (se avisa).
 * - Nada se simula: lo que el backend no guarda o no deja leer se dice tal cual (ver ampliaciones A1–A8).
 */
import { REPORT_REASONS, formatMoney } from "./networkRules.ts";
import { OFFER_STATUS_LABELS } from "./networkAdminRules.ts";

// ------------------------------------------------------------------------------------------------ tipos (contratos 198)
export type CentralOfferStatus = "PUBLISHED" | "PAUSED" | "FILLED" | "CLOSED" | "EXPIRED";
export type CentralPausedReason = "REPORTS" | "CENTRAL" | "IDENTITY" | "NETWORK_OFF" | "SUSPENDED" | "ORGANIZATION";
export type ReportStatus = "PENDING" | "UPHELD" | "DISMISSED";
export type EvidenceType = "MERCHANT_REGISTRY" | "LEGAL_ENTITY_REGISTRY" | "LICENSE" | "REPRESENTATIVE_ID";

/** app_platform_network_offers (máximo 200 filas, más recientes primero; nunca borradores). */
export interface CentralOffer {
  id: string; organizationId: string; organizationName: string; status: CentralOfferStatus | string; title: string; municipality: string;
  startsAt: string; payType: "HOURLY" | "PER_SHIFT"; payAmountCents: number; seats: number; applications: number; pendingReports: number;
  pausedReason: CentralPausedReason | string | null; publishedAt: string | null; expiresAt: string | null;
  /** A9 (212): solo con un backend con auditV2. `closedReason` solo en ofertas cerradas. */
  closedReason?: "ORGANIZATION" | "CENTRAL" | "FILLED" | string | null; acceptedApplications?: number;
}
/** app_platform_network_reports (máximo 200; NUNCA trae quién reportó). */
export interface CentralReport {
  id: string; offerId: string; organizationName: string; offerTitle: string; offerStatus: string; reason: string; note: string | null;
  status: ReportStatus | string; createdAt: string; pendingForOffer: number; countsForPause: boolean;
  /** 212: revisión registrada (quién de Central, cuándo, motivo, en bloque con). Nunca quién reportó. */
  reviewedAt?: string | null; reviewerEmail?: string | null; reviewReason?: string | null; reviewBatchOf?: string | null;
}
/** Lo que admite el backend (GET /platform/network/settings). Ausente = backend anterior (N1 sin 212). */
export interface CentralCapabilities {
  auditV2: boolean; offerById: boolean; reasonRequired: boolean;
  /** 215 (N5C): fuente ORGANIZATION en la auditoría. */
  orgDecisions?: boolean;
  /** 214 (N5B): motivos por categoría, ofertas y reportes paginados, identidades por vencer, auditoría con «hasta» fijo. */
  reasonCodes: boolean; pagedLists: boolean; identityExpiring: boolean; auditAsOf: boolean;
}
export const NO_CAPABILITIES: CentralCapabilities = { auditV2: false, offerById: false, reasonRequired: false, reasonCodes: false, pagedLists: false, identityExpiring: false, auditAsOf: false };
export const capabilitiesOf = (c: Partial<CentralCapabilities> | null | undefined): CentralCapabilities =>
  ({ auditV2: c?.auditV2 === true, offerById: c?.offerById === true, reasonRequired: c?.reasonRequired === true,
     reasonCodes: c?.reasonCodes === true, pagedLists: c?.pagedLists === true, identityExpiring: c?.identityExpiring === true, auditAsOf: c?.auditAsOf === true,
     ...(c?.orgDecisions === true ? { orgDecisions: true } : {}) });
/** A3: una fila de la auditoría unificada. `dayOnly`: solo se muestra el día (retención por reportes). */
export interface AuditItem {
  occurredAt: string; src: number; key: string; source: "DECISION" | "EVENT" | "IDENTITY" | "PRODUCT" | string; kind: string; action: string | null;
  result: string | null; dayOnly: boolean; organizationId: string | null; organizationName: string | null; offerId: string | null; offerTitle: string | null;
  reportId: string | null; batchOfReportId: string | null; actorEmail: string | null; reason: string | null; reasonMissing: boolean;
  /** 214: categoría del motivo (si se registró con categoría). */
  reasonCode?: string | null;
  beforeValues: Record<string, number> | null; afterValues: Record<string, number> | null;
}
export interface CentralSettings { maxActiveOffersPerOrg: number; maxActiveApplicationsPerCaregiver: number; reportPauseThreshold: number; updatedAt: string | null }
export interface IdentityEvidence { type: EvidenceType | string; issuer: string; refLast4: string | null; expiresOn: string | null }
/** app_platform_network_identity (hasta 20, la más reciente primero). `current` lo calcula el servidor. */
export interface IdentityRecord {
  id: string; evidence: IdentityEvidence[]; expiresOn: string | null; verifiedAt: string; verifiedByEmail: string | null;
  revokedAt: string | null; revokedByEmail: string | null; revokeReason: string | null; current: boolean;
}
/** GET /platform/organizations/:id/products (197). En N4 solo se LEE: los cambios no están habilitados. */
export interface OrganizationProducts {
  care: boolean; network: boolean; networkAvailable: boolean; carePendingOperations: Record<string, number> | null;
  history: { product: string; enabled: boolean; reason: string; occurredAt: string; actorEmail: string | null }[];
}

/** Tope de filas de las listas de Central (198: LIMIT 200). */
export const LIST_CAP = 200;
export const isTruncated = (rows: readonly unknown[] | null | undefined) => (rows?.length ?? 0) >= LIST_CAP;

// ------------------------------------------------------------------------------------------------ etiquetas
export const CENTRAL_OFFER_STATUSES: readonly CentralOfferStatus[] = ["PUBLISHED", "PAUSED", "FILLED", "CLOSED", "EXPIRED"];
export type Tone = "info" | "action" | "success" | "muted" | "danger";
export const OFFER_TONE: Record<string, Tone> = { PUBLISHED: "info", PAUSED: "action", FILLED: "success", CLOSED: "muted", EXPIRED: "muted" };
export const offerStatusLabel = (s: string) => (OFFER_STATUS_LABELS as Record<string, string>)[s] ?? "Estado desconocido";
export const CENTRAL_PAUSED_LABELS: Record<CentralPausedReason, string> = {
  REPORTS: "Retenida por reportes",
  CENTRAL: "Retenida por ETNARA Central",
  IDENTITY: "Identidad de la organización no vigente",
  NETWORK_OFF: "Network desactivado para la organización",
  SUSPENDED: "Organización suspendida",
  ORGANIZATION: "Pausada por la organización",
};
export const pausedLabel = (r: string | null | undefined) => (r ? (CENTRAL_PAUSED_LABELS as Record<string, string>)[r] ?? "Motivo desconocido" : null);
export const reportReasonLabel = (r: string) => REPORT_REASONS.find((x) => x.value === r)?.label ?? "Motivo desconocido";
export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = { PENDING: "Pendiente", UPHELD: "Mantenido", DISMISSED: "Descartado" };
export const reportStatusLabel = (s: string) => (REPORT_STATUS_LABELS as Record<string, string>)[s] ?? "Estado desconocido";
export const EVIDENCE_TYPES: ReadonlyArray<{ value: EvidenceType; label: string; required: boolean }> = [
  { value: "MERCHANT_REGISTRY", label: "Registro de Comerciante", required: true },
  { value: "REPRESENTATIVE_ID", label: "Identificación del representante autorizado", required: true },
  { value: "LEGAL_ENTITY_REGISTRY", label: "Registro de la entidad (Departamento de Estado)", required: false },
  { value: "LICENSE", label: "Licencia de operación", required: false },
];
export const evidenceLabel = (t: string) => EVIDENCE_TYPES.find((e) => e.value === t)?.label ?? "Evidencia desconocida";

const TZ = "America/Puerto_Rico";
/** Fecha sin hora del servidor («2027-03-01»): se muestra tal cual, sin pasar por la zona del dispositivo. */
export function formatDay(day: string | null | undefined): string {
  if (!day || !/^\d{4}-\d{2}-\d{2}/.test(day)) return "—";
  const [y, m, d] = day.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("es-PR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}
export function formatInstant(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("es-PR", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ }).format(new Date(iso));
}
/** Reportes: solo el día (sin hora), para no facilitar cruces de horas que acerquen a quien reportó. */
export function formatReportDay(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("es-PR", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }).format(new Date(iso));
}
export const centralPayLabel = (o: Pick<CentralOffer, "payType" | "payAmountCents">) => `${formatMoney(o.payAmountCents)} ${o.payType === "HOURLY" ? "por hora" : "por turno"}`;

// ------------------------------------------------------------------------------------------------ motivos
export const REASON_MIN = 10;
export const REASON_MAX = 300;
/** Motivo de Central (pausar, reanudar, cerrar, revocar): 10–300 caracteres tras recortar, como exige el servidor. */
export function reasonProblem(reason: string): string | null {
  const n = reason.trim().length;
  if (n < REASON_MIN) return `Escribe el motivo (mínimo ${REASON_MIN} caracteres; llevas ${n}).`;
  if (n > REASON_MAX) return `El motivo no puede pasar de ${REASON_MAX} caracteres.`;
  return null;
}
/** 212: con auditV2 el servidor registra el motivo (con quién y el resultado) y no admite datos de contacto. */
export const REASON_STORED =
  "El motivo queda registrado en la auditoría de Central con tu usuario, la fecha y el resultado que decida el servidor. No escribas nombres, teléfonos, correos ni otros datos de quien reportó ni de la cuidadora.";
// ------------------------------------------------------------------------------------------------ 214 · motivos por categoría
/** Textos idénticos a los del servidor (app_network_reason_label): el texto que guarda el servidor empieza por ellos. */
export const REASON_CODE_LABELS: Record<string, string> = {
  PAGO_ENGANOSO: "Pago o condiciones engañosas", CONTENIDO_INAPROPIADO: "Contenido inapropiado o discriminatorio",
  DATOS_CONTACTO: "Datos de contacto fuera de la plataforma", INFORMACION_FALSA: "Información falsa o incompleta",
  IDENTIDAD_EN_REVISION: "Identidad de la organización en revisión", A_PETICION_ORGANIZACION: "A petición de la organización",
  REVISION_SIN_PROBLEMAS: "Revisión completada sin problemas", CORREGIDA_POR_ORGANIZACION: "La organización corrigió la oferta",
  SIN_EVIDENCIA: "Sin evidencia suficiente tras revisar", NO_INCUMPLE: "La oferta no incumple las normas",
  REPORTE_DUPLICADO: "Reporte duplicado de otro ya revisado", AJUSTE_OPERATIVO: "Ajuste operativo de los límites",
  PREVENCION_ABUSO: "Prevención de abuso o uso indebido", OTRO: "Otro motivo",
};
export type ReasonDecision = "PAUSE" | "RESUME" | "CLOSE" | "UPHELD" | "DISMISSED" | "SET";
/** Las mismas categorías que admite el servidor para cada decisión (el servidor decide: NETWORK_REASON_CODE_INVALID). */
export const REASON_CODES_FOR: Record<ReasonDecision, string[]> = {
  PAUSE: ["PAGO_ENGANOSO", "CONTENIDO_INAPROPIADO", "DATOS_CONTACTO", "INFORMACION_FALSA", "IDENTIDAD_EN_REVISION", "A_PETICION_ORGANIZACION", "OTRO"],
  CLOSE: ["PAGO_ENGANOSO", "CONTENIDO_INAPROPIADO", "DATOS_CONTACTO", "INFORMACION_FALSA", "IDENTIDAD_EN_REVISION", "A_PETICION_ORGANIZACION", "OTRO"],
  RESUME: ["REVISION_SIN_PROBLEMAS", "CORREGIDA_POR_ORGANIZACION", "A_PETICION_ORGANIZACION", "OTRO"],
  UPHELD: ["PAGO_ENGANOSO", "CONTENIDO_INAPROPIADO", "DATOS_CONTACTO", "INFORMACION_FALSA", "OTRO"],
  DISMISSED: ["SIN_EVIDENCIA", "NO_INCUMPLE", "REPORTE_DUPLICADO", "OTRO"],
  SET: ["AJUSTE_OPERATIVO", "PREVENCION_ABUSO", "OTRO"],
};
export const REASON_NOTE_MAX = 200;
export interface ReasonChoice { code: string; note: string }
/** Categoría obligatoria; nota opcional de hasta 200 (obligatoria, de 10 o más, en «Otro motivo») y sin datos de contacto. */
export function reasonChoiceProblem(c: ReasonChoice, decision: ReasonDecision): { code?: string; note?: string } {
  const out: { code?: string; note?: string } = {};
  if (!c.code) out.code = "Elige una categoría.";
  else if (!REASON_CODES_FOR[decision].includes(c.code)) out.code = "Esta categoría no aplica a esta decisión.";
  const n = c.note.trim();
  // Caracteres como los cuenta el servidor (char_length: puntos de código, no unidades UTF-16).
  const len = [...n].length;
  if (len > REASON_NOTE_MAX) out.note = `La nota no puede pasar de ${REASON_NOTE_MAX} caracteres.`;
  else if (c.code === "OTRO" && len < 10) out.note = `Con «Otro motivo», explica en una nota de al menos 10 caracteres (llevas ${len}).`;
  else if (n) { const p = reasonContactProblem(n); if (p) out.note = p.replace("del motivo", "de la nota"); }
  return out;
}
/** Texto que quedará registrado (igual que lo compone el servidor). */
export const reasonChoiceText = (c: ReasonChoice) => `${REASON_CODE_LABELS[c.code] ?? ""}${c.note.trim() ? `. ${c.note.trim()}` : ""}`;
export const REASON_CODES_NOTE =
  "Queda registrado en la auditoría de Central la categoría y, si la escribes, tu nota, con tu usuario, la fecha y el resultado que decida el servidor. La nota no puede llevar nombres, teléfonos, correos ni otros datos de quien reportó ni de la cuidadora.";

/** Comprobación previa de datos de contacto (el servidor decide: NETWORK_REASON_NOT_ALLOWED). */
export function reasonContactProblem(reason: string): string | null {
  const t = reason.toLowerCase();
  if (/[\w.%+-]+@[\w-]+\.[a-z]{2,}/.test(t)) return "Quita el correo del motivo.";
  if (/(^|[^\w])@[\w_.]{2,}/.test(t)) return "Quita el usuario de red social del motivo.";
  if (/(https?:\/\/|www\.)/.test(t)) return "Quita el enlace del motivo.";
  if (/\b(ig|insta|instagram|fb|facebook|tiktok|twitter|telegram|whatsapp|snap|snapchat)\b\s*[:=@-]/.test(t)) return "Quita el usuario de red social del motivo.";
  if (/\barroba\b/.test(t) || /\b[\w-]+\.(com|net|org|pr|io|co|info|app|me|ly)\b/.test(t)) return "Quita el correo o el enlace del motivo.";
  if (/\b(calle|ave|avenida|carr|carretera|urb|urbanización|barrio|apt|apartamento|edif|edificio|km|parcela|cond|condominio)\b\.?[^,;\n]{0,40}[0-9]/.test(t) || /#\s*[0-9]+/.test(t)) return "Quita la dirección del motivo.";
  // Mismo criterio que el servidor (7 cifras o más): también atrapa fechas en cifras.
  if (reason.replace(/[^0-9]/g, "").length >= 7 && /[0-9][0-9 ()./_+-]{5,}[0-9]/.test(reason))
    return "Quita el teléfono o número largo del motivo. Si es una fecha, escríbela con letras (por ejemplo, «14 de dic»).";
  return null;
}
/** A1: sin auditV2, el servidor exige el motivo de las acciones sobre ofertas, pero NO lo guarda. Se dice siempre, sin maquillarlo. */
export const OFFER_REASON_NOT_STORED =
  "El servidor exige este motivo, pero hoy no lo guarda: solo queda registrado qué acción se hizo y quién la hizo (ampliación A1 pendiente). Si necesitas conservarlo, anótalo en el registro interno de ETNARA.";

// ------------------------------------------------------------------------------------------------ acciones sobre ofertas (§4)
export type OfferAction = "PAUSE" | "RESUME" | "CLOSE";
export interface OfferActionOption {
  action: OfferAction;
  label: string;
  /** Efecto exacto según app_platform_network_offer_action, para la confirmación. */
  effect: string;
  /** El servidor puede rechazarla por datos que la lista no trae (se explica antes de confirmar). */
  conditional?: string;
  danger?: boolean;
}

/**
 * Acciones que Central puede pedir para una fila de la lista, según app_platform_network_offer_action (198).
 * - PAUSE: PUBLISHED; PAUSED por IDENTITY / NETWORK_OFF / SUSPENDED (pasa a retenida por Central); EXPIRED con alguna
 *   solicitud ACCEPTED (la lista solo trae el total de solicitudes: si no hay ninguna aceptada, el servidor lo rechaza).
 * - RESUME: solo PAUSED por CENTRAL o REPORTS. Si sigue vigente y la organización está en regla, vuelve a publicarse;
 *   si ya venció o comenzó, VENCE; si la organización no está en regla y sigue vigente, el servidor la rechaza.
 * - CLOSE: PUBLISHED, PAUSED, FILLED, EXPIRED; CLOSED solo si la cerró la organización (la lista no dice quién la cerró).
 */
export function centralOfferActions(o: Pick<CentralOffer, "status" | "pausedReason" | "applications"> & Partial<Pick<CentralOffer, "closedReason" | "acceptedApplications">>): OfferActionOption[] {
  // A9: con un backend que informa aceptadas y quién cerró, no se ofrece lo que el servidor rechazaría ni hace falta avisar.
  const accepted = typeof o.acceptedApplications === "number" ? o.acceptedApplications : null;
  const closedBy = o.closedReason === undefined ? undefined : o.closedReason;
  const out: OfferActionOption[] = [];
  const s = o.status, r = o.pausedReason ?? "";
  // N5C: Central también retiene una oferta en pausa voluntaria de la organización (pasa a retención de Central).
  if (s === "PUBLISHED" || (s === "PAUSED" && ["IDENTITY", "NETWORK_OFF", "SUSPENDED", "ORGANIZATION"].includes(r))) {
    out.push({ action: "PAUSE", label: "Retener (pausar)", effect: s === "PUBLISHED"
      ? "La oferta deja de verse y nadie puede solicitarla. Queda «retenida por ETNARA Central»: la organización no puede reanudarla; solo Central. Se avisa a la organización."
      : "La oferta ya estaba en pausa por un motivo que la organización podría resolver. Pasa a «retenida por ETNARA Central»: la organización ya no podrá reanudarla; solo Central. Se avisa a la organización." });
  } else if (s === "EXPIRED" && (accepted === null ? o.applications > 0 : accepted > 0)) {
    out.push({ action: "PAUSE", label: "Retener (pausar)", effect: "La oferta vencida queda «retenida por ETNARA Central» y sus contrataciones pendientes no se pueden confirmar mientras siga retenida. Se avisa a la organización.",
      conditional: accepted === null ? "Solo se puede si tiene alguna solicitud aceptada por la cuidadora. Esta lista solo muestra el total de solicitudes: si ninguna está aceptada, el servidor lo rechazará." : undefined });
  }
  if (s === "PAUSED" && (r === "CENTRAL" || r === "REPORTS")) {
    out.push({ action: "RESUME", label: "Liberar (reanudar)", effect: "El servidor decide el resultado:\n• Si la oferta sigue vigente y la organización está activa, con Network y con la identidad vigente, vuelve a publicarse.\n• Si ya venció o el turno ya comenzó, pasa a «Vencida» (no se reabre).",
      conditional: "Si sigue vigente pero la organización no está en regla (suspendida, sin Network o sin identidad vigente), el servidor lo rechazará y la oferta seguirá retenida." });
  }
  if (["PUBLISHED", "PAUSED", "FILLED", "EXPIRED"].includes(s)) {
    out.push({ action: "CLOSE", label: "Cerrar por ETNARA", danger: true,
      effect: "La oferta queda «cerrada por ETNARA» y no se puede reabrir. Terminan las solicitudes abiertas, se bloquean los contactos compartidos y se avisa a la organización." });
  } else if (s === "CLOSED" && closedBy === "ORGANIZATION") {
    out.push({ action: "CLOSE", label: "Cerrar por ETNARA (bloquear contactos)", danger: true,
      effect: "La oferta pasa de «cerrada por la organización» a «cerrada por ETNARA»: se bloquean los contactos compartidos de sus contrataciones y se avisa a la organización." });
  } else if (s === "CLOSED" && closedBy === undefined) {
    out.push({ action: "CLOSE", label: "Cerrar por ETNARA (bloquear contactos)", danger: true,
      effect: "La oferta pasa de «cerrada por la organización» a «cerrada por ETNARA»: se bloquean los contactos compartidos de sus contrataciones y se avisa a la organización.",
      conditional: "Solo se puede si la cerró la organización. La lista no dice quién la cerró: si ya la cerró ETNARA, el servidor lo rechazará." });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ moderación (§4)
export function upheldEffect(r: Pick<CentralReport, "offerTitle" | "offerStatus" | "pendingForOffer">): string {
  const others = Math.max(0, r.pendingForOffer - 1);
  const close = r.offerStatus === "CLOSED"
    ? "Si la oferta la había cerrado la organización, pasa a «cerrada por ETNARA» y se bloquean sus contactos; si ya la cerró ETNARA, no cambia."
    : "La oferta se cierra («cerrada por ETNARA»): terminan sus solicitudes abiertas, se bloquean los contactos y se avisa a la organización. No se puede reabrir.";
  return `${close} ${others > 0 ? `También se marcan como mantenidos los otros ${others} reportes pendientes de esta oferta.` : "Es el único reporte pendiente de esta oferta."}`;
}
export function dismissedEffect(r: Pick<CentralReport, "offerStatus">, threshold: number | null): string {
  const base = "Se descarta solo este reporte. Los demás reportes de la oferta siguen pendientes.";
  if (r.offerStatus !== "PAUSED") return `${base} La oferta no cambia.`;
  return `${base} Si la oferta está retenida por reportes y las personas distintas que la reportaron (con reportes que cuentan para la pausa) quedan por debajo del umbral${threshold ? ` (${threshold})` : ""}, el servidor la vuelve a publicar si sigue vigente y la organización está en regla, o la pasa a «Vencida» si su plazo ya pasó. Si no, sigue retenida.`;
}
export interface ReportGroup { offerId: string; offerTitle: string; organizationName: string; offerStatus: string; reports: CentralReport[]; countsForPause: number }
/** Agrupa los reportes por oferta (orden de la lista del servidor: el más reciente primero). */
export function groupReports(list: readonly CentralReport[]): ReportGroup[] {
  const map = new Map<string, ReportGroup>();
  for (const r of list) {
    const g = map.get(r.offerId) ?? { offerId: r.offerId, offerTitle: r.offerTitle, organizationName: r.organizationName, offerStatus: r.offerStatus, reports: [], countsForPause: 0 };
    g.reports.push(r);
    if (r.countsForPause) g.countsForPause += 1;
    map.set(r.offerId, g);
  }
  return [...map.values()];
}

// ------------------------------------------------------------------------------------------------ protección de quien reporta (§5)
export const REDACTED = "[dato oculto]";
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const NAME_LEAD = /(^|[^\p{L}])((?:me llamo|mi nombre(?: es)?|soy(?: (?:la|el))?|firmad[oa]|att\.?|atentamente|saludos)[:,]?\s+)((?:[\p{L}.'’-]+)(?:\s+[\p{L}.'’-]+){0,9})/giu;
const TITLE = /^(?:sr|sra|srta|dr|dra|lcd[oa]|lic)\.$/i;
const PARTICLE = /^(?:de|del|la|las|los)$/;
const UPPER_START = /^\p{Lu}/u;
/**
 * Nota del reporte: la escribió quien reportó y puede identificarle. Se ocultan correos, enlaces, usuarios (@…),
 * teléfonos, números largos (licencias, seguro social, cuentas; no las fechas) y el nombre con mayúscula tras «me llamo»,
 * «soy», «mi nombre (es)», «firmado», «att.», «atentamente» o «saludos» (con o sin «:» o «,»).
 * Es un filtro de la pantalla: no garantiza que no quede ningún dato (un nombre suelto no se puede detectar).
 */
export function redactReporterNote(note: string | null | undefined): { text: string | null; redacted: boolean } {
  if (!note) return { text: null, redacted: false };
  let t = note;
  t = t
    .replace(/[\w.%+-]+@[\w-]+(?:\.[\w-]+)+/g, REDACTED)                    // correo
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, REDACTED)                      // enlace
    .replace(/(^|[^\w])@[\w_.]{2,}/g, (_m, lead: string) => `${lead}${REDACTED}`) // usuario de red social
    .replace(/\+?\d[\d\s().-]{5,}\d/g, (m) => (DATE_ONLY.test(m) ? m : REDACTED)) // teléfono o número largo (no fechas AAAA-MM-DD)
    .replace(/\b[A-Za-z]{0,3}\d{5,}[A-Za-z]{0,3}\b/g, REDACTED);             // licencia, cuenta o referencia (5+ dígitos)
  // Nombre tras una presentación o firma («soy», «me llamo», «firmado:», «atentamente,», en mayúsculas o no). Solo se
  // ocultan palabras que empiezan con MAYÚSCULA (con tratamiento y partículas «de», «del», «la», «y»…): «Soy enfermera»
  // no se toca y «SOY ANA PEREZ» sí.
  t = t.replace(NAME_LEAD, (m: string, pre: string, lead: string, rest: string) => {
    const tokens = rest.split(/(\s+)/);
    let end = 0, words = 0;
    for (let i = 0; i < tokens.length; i += 2) {
      const w = tokens[i];
      if (TITLE.test(w) && words === 0) { end = i + 1; continue; }
      if (PARTICLE.test(w) && words > 0) {
        // Partículas encadenadas («de la Cruz»): se saltan si después viene una palabra con mayúscula.
        let j = i;
        while (j < tokens.length && PARTICLE.test(tokens[j])) j += 2;
        if (j < tokens.length && UPPER_START.test(tokens[j])) continue;
        break;
      }
      if (!UPPER_START.test(w) || words >= 6) break;
      words += 1; end = i + 1;
      if (/[.,;:!?]$/.test(w) && !TITLE.test(w)) break; // la palabra cierra la frase: no se sigue
    }
    if (words === 0) return m;
    const last = tokens[end - 1] ?? "";
    const dot = /[.,;:!?]$/.test(last) && !TITLE.test(last) ? last.slice(-1) : ""; // conserva la puntuación de la frase
    return `${pre}${lead}${REDACTED}${dot}${tokens.slice(end).join("")}`;
  });
  return { text: t, redacted: t !== note };
}
export const NOTE_WARNING =
  "Texto escrito por quien reportó: puede contener opiniones y datos que le identifiquen. Ocultamos correos, enlaces, usuarios, teléfonos y números largos, pero no todo se puede detectar. No lo copies ni lo compartas con la organización.";

// ------------------------------------------------------------------------------------------------ identidad (§2, C4)
export interface EvidenceDraft { type: EvidenceType | ""; issuer: string; refLast4: string; expiresOn: string }
export const EMPTY_EVIDENCE: EvidenceDraft = { type: "", issuer: "", refLast4: "", expiresOn: "" };
export const initialEvidence = (): EvidenceDraft[] => [
  { ...EMPTY_EVIDENCE, type: "MERCHANT_REGISTRY" }, { ...EMPTY_EVIDENCE, type: "REPRESENTATIVE_ID" },
];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/**
 * Validación fija del formulario (la misma forma que exige evidenceSchema y app_platform_network_verify_identity).
 * Lo que depende del día (vencida o a más de 5 años) lo decide el servidor: aquí no se usa el reloj del dispositivo.
 */
export function identityProblems(rows: readonly EvidenceDraft[], expiresOn: string): string[] {
  const p: string[] = [];
  if (rows.length < 1 || rows.length > 6) p.push("Incluye entre 1 y 6 evidencias.");
  rows.forEach((r, i) => {
    const n = `Evidencia ${i + 1}`;
    if (!r.type) p.push(`${n}: elige el tipo.`);
    const issuer = r.issuer.trim().length;
    if (issuer < 2 || issuer > 120) p.push(`${n}: escribe quién la emite (2 a 120 caracteres).`);
    if (!/^[A-Za-z0-9]{0,4}$/.test(r.refLast4)) p.push(`${n}: solo los últimos 4 caracteres (letras o números), nunca el número completo.`);
    if (r.expiresOn && !DAY.test(r.expiresOn)) p.push(`${n}: la fecha de vencimiento no es válida.`);
  });
  if (!rows.some((r) => r.type === "MERCHANT_REGISTRY")) p.push("Falta el Registro de Comerciante (obligatorio).");
  if (!rows.some((r) => r.type === "REPRESENTATIVE_ID")) p.push("Falta la identificación del representante autorizado (obligatoria).");
  if (expiresOn && !DAY.test(expiresOn)) p.push("La fecha de vencimiento de la verificación no es válida.");
  if (!expiresOn && !rows.some((r) => r.expiresOn)) p.push("Indica cuándo vence la verificación o el vencimiento de alguna evidencia: toda verificación tiene que vencer (como máximo a 5 años).");
  return p;
}
/** Cuerpo exacto para POST …/network-identity (sin campos vacíos que el servidor rechazaría). */
export function identityPayload(rows: readonly EvidenceDraft[], expiresOn: string) {
  return {
    evidence: rows.map((r) => ({ type: r.type, issuer: r.issuer.trim(), refLast4: r.refLast4 || null, expiresOn: r.expiresOn || null })),
    expiresOn: expiresOn || null,
  };
}
export const currentIdentity = (items: readonly IdentityRecord[] | null) => items?.find((i) => i.current) ?? null;

// ------------------------------------------------------------------------------------------------ límites (C6)
export const SETTINGS_RANGES = {
  maxActiveOffersPerOrg: { min: 1, max: 500, label: "Ofertas activas por organización", help: "Publicadas o en pausa. Se comprueba al publicar: bajarlo no cierra ni pausa las ofertas que ya hay; solo impide publicar más hasta quedar por debajo." },
  maxActiveApplicationsPerCaregiver: { min: 1, max: 200, label: "Solicitudes activas por cuidadora", help: "Enviadas, en revisión, seleccionadas o aceptadas. Se comprueba al solicitar: bajarlo no retira solicitudes existentes." },
  reportPauseThreshold: { min: 1, max: 20, label: "Reportes para retener una oferta", help: "Personas distintas con cuentas de más de 48 h. Se aplica en el próximo reporte: bajarlo no retiene ofertas por sí solo y subirlo no libera las que ya están retenidas." },
} as const;
export type SettingsKey = keyof typeof SETTINGS_RANGES;
export function settingsProblems(v: Record<SettingsKey, string>): string[] {
  return (Object.keys(SETTINGS_RANGES) as SettingsKey[]).flatMap((k) => {
    const { min, max, label } = SETTINGS_RANGES[k];
    const n = Number(v[k]);
    return /^\d+$/.test(v[k].trim()) && n >= min && n <= max ? [] : [`${label}: un número entero entre ${min} y ${max}.`];
  });
}
export const settingsPayload = (v: Record<SettingsKey, string>) => ({
  maxActiveOffersPerOrg: Number(v.maxActiveOffersPerOrg), maxActiveApplicationsPerCaregiver: Number(v.maxActiveApplicationsPerCaregiver), reportPauseThreshold: Number(v.reportPauseThreshold),
});

// ------------------------------------------------------------------------------------------------ indicadores (§6)
export interface Indicator { label: string; value: number; partial: boolean; text: string }
/**
 * Indicadores calculados en la pantalla con las listas existentes. Si una lista llega a 200 filas está truncada:
 * el número se marca «200 o más» o «al menos N» y no se extrapola.
 */
export function centralIndicators(offers: readonly CentralOffer[], pending: readonly CentralReport[]) {
  const offersCut = isTruncated(offers), reportsCut = isTruncated(pending);
  const ind = (label: string, value: number, partial: boolean, total = false): Indicator =>
    ({ label, value, partial, text: partial ? (total ? `${LIST_CAP} o más` : `al menos ${value}`) : String(value) });
  const byStatus = CENTRAL_OFFER_STATUSES.map((s) => ind(offerStatusLabel(s), offers.filter((o) => o.status === s).length, offersCut));
  const pausedBy = (Object.keys(CENTRAL_PAUSED_LABELS) as CentralPausedReason[])
    .map((r) => ind(CENTRAL_PAUSED_LABELS[r], offers.filter((o) => o.status === "PAUSED" && o.pausedReason === r).length, offersCut))
    .filter((i) => i.value > 0);
  const reasons = REPORT_REASONS.map((r) => ind(r.label, pending.filter((p) => p.reason === r.value).length, reportsCut)).filter((i) => i.value > 0);
  return {
    offersCut, reportsCut,
    totalOffers: ind("Ofertas visibles (sin borradores)", offers.length, offersCut, true),
    byStatus, pausedBy, reasons,
    offersWithReports: ind("Ofertas con reportes pendientes", new Set(pending.map((p) => p.offerId)).size, reportsCut),
    pendingReports: ind("Reportes pendientes", pending.length, reportsCut, true),
    countingReports: ind("Pendientes que cuentan para retener", pending.filter((p) => p.countsForPause).length, reportsCut),
    organizations: ind("Organizaciones con ofertas en la lista", new Set(offers.map((o) => o.organizationId)).size, offersCut),
    applications: ind("Solicitudes en esas ofertas (total)", offers.reduce((n, o) => n + (o.applications || 0), 0), offersCut),
  };
}

// ------------------------------------------------------------------------------------------------ errores
export const CENTRAL_MESSAGES: Record<string, string> = {
  PLATFORM_ADMIN_REQUIRED: "Esta sección es solo para ETNARA Central.",
  SESSION_REQUIRED: "Tu sesión terminó. Vuelve a entrar; no se cambió nada.",
  NOT_AVAILABLE: "ETNARA Network (N1) no está disponible en este servidor.",
  NETWORK_ACTION_INVALID: "Esta acción ya no aplica al estado actual de la oferta. Actualizamos la información para que veas su estado real.",
  REASON_REQUIRED: `Escribe un motivo de ${REASON_MIN} a ${REASON_MAX} caracteres.`,
  NETWORK_OFFER_NOT_FOUND: "No encontramos esta oferta.",
  NETWORK_REPORT_NOT_FOUND: "No encontramos este reporte.",
  NETWORK_REPORT_ALREADY_REVIEWED: "Este reporte ya fue revisado (quizá al mantener otro reporte de la misma oferta). Actualizamos la lista.",
  NETWORK_REASON_NOT_ALLOWED: "El motivo no puede llevar teléfonos, correos, enlaces, usuarios, direcciones, datos de salud ni nombres de personas. Escríbelo sin datos de contacto ni personales.",
  SETTINGS_VERSION_REQUIRED: "Vuelve a cargar los límites antes de guardar (el servidor exige la versión que leíste).",
  NETWORK_AUDIT_REQUIRED: "El servidor no permite decisiones sin su registro con motivo. No se cambió nada.",
  NETWORK_AUDIT_CURSOR_EXPIRED: "Pasó más de media hora desde que abriste la auditoría: la volvimos a cargar desde el principio para que no falte nada.",
  NETWORK_REASON_CODE_INVALID: "Esa categoría de motivo no aplica a esta decisión. Elige otra; no se cambió nada.",
  NETWORK_SETTINGS_CHANGED: "Otra persona de Central cambió los límites mientras confirmabas. No se guardó nada: revisa los valores actuales.",
  NETWORK_IDENTITY_EVIDENCE_INVALID: "Revisa las evidencias: el Registro de Comerciante y la identificación del representante son obligatorios, con emisor y, como mucho, los últimos 4 caracteres.",
  NETWORK_IDENTITY_EXPIRY_REQUIRED: "La verificación necesita un vencimiento, como máximo a 5 años desde hoy.",
  NETWORK_IDENTITY_EXPIRED: "La fecha de vencimiento ya pasó: la verificación nacería vencida.",
  NETWORK_IDENTITY_NOT_FOUND: "Esta organización no tiene una verificación vigente que revocar. Actualizamos el historial.",
  PRODUCT_NOT_AVAILABLE_FOR_MODALITY: "ETNARA Network no está disponible para cuidadores independientes.",
  ORGANIZATION_NOT_FOUND: "No encontramos esta organización.",
  INVALID_PAYLOAD: "El servidor rechazó los datos. Revisa el formulario.",
  INVALID_ID: "El enlace no es válido.",
};
export function centralErrorMessage(e: unknown, fallback = "Algo no salió bien. Inténtalo de nuevo."): string {
  const err = e as { status?: number; code?: string; category?: string; word?: string } | undefined;
  if (err?.status === 0) return "Sin conexión. No se cambió nada; inténtalo de nuevo.";
  // 214: el servidor señala la palabra que PARECE un nombre propio con una regla fija (mayúscula a media frase), sin consultar
  // quién está registrado. El mensaje nunca afirma que la palabra pertenezca a alguien.
  if (err?.code === "NETWORK_REASON_NOT_ALLOWED" && (err.category === "NAME" || err.category === "PERSON") && err.word)
    return `«${err.word}» parece un nombre propio. El motivo no puede llevar nombres de personas ni de organizaciones: quítalo o reescribe la frase (los municipios y los meses sí se admiten). No se cambió nada.`;
  if (err?.code && CENTRAL_MESSAGES[err.code]) return CENTRAL_MESSAGES[err.code];
  if (err?.status === 404 && (!err.code || err.code === "NOT_FOUND")) return CENTRAL_MESSAGES.NOT_AVAILABLE;
  if (err?.status === 403) return CENTRAL_MESSAGES.PLATFORM_ADMIN_REQUIRED;
  return fallback;
}
/** Estado de carga de una lista de Central (C8). */
export type LoadProblem = "forbidden" | "unavailable" | "notfound" | "offline" | "error";
export function loadProblemOf(e: unknown): LoadProblem {
  const { status: s, code } = (e as { status?: number; code?: string } | undefined) ?? {};
  if (s === 0) return "offline";
  if (s === 403) return "forbidden";
  // Solo «N1 no disponible» si la ruta no existe (sin código, NOT_FOUND o NOT_AVAILABLE); otro 404 es un recurso que no está.
  if (s === 404) return !code || code === "NOT_FOUND" || code === "NOT_AVAILABLE" ? "unavailable" : "notfound";
  return "error";
}

// ------------------------------------------------------------------------------------------------ aviso a Central
export const NETWORK_CENTRAL_SUMMARIES: Record<string, string> = {
  NETWORK_REPORT_PENDING: "Nuevo reporte de una oferta de trabajo en ETNARA Network",
  // 214 (A5)
  NETWORK_IDENTITY_EXPIRING_CENTRAL: "La identidad verificada de una organización de Network está por vencer",
  NETWORK_IDENTITY_EXPIRED_CENTRAL: "Venció la identidad verificada de una organización de Network: sus ofertas se pausan",
};
export const isNetworkCentralNotice = (type: string) => Object.prototype.hasOwnProperty.call(NETWORK_CENTRAL_SUMMARIES, type);
/** El aviso trae la oferta (network_offer): abre los reportes pendientes de esa oferta. Nunca trae quién reportó. */
export function networkCentralNoticeTarget(entityType: string | null | undefined, entityId: string | null | undefined, type?: string): string {
  if (type === "NETWORK_IDENTITY_EXPIRING_CENTRAL" || type === "NETWORK_IDENTITY_EXPIRED_CENTRAL") return "/platform/network/identidades";
  return entityType === "network_offer" && entityId ? `/platform/network/reportes?oferta=${encodeURIComponent(entityId)}` : "/platform/network/reportes";
}

/** Con Network apagado la tarea periódica (app_network_tick) no vence ofertas ni selecciones. */
export const STORED_STATE_NOTICE =
  "Los estados son los que guarda el servidor. Con Network apagado (SHIFT_BOARD), la tarea periódica no vence ofertas ni selecciones: una oferta puede seguir «Publicada» o «En pausa» aunque su plazo ya haya pasado.";
export const STALE_CODES = ["NETWORK_ACTION_INVALID", "NETWORK_REPORT_ALREADY_REVIEWED", "NETWORK_IDENTITY_NOT_FOUND", "NETWORK_SETTINGS_CHANGED"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const validUuid = (v: string | null | undefined): string | null => (v && UUID.test(v) ? v : null);
/** Sin sesión: nunca se da una acción por hecha. */
export const NO_SESSION = { status: 401, code: "SESSION_REQUIRED" };

/** Recordatorio honesto: el interruptor SHIFT_BOARD no protege las operaciones de Central. */
export const SWITCH_NOTICE =
  "Estas acciones no dependen del interruptor de ETNARA Network (SHIFT_BOARD): funcionan aunque Network esté apagado y tienen efecto inmediato. El interruptor no es una protección para lo que se hace aquí.";
/** N5D: la línea visible del recordatorio fuera del Resumen (el texto completo se despliega). */
export const SWITCH_NOTICE_SHORT = "Efecto inmediato: no depende del interruptor de Network.";

// ------------------------------------------------------------------------------------------------ A3 · auditoría (212)
export const AUDIT_SOURCES = [
  { value: "DECISION", label: "Decisiones de Central" },
  { value: "EVENT", label: "Eventos de organizaciones y del sistema" },
  { value: "IDENTITY", label: "Identidad" },
  { value: "PRODUCT", label: "Productos" },
] as const;
/** N5C (215, capacidad orgDecisions): decisiones de las organizaciones (liberar, pausar, reanudar). */
export const AUDIT_SOURCE_ORGANIZATION = { value: "ORGANIZATION", label: "Decisiones de organizaciones" } as const;
const ACTION_LABELS: Record<string, string> = {
  PAUSE: "Retener (pausar) la oferta", RESUME: "Liberar (reanudar) la oferta", CLOSE: "Cerrar la oferta por ETNARA",
  UPHELD: "Mantener el reporte", DISMISSED: "Descartar el reporte", SET: "Cambiar los límites operativos",
};
const EVENT_LABELS: Record<string, string> = {
  OFFER_CREATED: "La organización creó una oferta", OFFER_UPDATED: "La organización editó un borrador", OFFER_PUBLISHED: "La organización publicó una oferta",
  OFFER_RESUMED: "La organización reanudó una oferta", OFFER_FILLED: "Oferta cubierta", OFFER_EXPIRED: "Oferta vencida",
  OFFER_PAUSED_IDENTITY: "Oferta en pausa por identidad", OFFER_PAUSED_REPORTS: "Oferta retenida por reportes (solo el día)",
  OFFER_CLOSED_ORGANIZATION: "La organización cerró una oferta", OFFER_CLOSED_CENTRAL: "Oferta cerrada por ETNARA", OFFER_CLOSED_FILLED: "Oferta cerrada al cubrirse",
  IDENTITY_EXPIRY_NOTICE: "Aviso de identidad por vencer", APPLICATION_SHORTLIST: "La organización preseleccionó una solicitud",
  APPLICATION_SELECT: "La organización seleccionó una solicitud", APPLICATION_REJECT: "La organización rechazó una solicitud",
  APPLICATION_REJECTED: "Solicitud rechazada", APPLICATION_EXPIRED: "Solicitud vencida", APPLICATION_CLOSED: "Solicitud terminada",
  CENTRAL_PAUSE: "Central retuvo una oferta (anterior a la auditoría: sin motivo)", CENTRAL_RESUME: "Central liberó una oferta (anterior a la auditoría: sin motivo)",
  CENTRAL_CLOSE: "Central cerró una oferta (anterior a la auditoría: sin motivo)", REPORT_UPHELD: "Central mantuvo un reporte (anterior a la auditoría: sin motivo)",
  REPORT_DISMISSED: "Central descartó un reporte (anterior a la auditoría: sin motivo)", SETTINGS_UPDATED: "Central cambió los límites (anterior a la auditoría: sin motivo ni valores)",
  IDENTITY_VERIFIED: "Identidad verificada", IDENTITY_REVOKED: "Identidad revocada", PRODUCT_CARE: "Producto ETNARA Care", PRODUCT_NETWORK: "Producto ETNARA Network",
};
/** Resultado que acompaña al título de una fila. En las decisiones de organizaciones no siempre es un estado de la oferta. */
export function auditResultLabel(i: Pick<AuditItem, "source" | "action" | "result">): string | null {
  if (!i.result) return null;
  if (i.source === "ORGANIZATION") {
    if (i.action === "RELEASE") return "solicitud cerrada; la oferta sigue igual";
    if (i.result === "PAUSED_REPORTS") return "quedó retenida por reportes";
  }
  return offerStatusLabel(i.result);
}
export function auditTitle(i: Pick<AuditItem, "source" | "kind" | "action">): string {
  if (i.source === "DECISION") return ACTION_LABELS[i.action ?? ""] ?? "Decisión de Central";
  if (i.source === "ORGANIZATION") return i.action === "RELEASE" ? "La organización liberó una solicitud aceptada" : i.action === "PAUSE" ? "La organización pausó la oferta" : "La organización reanudó la oferta";
  if (i.source === "PRODUCT") return `${EVENT_LABELS[i.kind] ?? "Producto"} ${i.action === "ENABLED" ? "activado" : "desactivado"}`;
  if (i.kind.startsWith("OFFERS_PAUSED_")) return "Ofertas de la organización en pausa";
  if (i.kind.startsWith("APPLICATION_HIRED_")) return "La organización confirmó una contratación";
  return EVENT_LABELS[i.kind] ?? "Evento de Network";
}
/** Motivo para mostrar: con los datos identificativos ocultos (por si un motivo nombra a alguien). */
export function auditReasonText(i: Pick<AuditItem, "reason" | "reasonMissing" | "source" | "kind">): string | null {
  if (i.reason) return redactReporterNote(i.reason).text;
  if (i.reasonMissing && i.source === "DECISION") return "Sin motivo (decisión de la transición, antes de que el motivo fuera obligatorio).";
  if (i.source === "EVENT" && /^(CENTRAL_|REPORT_(UPHELD|DISMISSED)|SETTINGS_UPDATED)/.test(i.kind)) return "Sin motivo (anterior a la auditoría de Central).";
  return null;
}
export const settingsChangeText = (b: Record<string, number> | null, a: Record<string, number> | null): string | null => {
  if (!b || !a) return null;
  const parts = (Object.keys(SETTINGS_RANGES) as SettingsKey[]).filter((k) => b[k] !== a[k]).map((k) => `${SETTINGS_RANGES[k].label}: ${b[k]} → ${a[k]}`);
  return parts.length ? parts.join(" · ") : "Sin cambios en los valores";
};
export const closedByLabel = (r: string | null | undefined) =>
  r === "ORGANIZATION" ? "Cerrada por la organización" : r === "CENTRAL" ? "Cerrada por ETNARA" : r === "FILLED" ? "Cerrada al cubrirse" : r ? "Cerrada" : null;

// ------------------------------------------------------------------------------------------------ 214 · A5 identidades por vencer
export interface IdentityExpiring {
  organizationId: string; organizationName: string; verificationId: string; expiresOn: string; daysLeft: number;
  alerts: string[];
  /** Avisos a la organización: D30 (lo envía 198) y D7. */
  orgAlerts?: string[]; offersPausedIdentity: number;
}
export const IDENTITY_ALERT_LABELS: Record<string, string> = { D30: "Aviso a 30 días", D7: "Aviso a 7 días", EXPIRED: "Aviso de vencida" };
/** Días contados en la fecha de Puerto Rico (los calcula el servidor). */
export function daysLeftText(d: number): string {
  if (d < 0) return d === -1 ? "Venció ayer" : `Venció hace ${-d} días`;
  if (d === 0) return "Vence hoy (último día vigente)";
  return d === 1 ? "Vence mañana" : `Vence en ${d} días`;
}
export const daysLeftTone = (d: number): Tone => (d < 0 ? "danger" : d <= 7 ? "action" : "info");
/** 214: aviso cuando llegaron registros a lo ya visto (transacciones largas): no se pierden en silencio. */
export const AUDIT_LATE_ROWS =
  "Se registraron decisiones o eventos con una hora que ya pasaste mientras navegabas (una operación tardó en confirmarse). Recarga desde el principio para verlos en su lugar.";
