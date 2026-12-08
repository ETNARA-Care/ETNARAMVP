import { apiClient, type ApiError } from "./client";
import { localizeType } from "./walletRules";

/**
 * ETNARA Wallet de credenciales (backend 191–193, en producción con los interruptores apagados).
 *
 * La cartera pertenece a la cuidadora y es privada. Toda decisión de acceso la toma la base de datos (dueña,
 * interruptores, consentimiento aprobado y publicado, relación laboral activa, persona autorizada, concesión activa,
 * tipo habilitado). Este archivo solo traduce: ocultar algo aquí es comodidad, nunca la barrera.
 *
 *   CAREGIVER_WALLET apagado          → /me/wallet* responde 404 NOT_AVAILABLE («Muy pronto»).
 *   Consentimiento sin aprobar        → sharingAvailable=false (no se puede compartir).
 *   Retirar un acceso                 → funciona siempre, con el interruptor encendido o apagado.
 *   Verificación de la organización   → dos interruptores de plataforma + CARTERA_VERIFICACION; nunca en la
 *                                        modalidad independiente (la base lo impide).
 *
 * «Vigente» (fechas del documento) y «Verificada por <organización>» (revisión documental de una organización) son
 * dos cosas distintas y se muestran por separado. Una verificación no es una acreditación oficial.
 */

// ------------------------------------------------------------------------------------------------ tipos
export type CredentialStatus = "active" | "expired";
export interface WalletFile {
  id: string; version: number; contentType: string; filename: string; sizeBytes: number; sha256: string;
  retentionHoldUntil: string | null; uploadedAt: string;
}
export interface WalletCredential {
  id: string;
  type: { code: string; name: string; restricted: boolean; uploadsEnabled: boolean };
  issuingEntityName: string | null; issuedAt: string | null; expiresAt: string | null;
  status: CredentialStatus; createdAt: string; updatedAt: string;
  files: WalletFile[];
}
export interface WalletQuota {
  credentials: { used: number; max: number };
  storageBytes: { used: number; max: number };
  dailyUploads: { used: number; max: number };
}
export interface Wallet { credentials: WalletCredential[]; quota: WalletQuota }
export interface CredentialType { code: string; name: string; restricted: boolean; requiresExpiry: boolean }
export type GrantScope = "METADATA" | "DOCUMENT";
export interface WalletGrant {
  id: string; credentialId: string; credentialType: { code: string; name: string } | null;
  organizationId: string; organizationName: string; scope: GrantScope; consentVersion: string;
  grantedAt: string; active: boolean; revokedAt: string | null; revokeReason: string | null;
}
export interface WalletGrants {
  sharingAvailable: boolean;
  consentVersion: string | null;
  /** Dirección https del documento de consentimiento publicado. Sin ella no se ofrece compartir (ver shareReady). */
  consentUrl?: string | null;
  organizations: Array<{ id: string; name: string }>;
  grants: WalletGrant[];
}
export type AccessAction = "GRANT_CREATED" | "GRANT_REVOKED" | "ORG_VIEWED" | "ORG_DOWNLOADED";
export interface AccessLogEntry {
  action: AccessAction | string; at: string; organizationId: string | null; organizationName: string | null;
  actorRole: string | null; actorName: string | null; credentialId: string | null; scope: GrantScope | null; reason: string | null;
}
export type VerificationDecision = "approved" | "rejected";
export type VerificationState = "CURRENT" | "HISTORICAL" | "ANNULLED";
export interface MyVerification {
  id: string; kind: string; organization: { id: string; name: string }; credentialId: string;
  type: { code: string; name: string }; decision: VerificationDecision; rejectionReason: RejectionReason | null;
  verifiedBy: { role: string; name: string }; verifiedAt: string; state: VerificationState | string; invalidationReason: string | null;
}
export interface MyVerifications { notice: string; items: MyVerification[] }

// Organización
export interface SharedCredential {
  grantId: string; credentialId: string; scope: GrantScope; grantedAt: string;
  type: { code: string; name: string; restricted: boolean };
  issuingEntityName: string | null; issuedAt: string | null; expiresAt: string | null; status: CredentialStatus;
  document: { version: number; contentType: string; filename: string; sizeBytes: number; uploadedAt: string } | null;
  notice: string | null;
}
export interface OrgVerification {
  id: string; kind: string; grantId: string; credentialId: string; type: { code: string; name: string };
  decision: VerificationDecision; rejectionReason: RejectionReason | null; notes: string | null;
  verifiedBy: { role: string; name: string }; verifiedAt: string; expiresAt: string | null; fileVersion: number;
  state: VerificationState | string; invalidatedAt: string | null; invalidationReason: string | null; blocksExistingAssignments: boolean;
}
export interface OrgVerifications { notice: string; items: OrgVerification[] }
export interface PendingVerification { grantId: string; workerId: string; credentialId: string; type: { code: string; name: string }; grantedAt: string }
export interface WalletViewer { membershipId: string; userId: string; email: string; professionalName: string; role: string | null; grantedAt: string }
export interface AffectedAssignments {
  notice: string; verificationId: string; worker: { id: string; name: string | null } | null;
  invalidationReason: string | null; blocksExistingAssignments: boolean;
  assignments: Array<{ assignmentId: string; shiftId: string; scheduledStart: string | null; scheduledEnd: string | null; responseStatus: string | null }>;
}

export const REJECTION_REASONS = [
  { value: "ILLEGIBLE", label: "Documento ilegible" },
  { value: "EXPIRED", label: "Credencial vencida" },
  { value: "DATA_MISMATCH", label: "Los datos no coinciden" },
  { value: "INCOMPLETE", label: "Documento incompleto" },
  { value: "TYPE_NOT_ACCEPTED", label: "Tipo no aceptado" },
  { value: "OTHER", label: "Otro motivo" },
] as const;
export type RejectionReason = (typeof REJECTION_REASONS)[number]["value"];
export const ANNUL_REASONS = [
  { value: "FRAUD_CONFIRMED", label: "Fraude confirmado" },
  { value: "LEGAL_IMPEDIMENT", label: "Impedimento legal" },
] as const;
export type AnnulReason = (typeof ANNUL_REASONS)[number]["value"];

export const WALLET_ACCEPT = "application/pdf,image/jpeg,image/png";
export const WALLET_UPLOAD_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
export const WALLET_MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Avisos de vencimiento del servidor (191): 60, 30 y 7 días, y al vencer. «Por vencer» = dentro de 60 días (walletRules). */

// ------------------------------------------------------------------------------------------------ cuidadora
const enc = encodeURIComponent;
export const getWallet = async (token: string): Promise<Wallet> => {
  const w = await apiClient.get<Wallet>("/me/wallet", token);
  return { ...w, credentials: w.credentials.map((c) => ({ ...c, type: localizeType(c.type) })) };
};
export const listCredentialTypes = async (token: string) =>
  (await apiClient.get<{ items: CredentialType[] }>("/me/wallet/credential-types", token)).items.map(localizeType);
export const createCredential = (token: string, input: { credentialTypeCode: string; issuingEntityName?: string | null; issuedAt?: string | null; expiresAt?: string | null }) =>
  apiClient.post<{ id: string }>("/me/wallet/credentials", input, token);
export const updateCredential = (token: string, id: string, input: { issuingEntityName?: string | null; issuedAt?: string | null; expiresAt?: string | null }) =>
  apiClient.patch<void>(`/me/wallet/credentials/${enc(id)}`, input, token);
/** Borra la credencial: la base revoca sus accesos y pasa sus verificaciones a históricas (la evidencia se conserva). */
export const deleteCredential = (token: string, id: string) => apiClient.delete<void>(`/me/wallet/credentials/${enc(id)}`, token);
export const uploadCredentialFile = (token: string, id: string, file: Blob, contentType: string, filename: string) =>
  apiClient.postBinary<unknown>(`/me/wallet/credentials/${enc(id)}/files?filename=${enc(filename.slice(0, 255))}`, file, contentType, token);
export const getFileViewUrl = (token: string, fileId: string) =>
  apiClient.get<{ url: string; expiresInSeconds: number }>(`/me/wallet/files/${enc(fileId)}/download-url`, token);
export const getGrants = async (token: string): Promise<WalletGrants> => {
  const g = await apiClient.get<WalletGrants>("/me/wallet/grants", token);
  return { ...g, grants: g.grants.map((x) => ({ ...x, credentialType: x.credentialType ? localizeType(x.credentialType) : null })) };
};
export const createGrant = (token: string, input: { credentialId: string; organizationId: string; scope: GrantScope; consentVersion: string }) =>
  apiClient.post<{ id: string; created: boolean }>("/me/wallet/grants", input, token);
/** Retira el acceso de inmediato. No existe «deshacer»: volver a compartir exige un consentimiento nuevo. */
export const revokeGrant = (token: string, grantId: string) => apiClient.delete<void>(`/me/wallet/grants/${enc(grantId)}`, token);
export const revokeOrganization = (token: string, organizationId: string) =>
  apiClient.delete<{ revoked: number }>(`/me/wallet/grants?organizationId=${enc(organizationId)}`, token);
export const getAccessLog = async (token: string, limit = 100) =>
  (await apiClient.get<{ items: AccessLogEntry[] }>(`/me/wallet/access-log?limit=${limit}`, token)).items;
export const getMyVerifications = async (token: string): Promise<MyVerifications> => {
  const v = await apiClient.get<MyVerifications>("/me/wallet/verifications", token);
  return { ...v, items: v.items.map((x) => ({ ...x, type: localizeType(x.type) })) };
};

// ------------------------------------------------------------------------------------------------ organización
const org = (o: string) => `/organizations/${enc(o)}`;
export const listSharedCredentials = async (token: string, organizationId: string, workerId: string) =>
  (await apiClient.get<{ items: SharedCredential[] }>(`${org(organizationId)}/workers/${enc(workerId)}/shared-credentials`, token)).items.map((c) => ({ ...c, type: localizeType(c.type) }));
/** El documento pasa por el backend (sin enlace firmado): deja de abrirse en cuanto la cuidadora retira el acceso. */
export const openSharedDocument = (token: string, organizationId: string, workerId: string, grantId: string) =>
  apiClient.getBinary(`${org(organizationId)}/workers/${enc(workerId)}/shared-credentials/${enc(grantId)}/download`, token);
export const verifySharedCredential = (token: string, organizationId: string, workerId: string, grantId: string,
  input: { decision: VerificationDecision; rejectionReason?: RejectionReason; notes?: string }) =>
  apiClient.post<{ id: string; decision: VerificationDecision; notice: string }>(`${org(organizationId)}/workers/${enc(workerId)}/shared-credentials/${enc(grantId)}/verification`, input, token);
export const listWorkerVerifications = async (token: string, organizationId: string, workerId: string): Promise<OrgVerifications> => {
  const v = await apiClient.get<OrgVerifications>(`${org(organizationId)}/workers/${enc(workerId)}/wallet-verifications`, token);
  return { ...v, items: v.items.map((x) => ({ ...x, type: localizeType(x.type) })) };
};
export const listPendingVerifications = async (token: string, organizationId: string) =>
  (await apiClient.get<{ items: PendingVerification[] }>(`${org(organizationId)}/wallet-verifications/pending`, token)).items.map((p) => ({ ...p, type: localizeType(p.type) }));
export const annulVerification = (token: string, organizationId: string, verificationId: string, reason: AnnulReason) =>
  apiClient.post<{ id: string; annulled: boolean; changed: boolean }>(`${org(organizationId)}/wallet-verifications/${enc(verificationId)}/annul`, { reason }, token);
export const getAffectedAssignments = (token: string, organizationId: string, verificationId: string) =>
  apiClient.get<AffectedAssignments>(`${org(organizationId)}/wallet-verifications/${enc(verificationId)}/affected-assignments`, token);
export const listWalletViewers = async (token: string, organizationId: string) =>
  (await apiClient.get<{ items: WalletViewer[] }>(`${org(organizationId)}/wallet-viewers`, token)).items;
export const setWalletViewer = (token: string, organizationId: string, input: { membershipId: string; authorized: boolean; professionalName?: string }) =>
  apiClient.post<{ membershipId: string; authorized: boolean; changed: boolean }>(`${org(organizationId)}/wallet-viewers`, input, token);

// Reglas puras (sin red), en su propio archivo para probarlas tal cual con node --test.
export * from "./walletRules";

export function formatDay(isoDay: string | null | undefined): string {
  if (!isoDay) return "—";
  const [y, m, d] = isoDay.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("es-PR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("es-PR", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "America/Puerto_Rico" }).format(new Date(iso));
}
export function formatBytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}
export const scopeLabel = (s: GrantScope | string | null) => s === "DOCUMENT" ? "Datos y documento" : "Solo los datos";
export const rejectionLabel = (r: string | null | undefined) => REJECTION_REASONS.find((x) => x.value === r)?.label ?? "Otro motivo";
export const roleLabel = (r: string | null | undefined) =>
  r === "ORGANIZATION_ADMIN" ? "Administración" : r === "SUPERVISOR" ? "Supervisión" : r ? "Equipo" : "";
const INVALIDATION: Record<string, string> = {
  GRANT_REVOKED: "retiraste el acceso", WORK_RELATIONSHIP_ENDED: "terminó la relación laboral", ACCOUNT_CLOSURE: "cierre de cuenta",
  CREDENTIAL_DELETED: "eliminaste la credencial", CREDENTIAL_CHANGED: "cambiaron los datos de la credencial",
  FILE_REPLACED: "subiste una versión nueva", SUPERSEDED: "hay una revisión más reciente",
  FRAUD_CONFIRMED: "anulada por fraude confirmado", LEGAL_IMPEDIMENT: "anulada por impedimento legal",
};
export const invalidationLabel = (r: string | null | undefined) => (r && INVALIDATION[r]) || "ya no está vigente";

/** Mismos textos que el PR de seguridad de subidas (frontend #326) para cada rechazo por contenido. */
export const FILE_MESSAGES: Record<string, string> = {
  WALLET_FILE_TYPE_NOT_ALLOWED: "Ese tipo de archivo no se acepta. Sube un PDF o una foto (JPG o PNG).",
  WALLET_FILE_TYPE_MISMATCH: "El archivo no es lo que dice su nombre. Ábrelo y vuelve a guardarlo como PDF o imagen.",
  WALLET_FILE_EMPTY: "El archivo está vacío.",
  WALLET_FILE_TOO_LARGE: "El archivo pesa más de 10 MB. Redúcelo e intenta de nuevo.",
  WALLET_FILE_UNREADABLE: "No pudimos leer el archivo. Puede estar dañado.",
  WALLET_IMAGE_TOO_SMALL: "La imagen es demasiado pequeña para leerse.",
  WALLET_PDF_ENCRYPTED: "El PDF está protegido con contraseña. Guárdalo sin protección e intenta de nuevo.",
  WALLET_PDF_ACTIVE_CONTENT: "El PDF contiene elementos activos (scripts o archivos incrustados) y no se acepta por seguridad. Imprímelo a PDF e intenta de nuevo.",
  WALLET_PDF_MALFORMED: "El PDF está dañado o incompleto.",
  WALLET_FILE_COMPRESSION_LIMIT: "El archivo no se acepta por seguridad (compresión excesiva).",
};
const MESSAGES: Record<string, string> = {
  // Incorporados de #330: un cierre de cuenta pendiente y el almacenamiento caído tienen mensaje propio.
  ACCOUNT_CLOSURE_PENDING: "Tu cuenta tiene un cierre pendiente. Mientras tanto la cartera es de solo consulta.",
  STORAGE_UNAVAILABLE: "El almacenamiento no responde ahora. Intenta de nuevo en unos minutos.",
  ...FILE_MESSAGES,
  NOT_AVAILABLE: "La cartera todavía no está disponible.",
  WALLET_LIMIT_CREDENTIALS: "Llegaste al máximo de 30 credenciales.",
  WALLET_LIMIT_STORAGE: "Tu cartera está llena (100 MB). Borra una versión antigua o un documento que ya no uses.",
  WALLET_LIMIT_DAILY_UPLOADS: "Llegaste al límite de 20 subidas hoy. Inténtalo mañana.",
  WALLET_TYPE_NOT_AVAILABLE: "Ese tipo de credencial no está disponible.",
  WALLET_EXPIRY_REQUIRED: "Este tipo de credencial necesita fecha de vencimiento.",
  WALLET_DATES_OUT_OF_ORDER: "La fecha de vencimiento no puede ser anterior a la de emisión.",
  WALLET_CREDENTIAL_NOT_FOUND: "Esta credencial ya no existe.",
  WALLET_FILE_NOT_FOUND: "Este documento ya no existe.",
  WALLET_RETENTION_HOLD: "Hay un documento en retención y todavía no se puede borrar. Inténtalo más adelante.",
  WALLET_OWNER_REQUIRED: "La cartera es solo para cuentas de cuidador con perfil profesional.",
  WALLET_CONSENT_NOT_APPROVED: "Compartir no está disponible: el documento de consentimiento aún no está aprobado.",
  WALLET_CONSENT_VERSION_MISMATCH: "El documento de consentimiento se actualizó. Vuelve a leerlo y acéptalo.",
  WALLET_GRANT_SCOPE_INVALID: "Elige qué puede ver la organización.",
  WALLET_GRANT_ORG_NOT_LINKED: "Solo puedes compartir con organizaciones con las que trabajas.",
  WALLET_GRANT_NOT_FOUND: "Ese acceso ya no existe.",
  WALLET_ORG_INACTIVE: "Esa organización no está activa.",
  WALLET_GRANT_SCOPE_METADATA: "La cuidadora compartió solo los datos, sin el documento.",
  WALLET_ORG_VIEWER_REQUIRED: "Solo las personas autorizadas por la administración pueden abrir documentos.",
  WALLET_VIEWER_FORBIDDEN: "Solo la administración puede autorizar quién ve documentos.",
  WALLET_VIEWER_NOT_MANAGER: "Solo se puede autorizar a personas de administración o supervisión.",
  WALLET_VIEWER_NAME_REQUIRED: "Escribe el nombre profesional que verá la cuidadora.",
  WALLET_DOWNLOAD_RATE_LIMIT: "Abriste muchos documentos en poco tiempo. Inténtalo en una hora.",
  WALLET_DOWNLOAD_BUSY: "Estamos abriendo otro documento. Inténtalo en unos segundos.",
  WALLET_VERIFICATION_NOT_AVAILABLE: "La verificación de credenciales no está disponible para tu organización.",
  WALLET_VERIFICATION_INVALID: "Revisa el resultado y el motivo.",
  WALLET_VERIFICATION_DOCUMENT_NOT_OPENED: "Abre el documento antes de decidir.",
  WALLET_VERIFICATION_CREDENTIAL_EXPIRED: "La credencial está vencida: no se puede aprobar.",
  WALLET_VERIFICATION_ANNUL_FORBIDDEN: "Solo la administración puede anular una verificación.",
  WALLET_VERIFICATION_NOT_FOUND: "Esa verificación ya no existe.",
  INVALID_PAYLOAD: "Revisa los datos marcados e inténtalo de nuevo.",
};
export function walletErrorMessage(error: unknown, fallback = "Algo no salió bien. Inténtalo de nuevo."): string {
  const e = error as ApiError | undefined;
  if (e?.status === 0) return "No pudimos conectar con ETNARA. Verifica tu conexión.";
  if (e?.code && MESSAGES[e.code]) return MESSAGES[e.code];
  if (e?.status === 415) return FILE_MESSAGES.WALLET_FILE_TYPE_NOT_ALLOWED;
  if (e?.status === 413) return FILE_MESSAGES.WALLET_FILE_TOO_LARGE;
  if (e?.status === 429) return "Demasiados intentos. Espera unos minutos.";
  if (e?.status === 401) return "Tu sesión terminó. Vuelve a iniciar sesión.";
  return fallback;
}
export const isNotAvailable = (e: unknown) => (e as ApiError | undefined)?.status === 404 && (e as ApiError).code === "NOT_AVAILABLE";

