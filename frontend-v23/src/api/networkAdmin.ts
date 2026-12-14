import { apiClient } from "./client";
import type { OfferInput, OrgApplication, OrgCredential, OrgOffer } from "./networkAdminRules";

/**
 * N3 · ETNARA Network — cliente de las rutas de la organización (/organizations/:id/network/*, backend N1 · 198 · 84aeac1).
 * Solo la administración de una organización con Network. Con SHIFT_BOARD apagado todas responden 404 NOT_AVAILABLE.
 * Sin datos de ejemplo ni respaldos simulados, y nada de esto se recuerda para uso sin conexión: estas rutas no están en
 * OFFLINE_READABLE (client.ts), así que perfiles, contactos y credenciales viven solo mientras la pantalla está abierta.
 */
const enc = encodeURIComponent;
const base = (orgId: string) => `/organizations/${enc(orgId)}/network`;

export const getOrgIdentity = (token: string, orgId: string) => apiClient.get<{ identityVerified: boolean }>(`${base(orgId)}/identity`, token);
export const listOrgOffers = async (token: string, orgId: string) => (await apiClient.get<{ items: OrgOffer[] }>(`${base(orgId)}/offers`, token)).items;
export const getOrgOffer = async (token: string, orgId: string, offerId: string) =>
  (await apiClient.get<{ offer: OrgOffer }>(`${base(orgId)}/offers/${enc(offerId)}`, token)).offer;
export const createOffer = (token: string, orgId: string, input: OfferInput) => apiClient.post<{ id: string }>(`${base(orgId)}/offers`, input, token);
export const updateOffer = (token: string, orgId: string, offerId: string, input: OfferInput) =>
  apiClient.put<{ id: string }>(`${base(orgId)}/offers/${enc(offerId)}`, input, token);
/** Sin vencimiento propio el servidor usa el inicio del turno (y nunca más de 30 días). */
export const publishOffer = (token: string, orgId: string, offerId: string, expiresAt: string | null) =>
  apiClient.post<{ status: "PUBLISHED"; expiresAt: string }>(`${base(orgId)}/offers/${enc(offerId)}/publish`, expiresAt ? { expiresAt } : {}, token);
export const resumeOffer = (token: string, orgId: string, offerId: string) => apiClient.post<{ status: "PUBLISHED" }>(`${base(orgId)}/offers/${enc(offerId)}/resume`, {}, token);
export const closeOffer = (token: string, orgId: string, offerId: string) => apiClient.post<{ status: "CLOSED" }>(`${base(orgId)}/offers/${enc(offerId)}/close`, {}, token);
export const listOfferApplications = async (token: string, orgId: string, offerId: string) =>
  (await apiClient.get<{ items: OrgApplication[] }>(`${base(orgId)}/offers/${enc(offerId)}/applications`, token)).items;
export const getApplicationCredentials = async (token: string, orgId: string, applicationId: string) =>
  (await apiClient.get<{ items: OrgCredential[] }>(`${base(orgId)}/applications/${enc(applicationId)}/credentials`, token)).items;
export const decideApplication = (token: string, orgId: string, applicationId: string, action: "SHORTLIST" | "SELECT" | "REJECT") =>
  apiClient.post<{ status: string }>(`${base(orgId)}/applications/${enc(applicationId)}/decision`, { action }, token);
export const confirmHire = (token: string, orgId: string, applicationId: string) =>
  apiClient.post<{ status: "HIRED"; hireMode: "IN_ETNARA" | "EXTERNAL" }>(`${base(orgId)}/applications/${enc(applicationId)}/hire`, {}, token);
export const getApplicationContact = async (token: string, orgId: string, applicationId: string) =>
  (await apiClient.get<{ contact: { phone: string | null; email: string | null } }>(`${base(orgId)}/applications/${enc(applicationId)}/contact`, token)).contact;

export * from "./networkAdminRules";
