import { apiClient } from "./client";
import { orgCapabilitiesOf, type OfferInput, type OrgApplication, type OrgCapabilities, type OrgCredential, type OrgDecision, type OrgOffer } from "./networkAdminRules";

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
/** N5C: la oferta y lo que admite el backend (sin `capabilities` = backend anterior: sin pausa ni liberación). */
export async function getOrgOfferFull(token: string, orgId: string, offerId: string): Promise<{ offer: OrgOffer; capabilities: OrgCapabilities }> {
  const r = await apiClient.get<{ offer: OrgOffer; capabilities?: Partial<OrgCapabilities> }>(`${base(orgId)}/offers/${enc(offerId)}`, token);
  return { offer: r.offer, capabilities: orgCapabilitiesOf(r.capabilities) };
}
const reasonBody = (code: string, note: string) => ({ reasonCode: code, ...(note.trim() ? { reasonNote: note.trim() } : {}) });
/** N5C (215): pausa voluntaria (solo publicada, sin selecciones vigentes). */
export const pauseOffer = (token: string, orgId: string, offerId: string, code: string, note: string) =>
  apiClient.post<{ status: "PAUSED"; pausedReason: "ORGANIZATION" }>(`${base(orgId)}/offers/${enc(offerId)}/pause`, reasonBody(code, note), token);
/** N5C (215): liberar una solicitud aceptada (nunca una contratación confirmada). */
export const releaseApplication = (token: string, orgId: string, applicationId: string, code: string, note: string) =>
  // La confirmación del diálogo viaja también al servidor (215 la exige).
  apiClient.post<{ status: "CLOSED" }>(`${base(orgId)}/applications/${enc(applicationId)}/release`, { ...reasonBody(code, note), confirm: true }, token);
export const listOfferDecisions = async (token: string, orgId: string, offerId: string) =>
  (await apiClient.get<{ items: OrgDecision[] }>(`${base(orgId)}/offers/${enc(offerId)}/decisions`, token)).items;
export const createOffer = (token: string, orgId: string, input: OfferInput) => apiClient.post<{ id: string }>(`${base(orgId)}/offers`, input, token);
export const updateOffer = (token: string, orgId: string, offerId: string, input: OfferInput) =>
  apiClient.put<{ id: string }>(`${base(orgId)}/offers/${enc(offerId)}`, input, token);
/** Sin vencimiento propio el servidor usa el inicio del turno (y nunca más de 30 días). */
export const publishOffer = (token: string, orgId: string, offerId: string, expiresAt: string | null) =>
  apiClient.post<{ status: "PUBLISHED"; expiresAt: string }>(`${base(orgId)}/offers/${enc(offerId)}/publish`, expiresAt ? { expiresAt } : {}, token);
/** Con N5C, si entretanto alcanzó el umbral de reportes, queda retenida por reportes: `{status: "PAUSED", pausedReason: "REPORTS"}`. */
export const resumeOffer = (token: string, orgId: string, offerId: string) =>
  apiClient.post<{ status: "PUBLISHED" | "PAUSED"; pausedReason?: "REPORTS" }>(`${base(orgId)}/offers/${enc(offerId)}/resume`, {}, token);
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
