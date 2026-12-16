/**
 * N3 · ETNARA Network — reglas puras del portal de la organización (sin red, sin React, sin reloj del dispositivo).
 * Contratos: /organizations/:id/network/* del backend N1 (migración 198, commit 84aeac1). Toda autorización vive en el
 * servidor: aquí solo se decide QUÉ ofrecer según los estados que el servidor devuelve; el servidor vuelve a comprobarlo.
 */
import type { CareSetting, PayType } from "./networkRules";

export type OfferStatus = "DRAFT" | "PUBLISHED" | "PAUSED" | "FILLED" | "CLOSED" | "EXPIRED";
export type PausedReason = "REPORTS" | "CENTRAL" | "IDENTITY" | "NETWORK_OFF" | "SUSPENDED" | "ORGANIZATION";
export type OrgApplicationStatus = "SUBMITTED" | "SHORTLISTED" | "SELECTED" | "ACCEPTED" | "HIRED" | "REJECTED" | "WITHDRAWN" | "DECLINED" | "EXPIRED" | "CLOSED";

/** Fila de `app_network_org_offers` (198). */
export interface OrgOffer {
  id: string; status: OfferStatus; title: string; description: string | null; role: string; careSetting: CareSetting; municipality: string;
  startsAt: string; endsAt: string; payType: PayType; payAmountCents: number; estimatedTotalCents: number | null;
  seats: number; seatsTaken: number; hired: number; applicationsOpen: number; requiredCredentialCodes: string[];
  publishedAt: string | null; expiresAt: string | null; pausedReason: PausedReason | null; closedAt: string | null; createdAt: string;
}

/** Fila de `app_network_org_applications` (198). El perfil llega null cuando la solicitud terminó (B4). */
export interface OrgApplication {
  id: string; status: OrgApplicationStatus; createdAt: string; selectedAt: string | null; acceptanceDeadline: string | null;
  acceptedAt: string | null; hiredAt: string | null; hireMode: "IN_ETNARA" | "EXTERNAL" | null; joinConsent: boolean;
  displayName: string | null; residenceMunicipality: string | null; headlineRole: string | null; experienceBand: string | null;
  languages: string[] | null; bio: string | null; credentialsIncluded: number; contactShared: boolean;
}

/** Fila de `app_network_org_application_credentials` (198). Nunca Ley 300 ni antecedentes; solo con la Wallet encendida. */
export interface OrgCredential {
  credentialTypeCode: string; credentialTypeName: string; issuingEntityName: string | null; issuedAt: string | null; expiresAt: string | null;
  status: string; verifiedByOrganization: boolean;
}

/** Cuerpo de crear/editar borrador (offerSchema estricto de 198). */
export interface OfferInput {
  title: string; description: string | null; role: string; careSetting: CareSetting; municipality: string;
  startsAt: string; endsAt: string; payType: PayType; payAmountCents: number; seats: number; requiredCredentialCodes: string[];
}

export const OFFER_ROLES = ["Cuidador/a", "Acompañante", "Asistente de cuidado personal", "Cuidado nocturno", "Relevo (respiro familiar)"] as const;
/**
 * Códigos que el servidor acepta como requisito: `credential_types` con `wallet_enabled` (198, save_offer). La migración
 * 191 apaga LEY_300, BACKGROUND_CHECK e INTERNAL_TRAINING, así que no se ofrecen (el servidor respondería
 * NETWORK_OFFER_CREDENTIAL_INVALID). Si ETNARA habilita otro tipo, hay que añadirlo aquí.
 */
export const REQUIRABLE_CODES = ["CPR", "BLS", "IDENTITY", "PROFESSIONAL_LICENSE"] as const;

export const OFFER_STATUS_LABELS: Record<OfferStatus, string> = {
  DRAFT: "Borrador", PUBLISHED: "Publicada", PAUSED: "En pausa", FILLED: "Cubierta", CLOSED: "Cerrada", EXPIRED: "Vencida",
};
export const PAUSED_REASON_LABELS: Record<PausedReason, string> = {
  REPORTS: "Recibió reportes y ETNARA la está revisando. No puedes reanudarla tú: si ETNARA la reanuda, volverá a «Publicadas». Para proteger a quien reporta, el aviso de esta pausa llega en la siguiente ventana (7:00 a. m. o 5:00 p. m.), no en el momento.",
  CENTRAL: "ETNARA la pausó para revisarla. No puedes reanudarla tú: si ETNARA la reanuda, volverá a «Publicadas».",
  IDENTITY: "La identidad verificada de tu organización no está vigente. Cuando ETNARA la renueve, podrás reanudarla.",
  NETWORK_OFF: "ETNARA Network estuvo desactivado para tu organización. Si ya está activo, puedes reanudarla.",
  SUSPENDED: "Tu organización estuvo suspendida. Si ya está activa, puedes reanudarla.",
  // N5C (215)
  ORGANIZATION: "La pausaste tú. Puedes reanudarla mientras siga vigente, si tu organización cumple las condiciones de ETNARA y no supera el máximo de ofertas activas.",
};
/** N5C (215): lo que admite el backend para el portal de la organización. Ausente = backend anterior (sin pausa ni liberación). */
export interface OrgCapabilities { orgPause: boolean; release: boolean; decisions: boolean }
export const NO_ORG_CAPABILITIES: OrgCapabilities = { orgPause: false, release: false, decisions: false };
export const orgCapabilitiesOf = (c: Partial<OrgCapabilities> | null | undefined): OrgCapabilities =>
  ({ orgPause: c?.orgPause === true, release: c?.release === true, decisions: c?.decisions === true });
/** Categorías de la organización: las mismas que admite el servidor. La cuidadora liberada ve SOLO la categoría. */
export const ORG_REASON_LABELS: Record<string, string> = {
  TURNO_CUBIERTO: "La organización cubrió el turno de otra forma", SERVICIO_CAMBIO: "El servicio se canceló o cambió",
  REQUISITOS: "No se cumplen los requisitos del puesto", COORDINACION: "No fue posible coordinar el turno",
  REVISION_INTERNA: "Revisión interna de la oferta", PAUSA_TEMPORAL: "Pausa temporal de la organización", OTRO_ORG: "Otro motivo de la organización",
};
export const ORG_REASON_CODES = {
  RELEASE: ["TURNO_CUBIERTO", "SERVICIO_CAMBIO", "REQUISITOS", "COORDINACION", "OTRO_ORG"],
  PAUSE: ["REVISION_INTERNA", "SERVICIO_CAMBIO", "PAUSA_TEMPORAL", "OTRO_ORG"],
} as const;
export const ORG_NOTE_MAX = 300;
/** Categoría obligatoria; nota interna opcional (10–300; obligatoria en «Otro motivo»), contada como el servidor. */
export function orgReasonProblem(action: "RELEASE" | "PAUSE", code: string, note: string): { code?: string; note?: string } {
  const out: { code?: string; note?: string } = {};
  if (!code) out.code = "Elige un motivo.";
  else if (!(ORG_REASON_CODES[action] as readonly string[]).includes(code)) out.code = "Este motivo no aplica.";
  const n = [...note.trim()].length;
  if (n > ORG_NOTE_MAX) out.note = `La nota no puede pasar de ${ORG_NOTE_MAX} caracteres.`;
  else if (code === "OTRO_ORG" && n < 10) out.note = `Con «Otro motivo», explica en una nota de al menos 10 caracteres (llevas ${n}).`;
  else if (n > 0 && n < 10) out.note = "La nota, si la escribes, debe tener al menos 10 caracteres.";
  return out;
}
export interface OrgDecision {
  id: number; occurredAt: string; actorEmail: string | null; action: "RELEASE" | "PAUSE" | "RESUME"; result: string | null;
  applicationId: string | null; reasonCode: string | null; reasonLabel: string | null; reason: string | null; notified: number;
}
export const ORG_DECISION_LABELS: Record<string, string> = { RELEASE: "Liberaste una solicitud aceptada", PAUSE: "Pausaste la oferta", RESUME: "Reanudaste la oferta" };

/** Pestañas de la lista de ofertas. */
export const OFFER_TABS = [
  { id: "drafts", label: "Borradores", statuses: ["DRAFT"] },
  { id: "published", label: "Publicadas", statuses: ["PUBLISHED"] },
  { id: "paused", label: "En pausa", statuses: ["PAUSED"] },
  { id: "filled", label: "Cubiertas", statuses: ["FILLED"] },
  { id: "ended", label: "Cerradas y vencidas", statuses: ["CLOSED", "EXPIRED"] },
] as const satisfies ReadonlyArray<{ id: string; label: string; statuses: readonly OfferStatus[] }>;
export type OfferTab = (typeof OFFER_TABS)[number]["id"];
export const offersInTab = (offers: OrgOffer[], tab: OfferTab) => {
  const statuses = OFFER_TABS.find((t) => t.id === tab)?.statuses as readonly string[] | undefined;
  return offers.filter((o) => statuses?.includes(o.status));
};

/**
 * Acciones sobre una oferta, solo según su estado en el servidor (198):
 * - editar y publicar: solo borradores (`NETWORK_OFFER_NOT_EDITABLE`); publicar exige además identidad verificada;
 * - reanudar: solo pausas por identidad, Network apagado o suspensión (las de reportes o Central son de ETNARA);
 * - cerrar: borrador, publicada, en pausa o cubierta (`app_network_close_offer_internal`);
 * - duplicar como borrador: siempre (crea una oferta nueva; nada de la original pasa a la copia salvo sus datos).
 */
export function offerActions(o: Pick<OrgOffer, "status" | "pausedReason">, identityVerified: boolean, caps: OrgCapabilities = NO_ORG_CAPABILITIES) {
  return {
    // N5C: pausa voluntaria solo de una publicada (nunca sustituye una retención); reanudarla con el backend de N5C.
    pause: caps.orgPause && o.status === "PUBLISHED",
    edit: o.status === "DRAFT",
    publish: o.status === "DRAFT" && identityVerified,
    publishBlockedByIdentity: o.status === "DRAFT" && !identityVerified,
    resume: o.status === "PAUSED" && (o.pausedReason === "IDENTITY" || o.pausedReason === "NETWORK_OFF" || o.pausedReason === "SUSPENDED"
      || (caps.orgPause && o.pausedReason === "ORGANIZATION")),
    close: o.status === "DRAFT" || o.status === "PUBLISHED" || o.status === "PAUSED" || o.status === "FILLED",
    duplicate: true,
    applications: o.status !== "DRAFT",
  };
}

const LIVE: ReadonlyArray<OrgApplicationStatus> = ["SUBMITTED", "SHORTLISTED", "SELECTED", "ACCEPTED", "HIRED"];
export const profileVisible = (s: string) => (LIVE as readonly string[]).includes(s);

/**
 * Acciones sobre una solicitud (198, `app_network_org_decide`, `confirm_hire`, `contact`, `application_credentials`):
 * - preseleccionar: SUBMITTED;
 * - seleccionar: SUBMITTED o SHORTLISTED, con la oferta publicada y plazas libres (el servidor bloquea la oferta y recuenta);
 * - rechazar: SUBMITTED, SHORTLISTED o SELECTED;
 * - confirmar contratación: ACCEPTED, con la oferta no pausada ni cerrada;
 * - contacto: solo si ella lo compartió, ACCEPTED o HIRED, con la oferta no pausada (el servidor limita a 30 días tras contratar);
 * - credenciales: solo las incluidas, con la solicitud abierta y la oferta no pausada ni cerrada.
 */
export function applicationActions(a: Pick<OrgApplication, "status" | "contactShared" | "credentialsIncluded">, o: Pick<OrgOffer, "status" | "seats" | "seatsTaken">, identityVerified = true) {
  // offer_block (198): seleccionar, contratar, contacto y credenciales exigen además la identidad verificada vigente.
  const offerUsable = o.status !== "PAUSED" && o.status !== "CLOSED" && identityVerified;
  return {
    shortlist: a.status === "SUBMITTED",
    select: (a.status === "SUBMITTED" || a.status === "SHORTLISTED") && o.status === "PUBLISHED" && o.seatsTaken < o.seats && identityVerified,
    selectBlockedFull: (a.status === "SUBMITTED" || a.status === "SHORTLISTED") && o.status === "PUBLISHED" && o.seatsTaken >= o.seats,
    reject: a.status === "SUBMITTED" || a.status === "SHORTLISTED" || a.status === "SELECTED",
    hire: a.status === "ACCEPTED" && offerUsable,
    contact: a.contactShared && (a.status === "ACCEPTED" || a.status === "HIRED") && o.status !== "PAUSED" && identityVerified,
    credentials: a.credentialsIncluded > 0 && (a.status === "SUBMITTED" || a.status === "SHORTLISTED" || a.status === "SELECTED" || a.status === "ACCEPTED") && offerUsable,
    blockedByIdentity: !identityVerified && (a.status === "SUBMITTED" || a.status === "SHORTLISTED" || a.status === "SELECTED" || a.status === "ACCEPTED" || (a.contactShared && a.status === "HIRED")),
  };
}

/** Modo de contratación fijado por el servidor: al aceptar (`joinConsent`) y al contratar (`hireMode`). */
export function hireModeOf(a: Pick<OrgApplication, "status" | "joinConsent" | "hireMode">): "IN_ETNARA" | "EXTERNAL" | null {
  if (a.status === "HIRED") return a.hireMode;
  if (a.status === "ACCEPTED") return a.joinConsent ? "IN_ETNARA" : "EXTERNAL";
  return null;
}

/** Aviso previo (no autoriza nada): aceptó unirse pero la organización ya no tiene Care según /me. El servidor decide. */
export const hireModeConflictLikely = (a: Pick<OrgApplication, "status" | "joinConsent" | "hireMode">, careKnownOff: boolean) =>
  careKnownOff && hireModeOf(a) === "IN_ETNARA" && a.status === "ACCEPTED";

/** Estado de la solicitud para la organización. La selección NUNCA se presenta como contratación. */
export const ORG_APPLICATION_LABELS: Record<OrgApplicationStatus, { label: string; tone: "info" | "action" | "success" | "muted" }> = {
  SUBMITTED: { label: "Nueva", tone: "info" },
  SHORTLISTED: { label: "Preseleccionada", tone: "info" },
  SELECTED: { label: "Seleccionada · esperando su respuesta", tone: "action" },
  ACCEPTED: { label: "Aceptó · confirma la contratación", tone: "action" },
  HIRED: { label: "Contratación confirmada", tone: "success" },
  REJECTED: { label: "No seleccionada", tone: "muted" },
  WITHDRAWN: { label: "Retirada por la cuidadora", tone: "muted" },
  DECLINED: { label: "Rechazó la selección", tone: "muted" },
  EXPIRED: { label: "Venció", tone: "muted" },
  CLOSED: { label: "Cerrada", tone: "muted" },
};
export const orgApplicationLabel = (s: string) => ORG_APPLICATION_LABELS[s as OrgApplicationStatus] ?? { label: "Estado desconocido", tone: "muted" as const };

export const APPLICATION_GROUPS = [
  { id: "new", label: "Nuevas", statuses: ["SUBMITTED"] },
  { id: "shortlisted", label: "Preseleccionadas", statuses: ["SHORTLISTED"] },
  { id: "selected", label: "Seleccionadas", statuses: ["SELECTED"] },
  { id: "accepted", label: "Aceptadas", statuses: ["ACCEPTED"] },
  { id: "hired", label: "Contratadas", statuses: ["HIRED"] },
  { id: "ended", label: "Terminadas", statuses: ["REJECTED", "WITHDRAWN", "DECLINED", "EXPIRED", "CLOSED"] },
] as const;

export const EXPERIENCE_LABELS: Record<string, string> = {
  LESS_THAN_1: "Menos de 1 año", "1_2": "1 a 2 años", "3_5": "3 a 5 años", "6_10": "6 a 10 años", MORE_THAN_10: "Más de 10 años",
};

// ------------------------------------------------------------------------------------------------ formulario
/** Puerto Rico no cambia de hora: fecha y hora locales → ISO con -04:00. */
export function prDateTimeToIso(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  return `${date}T${time}:00-04:00`;
}
export function isoToPrParts(iso: string | null | undefined): { date: string; time: string } {
  if (!iso) return { date: "", time: "" };
  const d = new Date(new Date(iso).getTime() - 4 * 3600_000);
  return { date: d.toISOString().slice(0, 10), time: d.toISOString().slice(11, 16) };
}
/** «18.50» → 1850. Acepta coma decimal. null si no es un monto válido. */
export function parseMoneyToCents(raw: string): number | null {
  const t = raw.trim().replace(/\$/g, "").replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}
export const centsToInput = (cents: number | null | undefined) => (cents === null || cents === undefined ? "" : (cents / 100).toFixed(2));

/** Total que calculará el servidor (198, save_offer): por hora × duración, redondeado; por turno, el monto. Solo se muestra. */
export function estimateTotalCents(payType: PayType, payAmountCents: number | null, startsAt: string | null, endsAt: string | null): number | null {
  if (payAmountCents === null) return null;
  if (payType === "PER_SHIFT") return payAmountCents;
  if (!startsAt || !endsAt) return null;
  const hours = (Date.parse(endsAt) - Date.parse(startsAt)) / 3_600_000;
  if (!Number.isFinite(hours) || hours <= 0) return null;
  return Math.round(payAmountCents * hours);
}

export interface OfferDraftForm {
  title: string; description: string; role: string; careSetting: CareSetting | ""; municipality: string;
  startDate: string; startTime: string; endDate: string; endTime: string; payType: PayType; payAmount: string; seats: string; requiredCredentialCodes: string[];
}

/**
 * Revisión del formulario antes de enviarlo. Replica los límites FIJOS de 198 (longitudes, monto, plazas, duración ≤ 24 h)
 * para avisar a tiempo; los límites que dependen de la hora actual (≥ 1 h y ≤ 180 días) los decide solo el servidor
 * (NETWORK_OFFER_SCHEDULE_INVALID), para no depender del reloj del dispositivo.
 */
export function validateOfferForm(f: OfferDraftForm): { ok: true; input: OfferInput } | { ok: false; errors: Partial<Record<keyof OfferDraftForm, string>> } {
  const errors: Partial<Record<keyof OfferDraftForm, string>> = {};
  const title = f.title.trim();
  if (title.length < 5 || title.length > 80) errors.title = "Entre 5 y 80 caracteres.";
  if (f.description.length > 1000) errors.description = "Máximo 1000 caracteres.";
  if (!(OFFER_ROLES as readonly string[]).includes(f.role)) errors.role = "Elige un puesto.";
  if (!f.careSetting) errors.careSetting = "Elige el lugar de trabajo.";
  if (f.municipality.trim().length < 2) errors.municipality = "Elige el municipio.";
  const startsAt = prDateTimeToIso(f.startDate, f.startTime);
  const endsAt = prDateTimeToIso(f.endDate, f.endTime);
  if (!startsAt) errors.startDate = "Indica la fecha y la hora de inicio.";
  if (!endsAt) errors.endDate = "Indica la fecha y la hora de fin.";
  if (startsAt && endsAt) {
    const h = (Date.parse(endsAt) - Date.parse(startsAt)) / 3_600_000;
    if (!(h > 0)) errors.endDate = "El fin tiene que ser después del inicio.";
    else if (h > 24) errors.endDate = "Un turno dura como máximo 24 horas.";
  }
  const cents = parseMoneyToCents(f.payAmount);
  if (cents === null || cents < 100 || cents > 10_000_000) errors.payAmount = "Indica un monto entre $1.00 y $100,000.00.";
  const seats = Number(f.seats);
  if (!Number.isInteger(seats) || seats < 1 || seats > 20) errors.seats = "Entre 1 y 20 plazas.";
  if (f.requiredCredentialCodes.length > 10) errors.requiredCredentialCodes = "Máximo 10 credenciales.";
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, input: {
    title, description: f.description.trim() ? f.description.trim() : null, role: f.role, careSetting: f.careSetting as CareSetting,
    municipality: f.municipality, startsAt: startsAt!, endsAt: endsAt!, payType: f.payType, payAmountCents: cents!, seats,
    requiredCredentialCodes: [...new Set(f.requiredCredentialCodes)],
  } };
}

export const EMPTY_FORM: OfferDraftForm = {
  title: "", description: "", role: "", careSetting: "", municipality: "", startDate: "", startTime: "", endDate: "", endTime: "",
  payType: "HOURLY", payAmount: "", seats: "1", requiredCredentialCodes: [],
};

export function formFromOffer(o: OrgOffer): OfferDraftForm {
  const s = isoToPrParts(o.startsAt), e = isoToPrParts(o.endsAt);
  return {
    title: o.title, description: o.description ?? "", role: o.role, careSetting: o.careSetting, municipality: o.municipality,
    startDate: s.date, startTime: s.time, endDate: e.date, endTime: e.time, payType: o.payType, payAmount: centsToInput(o.payAmountCents),
    seats: String(o.seats), requiredCredentialCodes: [...o.requiredCredentialCodes],
  };
}

/**
 * Duplicar como borrador: solo los datos de la oferta. NUNCA solicitudes, contrataciones, consentimientos, estado,
 * plazas ocupadas, fechas de publicación ni historial. Fecha y horario quedan vacíos y la remuneración exige revisión.
 */
export function duplicateForm(o: OrgOffer): OfferDraftForm {
  return { ...formFromOffer(o), startDate: "", startTime: "", endDate: "", endTime: "" };
}

// ------------------------------------------------------------------------------------------------ errores
export const NETWORK_ADMIN_MESSAGES: Record<string, string> = {
  NOT_AVAILABLE: "ETNARA Network todavía no está disponible.",
  PRODUCT_NOT_AVAILABLE: "ETNARA Network no está activo para tu organización.",
  NETWORK_ADMIN_REQUIRED: "Solo la administración de la organización puede gestionar las ofertas de trabajo.",
  NETWORK_FORBIDDEN: "No tienes acceso a las ofertas de trabajo de esta organización.",
  TENANT_ACCESS_DENIED: "No tienes acceso a esta organización.",
  INVALID_PAYLOAD: "Revisa los datos marcados e inténtalo de nuevo.",
  NETWORK_OFFER_SCHEDULE_INVALID: "El horario no es válido: el turno tiene que empezar al menos 1 hora después de ahora y dentro de los próximos 180 días, y durar como máximo 24 horas.",
  NETWORK_OFFER_PAY_REQUIRED: "Indica la remuneración por hora o por turno.",
  NETWORK_OFFER_CREDENTIAL_INVALID: "Alguna credencial requerida no es válida.",
  NETWORK_TEXT_NOT_ALLOWED: "El título o la descripción incluyen datos que no se pueden publicar: teléfonos, correos, enlaces, usuarios de redes sociales, direcciones, diagnósticos o datos de salud, ni nombres de las personas que atiendes. Quítalos para poder guardar.",
  NETWORK_OFFER_NOT_FOUND: "Esta oferta ya no existe.",
  NETWORK_APPLICATION_NOT_FOUND: "Esta solicitud ya no existe.",
  NETWORK_OFFER_NOT_EDITABLE: "Solo se pueden editar o publicar borradores. Para cambiar una oferta publicada, ciérrala y duplícala.",
  NETWORK_OFFER_LIMIT: "Llegaste al máximo de ofertas activas. Cierra alguna para publicar o reanudar otra.",
  NETWORK_DRAFT_LIMIT: "Llegaste al máximo de 100 borradores.",
  NETWORK_IDENTITY_REQUIRED: "La identidad de tu organización tiene que estar verificada y vigente por ETNARA para publicar, seleccionar, ver contactos o credenciales y confirmar contrataciones.",
  NETWORK_OFFER_NOT_RESUMABLE: "Esta oferta no se puede reanudar: ya venció, el turno empezó, la organización no está activa o tiene reportes pendientes.",
  NETWORK_OFFER_NOT_CLOSABLE: "Esta oferta ya no se puede cerrar.",
  NETWORK_APPLICATION_STATE: "La solicitud cambió de estado. Actualiza la página.",
  NETWORK_OFFER_NOT_OPEN: "La oferta ya no recibe selecciones (venció, empezó el turno o está cerrada).",
  NETWORK_OFFER_FULL: "Ya no quedan plazas libres en esta oferta.",
  NETWORK_OFFER_PAUSED: "La oferta está en pausa: no se puede seleccionar, ver el contacto ni confirmar la contratación.",
  NETWORK_ORGANIZATION_UNAVAILABLE: "Tu organización no está activa en ETNARA Network en este momento.",
  NETWORK_JOIN_CONSENT_REQUIRED: "La cuidadora no ha dado su consentimiento para unirse a tu equipo.",
  NETWORK_CREDENTIALS_UNAVAILABLE: "Las credenciales no están disponibles en este momento.",
  NETWORK_CONTACT_NOT_SHARED: "El contacto ya no está disponible: solo se puede ver mientras la solicitud está aceptada y durante 30 días después de confirmar la contratación.",
  PRODUCT_NOT_AVAILABLE_FOR_MODALITY: "ETNARA Network no está disponible para proveedores independientes.",
  // N5C (215)
  NETWORK_OFFER_NOT_PAUSABLE: "Solo puedes pausar una oferta publicada. Si ETNARA la retuvo o está en pausa por otro motivo, no puedes cambiarlo.",
  NETWORK_OFFER_HAS_SELECTIONS: "Hay cuidadoras seleccionadas esperando para responder: no puedes pausar la oferta hasta que respondan, venza su plazo o retires la selección.",
  NETWORK_RATE_LIMITED: "Pausaste y reanudaste esta oferta demasiadas veces en la última hora. Inténtalo más tarde.",
  NETWORK_REASON_CODE_INVALID: "Ese motivo no aplica. Elige otro; no se cambió nada.",
  REASON_REQUIRED: "Revisa el motivo: la nota debe tener de 10 a 300 caracteres (obligatoria con «Otro motivo»).",
};
export function networkAdminErrorMessage(error: unknown, fallback = "Algo no salió bien. Inténtalo de nuevo."): string {
  const e = error as { status?: number; code?: string; category?: string; word?: string; localMessage?: string } | undefined;
  // N5C: validación local del motivo (no se llamó al servidor): el mismo texto que el campo con el error.
  if (e?.code === "LOCAL_REASON" && e.localMessage) return e.localMessage;
  if (e?.status === 0) return "No pudimos conectar con ETNARA. Revisa tu conexión e inténtalo de nuevo.";
  // N5C: la nota interna pasa por el mismo filtro que los motivos de Central (sin consultar ningún registro).
  if (e?.code === "NETWORK_REASON_NOT_ALLOWED")
    return e.category === "NAME" && e.word ? `«${e.word}» parece un nombre propio. La nota no puede llevar nombres de personas: quítalo o reescribe la frase. No se cambió nada.`
      : "La nota no puede llevar teléfonos, correos, enlaces, usuarios, direcciones, datos de salud ni nombres. Quítalos; no se cambió nada.";
  if (e?.code && NETWORK_ADMIN_MESSAGES[e.code]) return NETWORK_ADMIN_MESSAGES[e.code];
  if (e?.status === 429) return "Demasiados intentos. Espera un momento.";
  if (e?.status === 401) return "Tu sesión terminó. Vuelve a iniciar sesión.";
  return fallback;
}

/**
 * Por qué no se puede usar Network, en este orden:
 *   loading-error → no pudimos comprobar los permisos (sin conexión o error): reintentar;
 *   unknown       → el servidor no informó los productos de la organización;
 *   absent        → la organización no tiene Network contratado;
 *   disabled      → /me decía que sí, pero el servidor responde que está desactivado (403 PRODUCT_NOT_AVAILABLE);
 *   soon          → Network aún no está encendido en ETNARA (404 NOT_AVAILABLE);
 *   role          → no es administración de la organización.
 */
export type AccessProblem = "loading-error" | "offline" | "unknown" | "absent" | "disabled" | "soon" | "role" | "forbidden";
export function accessProblemOf(error: unknown): AccessProblem {
  const e = error as { status?: number; code?: string } | undefined;
  if (e?.status === 0) return "offline";
  if (e?.status === 404 && e.code === "NOT_AVAILABLE") return "soon";
  if (e?.code === "PRODUCT_NOT_AVAILABLE") return "disabled";
  if (e?.code === "NETWORK_ADMIN_REQUIRED") return "role";
  if (e?.code === "NETWORK_FORBIDDEN" || e?.code === "TENANT_ACCESS_DENIED" || e?.code === "PRODUCT_NOT_AVAILABLE_FOR_MODALITY") return "forbidden";
  return "loading-error";
}

/** Avisos de Network para la administración (198). El servidor responde «Notificación»: el texto lo pone el frontend. */
export const NETWORK_ADMIN_SUMMARIES: Record<string, string> = {
  NETWORK_APPLICATION_RECEIVED: "Nueva solicitud a una oferta de trabajo",
  NETWORK_APPLICATION_ACCEPTED: "Una cuidadora aceptó tu selección: falta que confirmes la contratación",
  NETWORK_APPLICATION_DECLINED: "Una cuidadora rechazó tu selección",
  NETWORK_APPLICATION_WITHDRAWN: "Una cuidadora retiró su solicitud",
  NETWORK_CONSENT_REVOKED: "Una cuidadora retiró su consentimiento",
  NETWORK_SELECTION_EXPIRED: "Venció el plazo de una selección sin respuesta",
  NETWORK_OFFERS_PAUSED: "Una oferta de trabajo quedó en pausa",
  NETWORK_OFFER_CLOSED_BY_CENTRAL: "ETNARA cerró una oferta de trabajo",
  NETWORK_IDENTITY_EXPIRING: "La identidad verificada de tu organización vence pronto",
};
export const isNetworkAdminNotice = (type: string) => Object.prototype.hasOwnProperty.call(NETWORK_ADMIN_SUMMARIES, type);
/**
 * Destino de un aviso de administración (`base` = /agency/network o /organizacion/network).
 * Los avisos no traen la organización (/me/notifications), así que NUNCA se abre nada bajo otra organización:
 * - toda lectura va a la organización ACTIVA y el servidor solo devuelve lo suyo (una solicitud u oferta de otra
 *   organización da «no encontrada», nunca datos ajenos); la pantalla ofrece entonces cambiar de organización;
 * - un aviso de identidad de OTRA organización (su id viene en el aviso) lleva a elegir organización;
 * - si la organización activa no administra Network y hay varias, se elige organización en vez de abrir «sin Network».
 */
export function networkAdminNoticeTarget(
  ctx: { base: string; activeOrganizationId: string | null; canAdminister: boolean; multipleOrganizations: boolean },
  entityType: string | null, entityId: string | null,
): string {
  const { base, activeOrganizationId, canAdminister, multipleOrganizations } = ctx;
  if (!canAdminister) return multipleOrganizations ? "/select-organization" : base;
  const id = entityId ? encodeURIComponent(entityId) : null;
  if (entityType === "organization" && entityId && entityId !== activeOrganizationId) return multipleOrganizations ? "/select-organization" : base;
  if (entityType === "network_application" && id) return `${base}/solicitud/${id}`;
  if (entityType === "network_offer" && id) return `${base}/ofertas/${id}`;
  return base;
}
