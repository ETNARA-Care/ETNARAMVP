import { apiClient } from "./client";
import {
  offersQuery,
  type CareSetting,
  type NetworkApplication,
  type NetworkConsent,
  type NetworkOffer,
  type ReportReason,
} from "./networkRules";

/**
 * N2 · ETNARA Network — cliente de las rutas de la cuidadora (/me/network/*, backend N1 · 198 · 84aeac1).
 * Con el interruptor SHIFT_BOARD apagado TODAS responden 404 {error:"NOT_AVAILABLE"}: la interfaz muestra «Muy pronto».
 * Aquí no hay datos de ejemplo ni respaldos simulados: si el servidor no responde, la pantalla lo dice.
 */
const enc = encodeURIComponent;

export const listOffers = async (token: string, filters: { municipality?: string | null; careSetting?: CareSetting | null; compatibleOnly?: boolean } = {}) =>
  (await apiClient.get<{ items: NetworkOffer[] }>(`/me/network/offers${offersQuery(filters)}`, token)).items;

export const getOffer = async (token: string, offerId: string) =>
  (await apiClient.get<{ offer: NetworkOffer }>(`/me/network/offers/${enc(offerId)}`, token)).offer;

export const getOfferLogo = (token: string, offerId: string) => apiClient.getBinary(`/me/network/offers/${enc(offerId)}/logo`, token);

export const getNetworkConsent = (token: string) => apiClient.get<NetworkConsent>("/me/network/consent", token);

/**
 * Sin credenciales no se envía versión de consentimiento: el servidor no la pide y nada se comparte.
 * 219: `sharePhoto` solo se envía cuando la persona marcó la casilla (empieza desmarcada).
 */
export const applyToOffer = (token: string, offerId: string, input: { credentialIds: string[]; consentVersion: string | null; sharePhoto?: boolean }) =>
  apiClient.post<{ id: string }>(
    `/me/network/offers/${enc(offerId)}/applications`,
    {
      ...(input.credentialIds.length > 0 ? { credentialIds: input.credentialIds, consentVersion: input.consentVersion ?? undefined } : {}),
      ...(input.sharePhoto === true ? { sharePhoto: true } : {}),
    },
    token,
  );

export const reportOffer = (token: string, offerId: string, input: { reason: ReportReason; note?: string }) =>
  apiClient.post<{ ok: true }>(`/me/network/offers/${enc(offerId)}/flags`, input.note?.trim() ? { reason: input.reason, note: input.note.trim() } : { reason: input.reason }, token);

export const listMyApplications = async (token: string) =>
  (await apiClient.get<{ items: NetworkApplication[] }>("/me/network/applications", token)).items;

export const withdrawApplication = (token: string, id: string) =>
  apiClient.post<{ status: "WITHDRAWN" }>(`/me/network/applications/${enc(id)}/withdraw`, {}, token);

export const revokeApplicationConsent = (token: string, id: string) =>
  apiClient.post<{ status: "WITHDRAWN" | "CONSENT_REVOKED" }>(`/me/network/applications/${enc(id)}/revoke-consent`, {}, token);

export const respondToSelection = (token: string, id: string, body: { accept: boolean; sharePhone?: boolean; shareEmail?: boolean; joinOrganization?: boolean }) =>
  apiClient.post<{ status: "ACCEPTED" | "DECLINED" }>(`/me/network/applications/${enc(id)}/respond`, body, token);

export * from "./networkRules";
