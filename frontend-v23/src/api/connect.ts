import { apiClient } from "./client";

/**
 * 181 · Vínculo con ETNARA Connect. Con la integración apagada en el servidor las rutas responden 404 y el portal no
 * muestra nada. Solo la administración de la organización emite el código (un solo uso, 10 minutos) o desvincula.
 * Las cuentas quedan vinculadas, no fusionadas: Connect recibe solo el estado de la organización, nunca personas.
 */
export interface ConnectLinkStatus { linked: boolean; linkedAt: string | null }
export interface ConnectLinkCode { code: string; expiresAt: string }

export const connectApi = {
  status: (organizationId: string, token: string) => apiClient.get<ConnectLinkStatus>(`/organizations/${organizationId}/connect`, token),
  createCode: (organizationId: string, token: string) => apiClient.post<ConnectLinkCode>(`/organizations/${organizationId}/connect/link-code`, {}, token),
  unlink: (organizationId: string, token: string) => apiClient.post<void>(`/organizations/${organizationId}/connect/unlink`, {}, token),
  /** C-1: aserción firmada (2 min, un solo uso) para entrar en Connect; allí se pide además su código de verificación. */
  openConnect: (organizationId: string, token: string) => apiClient.post<{ url: string }>(`/organizations/${organizationId}/connect/login`, {}, token),
};

/** 182 · C-4: servicio de Connect que la familia autorizó pasar a Care (solo lo autorizado). */
export interface ConnectTransfer {
  id: string; status: "pending" | "accepted" | "rejected" | "withdrawn"; receivedAt: string; decidedAt: string | null;
  payload: { familia: { nombre: string; correo: string }; persona?: { etiqueta: string }; municipio?: string; servicio: { servicio?: string; inicio?: string; fin?: string | null; precio?: { centavos?: number; unidad?: string } } } | null;
  careRecipientId: string | null; linkedRecipient: { id: string; firstName: string; lastName: string } | null;
  /** Otras personas de la misma familia ya atendidas (sugerencias: por si es la misma persona con otro nombre). */
  familyRecipients?: { id: string; firstName: string; lastName: string }[];
}
export type ConnectDecision = { decision: "reject"; reason: string } | { decision: "accept"; recipientId: string } | { decision: "accept"; newRecipient: { firstName: string; lastName: string } };
export const connectTransfersApi = {
  list: (organizationId: string, token: string) => apiClient.get<{ transfers: ConnectTransfer[] }>(`/organizations/${organizationId}/connect/transfers`, token),
  decide: (organizationId: string, transferId: string, body: ConnectDecision, token: string) => apiClient.post<unknown>(`/organizations/${organizationId}/connect/transfers/${transferId}/decision`, body, token),
};
