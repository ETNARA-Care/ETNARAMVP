import { apiClient } from "./client";

/** 183 · C-5: plan ETNARA de la organización (Care o Premium). Con Stripe apagado en el servidor: 404 y no se muestra. */
export type SaasPlanCode = "care_esencial" | "care_profesional" | "care_avanzado" | "premium";
export interface SaasStatus {
  entitlement: { plan: SaasPlanCode | null; premium: boolean; status: string | null; activeUntil: string | null; cancelAtPeriodEnd: boolean };
  plans: { code: SaasPlanCode; includesConnect: boolean; available: boolean; amountCents: number | null }[];
  /** Premium programado para cuando termina lo ya pagado en Connect (sin cobros superpuestos). */
  pendingPremiumAt?: string | null; connectPlanUntil?: string | null;
  /** Los 30 días gratuitos de Connect todavía no empiezan: Premium (que incluye Connect) aún no se ofrece. */
  connectFreePending?: boolean;
}
export const saasApi = {
  status: (organizationId: string, token: string) => apiClient.get<{ saas: SaasStatus; mode: "test" }>(`/organizations/${organizationId}/saas`, token),
  upgradePremium: (organizationId: string, token: string) => apiClient.post<{ scheduled: boolean; applyAt?: string; applied?: boolean }>(`/organizations/${organizationId}/saas/premium`, {}, token),
  checkout: (organizationId: string, plan: SaasPlanCode, token: string) => apiClient.post<{ url: string }>(`/organizations/${organizationId}/saas/checkout`, { plan }, token),
};
