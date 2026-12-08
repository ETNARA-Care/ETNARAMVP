import { apiClient, type ApiError } from "./client";

/**
 * ETNARA Perfil Profesional · cartera de credenciales del cuidador (PR 5, solo interfaz). Usa exclusivamente rutas
 * existentes del backend (191, 192 y 193), todas /me/*: el servidor y la base solo dejan ver y cambiar la cartera a
 * su titular. La interfaz no decide permisos; solo muestra lo que el backend devuelve.
 *   CAREGIVER_WALLET apagado → 404 NOT_AVAILABLE: la entrada a la cartera se oculta.
 *   Compartir exige además la versión aprobada del consentimiento WALLET_SHARING (sharingAvailable).
 * Ley 300 y antecedentes son tipos restringidos y sin carga habilitada hasta la aprobación legal.
 */

export const WALLET_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const WALLET_UPLOAD_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
export type WalletUploadType = (typeof WALLET_UPLOAD_TYPES)[number];

export interface WalletFile {
  id: string; version: number; contentType: string; filename: string | null; sizeBytes: number; sha256: string;
  retentionHoldUntil: string | null; uploadedAt: string | null;
}
export interface WalletCredential {
  id: string;
  type: { code: string; name: string; restricted: boolean; uploadsEnabled: boolean };
  issuingEntityName: string | null; issuedAt: string | null; expiresAt: string | null; status: string;
  createdAt: string | null; updatedAt: string | null; files: WalletFile[];
}
export interface WalletQuota { used: number; max: number }
export interface Wallet {
  credentials: WalletCredential[];
  quota: { credentials: WalletQuota; storageBytes: WalletQuota; dailyUploads: WalletQuota };
}
export interface WalletType { code: string; name: string; restricted: boolean; requiresExpiry: boolean }
export interface WalletCredentialInput { issuingEntityName?: string | null; issuedAt?: string | null; expiresAt?: string | null }

export type GrantScope = "METADATA" | "DOCUMENT";
export interface WalletGrant {
  id: string; credentialId: string; credentialType: { code: string; name: string } | null;
  organizationId: string; organizationName: string; scope: GrantScope; consentVersion: string; grantedAt: string | null;
  active: boolean; revokedAt: string | null; revokeReason: string | null;
}
export interface WalletGrants {
  sharingAvailable: boolean; consentVersion: string | null;
  organizations: Array<{ id: string; name: string }>;
  grants: WalletGrant[];
}
export interface WalletAccessEvent {
  action: string; at: string | null; organizationId: string | null; organizationName: string | null;
  actorRole: string | null; actorName: string | null; credentialId: string | null; scope: string | null; reason: string | null;
}
export interface WalletVerification {
  id: string; kind: string; organization: { id: string; name: string }; credentialId: string;
  type: { code: string; name: string }; decision: string; rejectionReason: string | null;
  verifiedBy: { role: string; name: string }; verifiedAt?: string | null; state?: string; invalidationReason?: string | null;
}

// ---- Cartera (191) ----
export const getWallet = (token: string) => apiClient.get<Wallet>("/me/wallet", token);
export const listWalletTypes = (token: string) => apiClient.get<{ items: WalletType[] }>("/me/wallet/credential-types", token);
export const createWalletCredential = (token: string, body: WalletCredentialInput & { credentialTypeCode: string }) =>
  apiClient.post<{ id: string }>("/me/wallet/credentials", body, token);
export const updateWalletCredential = (token: string, id: string, body: WalletCredentialInput) =>
  apiClient.patch<void>(`/me/wallet/credentials/${encodeURIComponent(id)}`, body, token);
export const deleteWalletCredential = (token: string, id: string) =>
  apiClient.delete<void>(`/me/wallet/credentials/${encodeURIComponent(id)}`, token);
export const uploadWalletFile = (token: string, credentialId: string, file: Blob, contentType: WalletUploadType, filename: string) =>
  apiClient.postBinary<WalletFile>(`/me/wallet/credentials/${encodeURIComponent(credentialId)}/files?filename=${encodeURIComponent(filename.slice(0, 255))}`, file, contentType, token);
export const walletDownloadUrl = (token: string, fileId: string) =>
  apiClient.get<{ url: string; expiresInSeconds: number }>(`/me/wallet/files/${encodeURIComponent(fileId)}/download-url`, token);
export const deleteWalletFile = (token: string, fileId: string) => apiClient.delete<void>(`/me/wallet/files/${encodeURIComponent(fileId)}`, token);

// ---- Compartir (192) y verificaciones (193) ----
export const getMyGrants = (token: string) => apiClient.get<WalletGrants>("/me/wallet/grants", token);
export const createGrant = (token: string, body: { credentialId: string; organizationId: string; scope: GrantScope; consentVersion: string }) =>
  apiClient.post<{ id: string; created: boolean }>("/me/wallet/grants", body, token);
export const revokeGrant = (token: string, grantId: string) => apiClient.delete<void>(`/me/wallet/grants/${encodeURIComponent(grantId)}`, token);
export const revokeOrganizationGrants = (token: string, organizationId: string) =>
  apiClient.delete<{ revoked: number }>(`/me/wallet/grants?organizationId=${encodeURIComponent(organizationId)}`, token);
export const getAccessLog = (token: string, limit = 100) => apiClient.get<{ items: WalletAccessEvent[] }>(`/me/wallet/access-log?limit=${limit}`, token);
export const getMyVerifications = (token: string) => apiClient.get<{ notice: string; items: WalletVerification[] }>("/me/wallet/verifications", token);

/** true = la cartera está apagada (o no disponible para esta cuenta): la interfaz oculta su entrada. */
export const isWalletUnavailable = (error: unknown) => {
  const e = error as ApiError | undefined;
  return e?.status === 404 && (e.code === "NOT_AVAILABLE" || e.code === undefined);
};

/** Comprobación local antes de subir (el servidor vuelve a decidir por el contenido real del archivo). */
export function checkWalletFile(file: File): { ok: true; contentType: WalletUploadType } | { ok: false; message: string } {
  const type = file.type.toLowerCase();
  if (!(WALLET_UPLOAD_TYPES as readonly string[]).includes(type)) return { ok: false, message: WALLET_MESSAGES.WALLET_FILE_TYPE_NOT_ALLOWED };
  if (file.size === 0) return { ok: false, message: WALLET_MESSAGES.WALLET_FILE_EMPTY };
  if (file.size > WALLET_MAX_FILE_BYTES) return { ok: false, message: WALLET_MESSAGES.WALLET_FILE_TOO_LARGE };
  return { ok: true, contentType: type as WalletUploadType };
}

/** Mensajes claros, sin códigos internos. Los de subida siguen la redacción del frontend #326. */
export const WALLET_MESSAGES: Record<string, string> = {
  NOT_AVAILABLE: "La cartera todavía no está disponible.",
  WALLET_OWNER_REQUIRED: "La cartera es para cuentas de cuidador.",
  ACCOUNT_CLOSURE_PENDING: "Tu cuenta tiene un cierre pendiente. Mientras tanto la cartera es de solo consulta.",
  WALLET_TYPE_NOT_AVAILABLE: "Ese tipo de credencial todavía no se puede cargar.",
  WALLET_EXPIRY_REQUIRED: "Este tipo de credencial necesita fecha de vencimiento.",
  WALLET_DATES_OUT_OF_ORDER: "La fecha de vencimiento no puede ser anterior a la de emisión.",
  WALLET_LIMIT_CREDENTIALS: "Llegaste al máximo de credenciales en tu cartera.",
  WALLET_LIMIT_STORAGE: "Llegaste al espacio máximo de tu cartera. Elimina versiones antiguas para liberar espacio.",
  WALLET_LIMIT_DAILY_UPLOADS: "Llegaste al máximo de archivos por día. Inténtalo mañana.",
  WALLET_CREDENTIAL_NOT_FOUND: "No encontramos esa credencial.",
  WALLET_FILE_NOT_FOUND: "No encontramos ese archivo.",
  WALLET_RETENTION_HOLD: "Este archivo debe conservarse por ahora y no se puede eliminar.",
  WALLET_FILE_TOO_LARGE: "El archivo pesa más de 10 MB. Redúcelo e intenta de nuevo.",
  WALLET_FILE_TYPE_NOT_ALLOWED: "Ese tipo de archivo no se acepta. Sube un PDF o una foto (JPG o PNG).",
  WALLET_FILE_TYPE_MISMATCH: "El archivo no es lo que dice su nombre. Ábrelo y vuelve a guardarlo como PDF o imagen.",
  WALLET_FILE_EMPTY: "El archivo está vacío.",
  WALLET_FILE_UNREADABLE: "No pudimos leer el archivo. Puede estar dañado.",
  WALLET_FILE_COMPRESSION_LIMIT: "El archivo no se acepta por seguridad (compresión excesiva).",
  WALLET_PDF_ENCRYPTED: "El PDF está protegido con contraseña. Guárdalo sin protección e intenta de nuevo.",
  WALLET_PDF_ACTIVE_CONTENT: "El PDF contiene elementos activos (scripts o archivos incrustados) y no se acepta por seguridad. Imprímelo a PDF e intenta de nuevo.",
  WALLET_PDF_MALFORMED: "El PDF está dañado o incompleto.",
  WALLET_DOWNLOAD_BUSY: "Hay muchas descargas en curso. Intenta de nuevo en unos segundos.",
  STORAGE_UNAVAILABLE: "El almacenamiento no responde ahora. Intenta de nuevo en unos minutos.",
  WALLET_CONSENT_NOT_APPROVED: "Compartir todavía no está disponible.",
  WALLET_CONSENT_VERSION_MISMATCH: "El consentimiento se actualizó. Recarga la página para leer y aceptar la versión vigente.",
  WALLET_GRANT_SCOPE_INVALID: "Elige qué quieres compartir.",
  WALLET_GRANT_ORG_NOT_LINKED: "Solo puedes compartir con organizaciones con las que trabajas.",
  WALLET_GRANT_NOT_FOUND: "Ese permiso ya no existe.",
  WALLET_ORG_INACTIVE: "Esa organización no está activa.",
  INVALID_PAYLOAD: "Revisa los datos e inténtalo de nuevo.",
};

export function walletErrorMessage(error: unknown, fallback = "Algo no salió bien. Inténtalo de nuevo."): string {
  const e = error as ApiError | undefined;
  if (e?.status === 0) return "No pudimos conectar con ETNARA. Verifica tu conexión.";
  if (e?.code && WALLET_MESSAGES[e.code]) return WALLET_MESSAGES[e.code];
  if (e?.status === 401) return "Tu sesión terminó. Vuelve a iniciar sesión.";
  if (e?.status === 429) return "Demasiados intentos. Espera unos minutos.";
  return fallback;
}

/** Estado legible de una credencial según su vencimiento (solo presentación; el servidor guarda el estado real). */
export function expiryState(expiresAt: string | null, today = new Date()): "none" | "expired" | "soon" | "valid" {
  if (!expiresAt) return "none";
  const day = today.toISOString().slice(0, 10);
  if (expiresAt < day) return "expired";
  const soon = new Date(today.getTime() + 30 * 86_400_000).toISOString().slice(0, 10);
  return expiresAt <= soon ? "soon" : "valid";
}

export const SCOPE_LABELS: Record<GrantScope, { title: string; text: string }> = {
  METADATA: { title: "Solo los datos", text: "Tipo, emisor y fechas. No ven el archivo." },
  DOCUMENT: { title: "Datos y documento", text: "También pueden abrir la versión vigente del archivo." },
};

/** Eventos que devuelve app_wallet_access_log (backend 192). */
export const ACCESS_ACTION_LABELS: Record<string, string> = {
  GRANT_CREATED: "Permiso concedido", GRANT_REVOKED: "Permiso retirado", ORG_VIEWED: "Vio los datos", ORG_DOWNLOADED: "Abrió el documento",
};
/** Estado de una verificación de la organización (backend 193). */
export const VERIFICATION_STATE_LABELS: Record<string, string> = { CURRENT: "Vigente", HISTORICAL: "Histórica", REJECTED: "No aceptada" };
export const REJECTION_REASON_LABELS: Record<string, string> = {
  ILLEGIBLE: "Ilegible", EXPIRED: "Vencido", DATA_MISMATCH: "Los datos no coinciden", INCOMPLETE: "Incompleto",
  TYPE_NOT_ACCEPTED: "Tipo no aceptado", OTHER: "Otro motivo",
};
export const INVALIDATION_REASON_LABELS: Record<string, string> = {
  GRANT_REVOKED: "Retiraste el permiso", WORK_RELATIONSHIP_ENDED: "Terminó la relación de trabajo", ACCOUNT_CLOSURE: "Cierre de cuenta",
  CREDENTIAL_DELETED: "Eliminaste la credencial", CREDENTIAL_CHANGED: "Cambiaste los datos", FILE_REPLACED: "Subiste otra versión",
  SUPERSEDED: "Hay una verificación más reciente", FRAUD_CONFIRMED: "Anulada por la organización", LEGAL_IMPEDIMENT: "Anulada por la organización",
};
/** Motivo de un permiso retirado (revoke_reason, backend 192). */
export const REVOKE_REASON_LABELS: Record<string, string> = {
  CAREGIVER: "Lo retiraste tú", SCOPE_CHANGED: "Cambiaste el alcance", ACCOUNT_CLOSURE: "Cierre de cuenta",
  CREDENTIAL_DELETED: "Eliminaste la credencial", WORK_RELATIONSHIP_ENDED: "Terminó la relación de trabajo",
};
