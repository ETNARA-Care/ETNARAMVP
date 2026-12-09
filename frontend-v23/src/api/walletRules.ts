import type { CredentialStatus, CredentialType, MyVerification, WalletCredential, WalletFile, WalletGrant, WalletGrants } from "./wallet";

/**
 * PR 5 · reglas puras de la Wallet (sin red ni React). Se prueban directamente en tests/pr5-wallet.test.mjs.
 * Separan a propósito la VIGENCIA (fechas del documento) de la VERIFICACIÓN (revisión de una organización).
 */
/** «Por vencer» = dentro de 60 días: el primer aviso del servidor (191) llega a 60, 30 y 7 días, y al vencer. */
export const EXPIRING_WINDOW_DAYS = 60;

/** El catálogo del servidor tiene los nombres en inglés: la cartera los muestra en español (mismo criterio que la ficha). */
const TYPE_LABELS: Record<string, string> = {
  IDENTITY: "Identificación oficial", CPR: "Certificación CPR", BLS: "Basic Life Support (BLS)", PROFESSIONAL_LICENSE: "Licencia profesional",
};
export function typeLabel(code: string, serverName?: string | null): string {
  return TYPE_LABELS[code] ?? serverName ?? code.replaceAll("_", " ");
}
export function localizeType<T extends { code: string; name: string }>(t: T): T {
  return { ...t, name: typeLabel(t.code, t.name) };
}
const WALLET_MAX_FILE_BYTES_RULE = 10 * 1024 * 1024;
const UPLOAD_TYPES_RULE = ["application/pdf", "image/jpeg", "image/png"];

/** Hoy en Puerto Rico (AAAA-MM-DD), la misma zona que usa el servidor para los vencimientos. */
export function todayInPuertoRico(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Puerto_Rico", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
export function daysUntil(isoDay: string, today: string = todayInPuertoRico()): number {
  const a = Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10));
  const b = Date.UTC(+isoDay.slice(0, 4), +isoDay.slice(5, 7) - 1, +isoDay.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

export type Validity = "valid" | "expiring" | "expired" | "no-expiry";
/** Vigencia por fechas del documento. NO dice nada de verificaciones (ver verificationFor). */
export function validityOf(c: { status: CredentialStatus; expiresAt: string | null }, today: string = todayInPuertoRico()): Validity {
  if (c.status === "expired") return "expired";
  if (!c.expiresAt) return "no-expiry";
  const d = daysUntil(c.expiresAt, today);
  if (d < 0) return "expired";
  return d <= EXPIRING_WINDOW_DAYS ? "expiring" : "valid";
}
export function validityLabel(v: Validity, expiresAt: string | null, today: string = todayInPuertoRico()): string {
  if (v === "expired") return "Vencida";
  if (v === "no-expiry") return "Sin vencimiento";
  if (v === "expiring" && expiresAt) {
    const d = daysUntil(expiresAt, today);
    return d === 0 ? "Vence hoy" : d === 1 ? "Vence mañana" : `Vence en ${d} días`;
  }
  return "Vigente";
}
export function walletCounts(credentials: WalletCredential[], today: string = todayInPuertoRico()) {
  const out = { valid: 0, expiring: 0, expired: 0 };
  for (const c of credentials) {
    const v = validityOf(c, today);
    if (v === "expired") out.expired += 1; else if (v === "expiring") out.expiring += 1; else out.valid += 1;
  }
  return out;
}
/** La credencial que vence antes (sin contar las vencidas), para el aviso de Mi cartera. */
export function nextExpiring(credentials: WalletCredential[], today: string = todayInPuertoRico()): WalletCredential | null {
  return credentials.filter((c) => validityOf(c, today) === "expiring")
    .sort((a, b) => (a.expiresAt ?? "").localeCompare(b.expiresAt ?? ""))[0] ?? null;
}
export const currentFile = (c: WalletCredential): WalletFile | null =>
  [...c.files].sort((a, b) => b.version - a.version)[0] ?? null;

/** Solo una verificación VIGENTE y APROBADA cuenta como «Verificada por <organización>». */
export function verificationsFor(credentialId: string, items: MyVerification[]) {
  const current = items.filter((v) => v.credentialId === credentialId && v.state === "CURRENT");
  return {
    approved: current.filter((v) => v.decision === "approved"),
    rejected: current.filter((v) => v.decision === "rejected"),
    history: items.filter((v) => v.credentialId === credentialId && v.state !== "CURRENT"),
  };
}
/** Tipos que la cuidadora puede añadir: nunca los restringidos (Ley 300, antecedentes) aunque el servidor los listara. */
export const addableTypes = (types: CredentialType[]) => types.filter((t) => !t.restricted);
export const canUpload = (c: WalletCredential) => c.type.uploadsEnabled && !c.type.restricted;

export const activeGrants = (g: WalletGrants | null) => (g?.grants ?? []).filter((x) => x.active);
export function grantsByOrganization(grants: WalletGrant[]) {
  const map = new Map<string, { organizationId: string; organizationName: string; grants: WalletGrant[] }>();
  for (const g of grants.filter((x) => x.active)) {
    const row = map.get(g.organizationId) ?? { organizationId: g.organizationId, organizationName: g.organizationName, grants: [] };
    row.grants.push(g);
    map.set(g.organizationId, row);
  }
  return [...map.values()].sort((a, b) => a.organizationName.localeCompare(b.organizationName, "es"));
}
/**
 * Compartir exige, a la vez: el servidor lo permite (interruptor y consentimiento aprobado), hay versión vigente y el
 * documento de consentimiento está publicado en https para leerlo antes de aceptar. Si falta cualquiera, no se ofrece.
 */
export function shareReady(g: WalletGrants | null): boolean {
  if (!g?.sharingAvailable || !g.consentVersion) return false;
  try { return new URL(g.consentUrl ?? "").protocol === "https:"; } catch { return false; }
}

/** Comprobación local antes de subir (el servidor vuelve a comprobarlo todo por contenido). */
export function precheckFile(file: { type: string; size: number }): string | null {
  if (file.size === 0) return "El archivo está vacío.";
  if (file.size > WALLET_MAX_FILE_BYTES_RULE) return "El archivo pesa más de 10 MB. Redúcelo e intenta de nuevo.";
  if (!UPLOAD_TYPES_RULE.includes(file.type)) return "Formato no admitido. Usa PDF, JPG o PNG.";
  return null;
}
