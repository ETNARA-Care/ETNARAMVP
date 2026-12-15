/**
 * N4 · cliente de ETNARA Network para ETNARA Central. Solo las rutas existentes de N1 (198) y la LECTURA de productos (197).
 * - No hay función para cambiar productos: en N4 la tarjeta es de solo lectura (decisión de 14-dic, condición 2).
 * - Las rutas /platform/* no están en OFFLINE_READABLE: nada de esto se recuerda para uso sin conexión.
 * - Ninguna ruta trae ni pide quién reportó.
 */
import { apiClient } from "./client";
import type { CentralOffer, CentralReport, CentralSettings, IdentityRecord, OfferAction, OrganizationProducts } from "./networkCentralRules";

export * from "./networkCentralRules";

const q = (params: Record<string, string | null | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) s.set(k, v);
  const t = s.toString();
  return t ? `?${t}` : "";
};
const org = (id: string) => `/platform/organizations/${encodeURIComponent(id)}`;

export const getCentralSettings = async (token: string) => (await apiClient.get<{ settings: CentralSettings }>("/platform/network/settings", token)).settings;
export const putCentralSettings = async (body: Omit<CentralSettings, "updatedAt">, token: string) =>
  (await apiClient.put<{ settings: CentralSettings }>("/platform/network/settings", body, token)).settings;

export const listCentralOffers = async (filters: { organizationId?: string | null; status?: string | null }, token: string) =>
  (await apiClient.get<{ items: CentralOffer[] }>(`/platform/network/offers${q({ organizationId: filters.organizationId, status: filters.status })}`, token)).items;
export const centralOfferAction = (offerId: string, action: OfferAction, reason: string, token: string) =>
  apiClient.post<{ ok: true }>(`/platform/network/offers/${encodeURIComponent(offerId)}/action`, { action, reason: reason.trim() }, token);

export const listCentralReports = async (status: string | null, token: string) =>
  (await apiClient.get<{ items: CentralReport[] }>(`/platform/network/flags${q({ status })}`, token)).items;
/** El cuerpo es estricto en el servidor: solo la decisión (sin motivo; ver ampliación A2). */
export const reviewCentralReport = (reportId: string, decision: "UPHELD" | "DISMISSED", token: string) =>
  apiClient.post<{ ok: true }>(`/platform/network/flags/${encodeURIComponent(reportId)}/review`, { decision }, token);

export const getNetworkIdentity = async (organizationId: string, token: string) =>
  (await apiClient.get<{ items: IdentityRecord[] }>(`${org(organizationId)}/network-identity`, token)).items;
export const verifyNetworkIdentity = (organizationId: string, body: { evidence: unknown[]; expiresOn: string | null }, token: string) =>
  apiClient.post<{ id: string }>(`${org(organizationId)}/network-identity`, body, token);
export const revokeNetworkIdentity = (organizationId: string, reason: string, token: string) =>
  apiClient.post<{ offersPaused: number }>(`${org(organizationId)}/network-identity/revoke`, { reason: reason.trim() }, token);

/** Solo lectura (197). */
export const getOrganizationProducts = (organizationId: string, token: string) =>
  apiClient.get<OrganizationProducts>(`${org(organizationId)}/products`, token);
