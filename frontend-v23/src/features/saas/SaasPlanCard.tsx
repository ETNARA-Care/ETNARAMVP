import { useCallback, useEffect, useState } from "react";
import { CreditCard } from "lucide-react";
import { getToken } from "@/auth/token";
import { saasApi, type SaasPlanCode, type SaasStatus } from "@/api/saas";
import { Badge, Button, Card, Skeleton, useToast } from "@/components/ui";

/**
 * 183 · C-5: «Plan ETNARA». Todo miembro ve el plan vigente; solo la administración abre la página de pago de Stripe
 * (modo de prueba: sin dinero real; la tarjeta se escribe solo en Stripe). Premium incluye ETNARA Connect con UN solo
 * cobro. Con una suscripción viva no se ofrece otra: el cambio de plan se hace en esa misma suscripción.
 */
/** 29-nov · Lanzamiento de Connect: Premium incluye Connect, que tiene 30 días gratuitos que aún no empiezan. */
const PREMIUM_ESPERA = "ETNARA Premium estará disponible cuando empiecen tus 30 días gratuitos de ETNARA Connect (al abrir a las familias). Así no pagas Connect antes de tiempo.";
const NOMBRE: Record<SaasPlanCode, string> = { care_esencial: "Care Esencial", care_profesional: "Care Profesional", care_avanzado: "Care Avanzado", premium: "ETNARA Premium (Care + Connect)" };
const money = (c: number | null) => (c === null ? "Precio por definir" : `${(c / 100).toLocaleString("es-PR", { style: "currency", currency: "USD" })} al mes`);

export function SaasPlanCard({ organizationId, isAdmin }: { organizationId: string; isAdmin: boolean }) {
  const { show } = useToast();
  const [s, setS] = useState<SaasStatus | null | "hidden" | "error">(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const token = getToken(); if (!token) return;
    try { setS((await saasApi.status(organizationId, token)).saas); }
    catch (e) { setS((e as { status?: number } | null)?.status === 404 ? "hidden" : "error"); }
  }, [organizationId]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- load on mount, as the other panels
  useEffect(() => { void load(); }, [load]);
  if (s === "hidden") return null;

  async function pagar(plan: SaasPlanCode) {
    const token = getToken(); if (!token) return;
    setBusy(true);
    try { const { url } = await saasApi.checkout(organizationId, plan, token); if (url.startsWith("https://checkout.stripe.com/")) window.location.assign(url); }
    catch { show("No se pudo abrir la página de pago.", "danger"); }
    finally { setBusy(false); }
  }
  async function premium() {
    const token = getToken(); if (!token) return;
    setBusy(true);
    try {
      const r = await saasApi.upgradePremium(organizationId, token);
      show(r.scheduled ? "Premium quedó programado para cuando termine lo que ya pagaste en Connect." : "Cambio a Premium enviado a Stripe.", "success");
      await load();
    } catch { show("No se pudo pasar a Premium.", "danger"); }
    finally { setBusy(false); }
  }
  const fecha = (iso: string) => new Date(iso).toLocaleDateString("es-PR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Puerto_Rico" });
  const e = s && typeof s === "object" ? s.entitlement : null;
  return (
    <Card aria-label="Plan ETNARA" data-testid="saas-plan">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-medium text-[var(--color-text-primary)]"><CreditCard size={20} aria-hidden /> Plan ETNARA</p>
        <Badge tone="warning">Stripe · modo de prueba</Badge>
      </div>
      {s === null ? <Skeleton className="mt-3 h-10" />
        : s === "error" ? <p className="mt-2 text-[var(--text-small)] text-[var(--color-danger-700)]">No se pudo cargar el plan.</p>
        : e?.plan ? (
          <p className="mt-2 text-[var(--text-small)] text-[var(--color-text-secondary)]">
            <strong className="text-[var(--color-text-primary)]">{NOMBRE[e.plan]}</strong>
            {e.activeUntil && <> · {e.cancelAtPeriodEnd ? "termina" : "se renueva"} el {new Date(e.activeUntil).toLocaleDateString("es-PR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Puerto_Rico" })}</>}
            {e.premium && <> · incluye ETNARA Connect (un solo cobro)</>}
            {s && typeof s === "object" && s.pendingPremiumAt && <><br />Premium empieza el {fecha(s.pendingPremiumAt)}, cuando termina lo ya pagado en Connect.</>}
            {!e.premium && s && typeof s === "object" && s.connectFreePending && <><br /><span data-testid="premium-espera-connect">{PREMIUM_ESPERA}</span></>}
            {isAdmin && !e.premium && s && typeof s === "object" && !s.pendingPremiumAt && !s.connectFreePending && s.plans.some((p) => p.code === "premium" && p.available) && <>
              <br /><Button className="mt-2" variant="secondary" disabled={busy} onClick={() => void premium()}>Pasar a ETNARA Premium (Care + Connect)</Button></>}
          </p>
        ) : (
          <div className="mt-2 flex flex-col gap-2">
            <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">Todavía no tienes un plan. No se cobra dinero real: es el modo de prueba de Stripe.</p>
            {s.connectFreePending && <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]" data-testid="premium-espera-connect">{PREMIUM_ESPERA}</p>}
            {isAdmin && s.plans.filter((p) => p.available && !(p.code === "premium" && s.connectFreePending)).map((p) => (
              <Button key={p.code} variant={p.code === "premium" ? "primary" : "secondary"} disabled={busy} onClick={() => void pagar(p.code)}>{NOMBRE[p.code]} · {money(p.amountCents)}</Button>
            ))}
            {!isAdmin && <p className="text-[var(--text-caption)] text-[var(--color-text-muted)]">La administración de tu organización elige el plan.</p>}
          </div>
        )}
    </Card>
  );
}
