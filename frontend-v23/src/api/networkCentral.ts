/**
 * N4 · cliente de ETNARA Network para ETNARA Central. Solo las rutas existentes de N1 (198) y la LECTURA de productos (197).
 * - No hay función para cambiar productos: en N4 la tarjeta es de solo lectura (decisión de 14-dic, condición 2).
 * - Las rutas /platform/* no están en OFFLINE_READABLE: nada de esto se recuerda para uso sin conexión.
 * - Ninguna ruta trae ni pide quién reportó.
 */
import { apiClient } from "./client";
import { capabilitiesOf, type AuditItem, type CentralCapabilities, type CentralOffer, type CentralReport, type CentralSettings, type IdentityExpiring, type IdentityRecord, type OfferAction, type OrganizationProducts, type ReasonChoice } from "./networkCentralRules";

export * from "./networkCentralRules";

const q = (params: Record<string, string | null | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) s.set(k, v);
  const t = s.toString();
  return t ? `?${t}` : "";
};
const org = (id: string) => `/platform/organizations/${encodeURIComponent(id)}`;

export const getCentralSettings = async (token: string) => (await apiClient.get<{ settings: CentralSettings }>("/platform/network/settings", token)).settings;
/** Límites y lo que admite el backend (212). Sin `capabilities` = backend anterior: todo se comporta como en N4. */
export async function getCentralSettingsFull(token: string): Promise<{ settings: CentralSettings; capabilities: CentralCapabilities }> {
  const r = await apiClient.get<{ settings: CentralSettings; capabilities?: Partial<CentralCapabilities> }>("/platform/network/settings", token);
  return { settings: r.settings, capabilities: capabilitiesOf(r.capabilities) };
}
/** Cuerpo del motivo: texto libre (212) o categoría con nota (214, reasonCodes). */
const reasonBody = (r: string | ReasonChoice) => typeof r === "string" ? { reason: r.trim() }
  : { reasonCode: r.code, ...(r.note.trim() ? { reasonNote: r.note.trim() } : {}) };
/** Con auditV2 se envían el motivo y la versión leída (concurrencia); sin auditV2, el cuerpo estricto de 198. */
export const putCentralSettings = async (body: Omit<CentralSettings, "updatedAt">, token: string, audit?: { reason: string | ReasonChoice; expectedUpdatedAt: string | null }) =>
  (await apiClient.put<{ settings: CentralSettings }>("/platform/network/settings",
    audit ? { ...body, ...reasonBody(audit.reason), ...(audit.expectedUpdatedAt ? { expectedUpdatedAt: audit.expectedUpdatedAt } : {}) } : body, token)).settings;

export const listCentralOffers = async (filters: { organizationId?: string | null; status?: string | null }, token: string) =>
  (await apiClient.get<{ items: CentralOffer[] }>(`/platform/network/offers${q({ organizationId: filters.organizationId, status: filters.status })}`, token)).items;
export const centralOfferAction = (offerId: string, action: OfferAction, reason: string | ReasonChoice, token: string) =>
  apiClient.post<{ ok: true; status?: string }>(`/platform/network/offers/${encodeURIComponent(offerId)}/action`, { action, ...reasonBody(reason) }, token);
export interface Page<T> { items: T[]; nextCursor: string | null }
/** A6 (214, pagedLists): página de ofertas con cursor; ninguna queda fuera por antigüedad. */
export const listCentralOffersPage = (filters: { organizationId?: string | null; status?: string | null }, cursor: string | null, token: string, limit = 50) =>
  apiClient.get<Page<CentralOffer>>(`/platform/network/offers${q({ organizationId: filters.organizationId, status: filters.status, cursor, limit: String(limit) })}`, token);
export const listCentralReportsPage = (filters: { status?: string | null; offerId?: string | null; organizationId?: string | null }, cursor: string | null, token: string, limit = 50) =>
  apiClient.get<Page<CentralReport>>(`/platform/network/flags${q({ status: filters.status, offerId: filters.offerId, organizationId: filters.organizationId, cursor, limit: String(limit) })}`, token);
/** A5 (214): identidades vigentes que vencen en `days` días (y vencidas hace ≤ 30 días). */
export const listIdentityExpiring = async (days: number, token: string) =>
  (await apiClient.get<{ items: IdentityExpiring[] }>(`/platform/network/identity-expiring?days=${days}`, token)).items;

/** `offerId` solo con auditV2 (el backend anterior rechaza parámetros desconocidos). */
export const listCentralReports = async (status: string | null, token: string, offerId?: string | null) =>
  (await apiClient.get<{ items: CentralReport[] }>(`/platform/network/flags${q({ status, offerId })}`, token)).items;
/** Sin motivo: cuerpo estricto de 198 (backend anterior). Con motivo (auditV2): queda registrado. */
export const reviewCentralReport = (reportId: string, decision: "UPHELD" | "DISMISSED", token: string, reason?: string | ReasonChoice) =>
  apiClient.post<{ ok: true; offerStatus?: string }>(`/platform/network/flags/${encodeURIComponent(reportId)}/review`, reason ? { decision, ...reasonBody(reason) } : { decision }, token);
/** A10 (212): una oferta por id, aunque no esté entre las 200 más recientes. */
export const getCentralOffer = async (offerId: string, token: string) =>
  (await apiClient.get<{ offer: CentralOffer }>(`/platform/network/offers/${encodeURIComponent(offerId)}`, token)).offer;
/** A3 (212): auditoría unificada con cursor opaco. */
export async function listCentralAudit(f: { organizationId?: string | null; offerId?: string | null; sources?: string[] | null; from?: string | null; to?: string | null; cursor?: string | null; limit?: number }, token: string) {
  // 214 (auditAsOf): además `asOf` y `countThroughLast` (filas hasta la última devuelta) para detectar las que llegan tarde.
  return apiClient.get<{ items: AuditItem[]; nextCursor: string | null; asOf?: string; countThroughLast?: number | null }>(`/platform/network/audit${q({
    organizationId: f.organizationId, offerId: f.offerId, sources: f.sources?.length ? f.sources.join(",") : null, from: f.from, to: f.to, cursor: f.cursor,
    limit: f.limit ? String(f.limit) : null })}`, token);
}

export const getNetworkIdentity = async (organizationId: string, token: string) =>
  (await apiClient.get<{ items: IdentityRecord[] }>(`${org(organizationId)}/network-identity`, token)).items;
export const verifyNetworkIdentity = (organizationId: string, body: { evidence: unknown[]; expiresOn: string | null }, token: string) =>
  apiClient.post<{ id: string }>(`${org(organizationId)}/network-identity`, body, token);
export const revokeNetworkIdentity = (organizationId: string, reason: string, token: string) =>
  apiClient.post<{ offersPaused: number }>(`${org(organizationId)}/network-identity/revoke`, { reason: reason.trim() }, token);

/** Solo lectura (197). */
export const getOrganizationProducts = (organizationId: string, token: string) =>
  apiClient.get<OrganizationProducts>(`${org(organizationId)}/products`, token);
