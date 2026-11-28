import { apiClient } from "./client";

/** 183 · C-5: plan ETNARA de la organización (Care o Premium). Con Stripe apagado en el servidor: 404 y no se muestra. */
export type SaasPlanCode = "care_esencial" | "care_profesional" | "care_avanzado" | "premium";
export interface SaasStatus {
  entitlement: { plan: SaasPlanCode | null; premium: boolean; status: string | null; activeUntil: string | null; cancelAtPeriodEnd: boolean };
  plans: { code: SaasPlanCode; includesConnect: boolean; available: boolean; amountCents: number | null }[];
}
export const saasApi = {
  status: (organizationId: string, token: string) => apiClient.get<{ saas: SaasStatus; mode: "test" }>(`/organizations/${organizationId}/saas`, token),
  checkout: (organizationId: string, plan: SaasPlanCode, token: string) => apiClient.post<{ url: string }>(`/organizations/${organizationId}/saas/checkout`, { plan }, token),
};
