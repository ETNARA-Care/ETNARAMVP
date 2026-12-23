import { BrandSplash } from "@/components/BrandSplash";
import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { Button, Input, Card } from "@/components/ui";
import { MfaRequiredError, useAuth } from "@/auth/AuthProvider";
import { SecondFactorStep } from "@/features/auth/SecondFactorStep";
import { resolveExperienceRoute } from "@/auth/roles";
import { useZeroOrgDestination } from "@/features/professional/useZeroOrgDestination";
import { loginErrorMessage } from "@/auth/errorMessages";
import type { ApiError } from "@/api/client";
import { LanguageSwitcher } from "@/features/i18n/LanguageSwitcher";
import { pendingOnDevice } from "@/offline/pendingVault";
import { readPendingOpen } from "@/features/push/pendingOpen";

export function LoginPage() {
  const { status, login, pendingMfa, organizations, activeOrganization, roles, isPlatformAdmin } = useAuth();
  const zeroOrg = useZeroOrgDestination();
  const navigate = useNavigate();
  const { t } = useTranslation("auth");

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // The error is kept as its cause, not as text, so it follows a language change.
  const [loginError, setLoginError] = useState<ApiError | null>(null);
  // C3: registros sin enviar guardados en este teléfono (solo el total: ni de quién ni qué son).
  const [pendingTotal, setPendingTotal] = useState(0);
  useEffect(() => {
    let cancelled = false;
    pendingOnDevice().then((r) => { if (!cancelled) setPendingTotal(r.total); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  // Si el bootstrap ya resolvió una sesión válida (ej. refresh con token
  // vigente) o el login recién terminó, navega a la experiencia correcta
  // en cuanto haya suficiente información para decidir a dónde.
  useEffect(() => {
    if (status !== "authenticated") return;
    // Push (146): si se tocó un aviso sin sesión, vuelve a /abrir (que elige la agencia del aviso).
    if (readPendingOpen()) { navigate("/abrir", { replace: true }); return; }
    if (!isPlatformAdmin && organizations.length > 1 && !activeOrganization) {
      navigate("/select-organization", { replace: true });
      return;
    }
    // PR 4: cuenta sin organizaciones CON perfil profesional (o alta abierta) -> Perfil Profesional; si no, igual que antes.
    if (zeroOrg && zeroOrg !== "pending") { navigate(zeroOrg, { replace: true }); return; }
    const route = resolveExperienceRoute(roles, isPlatformAdmin);
    if (route) navigate(route, { replace: true });
  }, [status, organizations, activeOrganization, roles, isPlatformAdmin, navigate, zeroOrg]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setLoginError(null);
    try {
      await login(identifier.trim(), password);
      // La navegación ocurre en el useEffect de arriba una vez que
      // status/roles se actualicen -- login() ya esperó a /me internamente.
    } catch (err) {
      // DUET-B-004: contraseña correcta, falta el código (o activar la app). Se muestra el segundo paso.
      if (err instanceof MfaRequiredError) { setPassword(""); return; }
      setLoginError(err as ApiError);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative isolate flex min-h-dvh flex-col items-center overflow-hidden bg-[var(--color-navy-950)] sm:justify-center sm:px-[var(--spacing-md)] sm:py-12 lg:p-0">
      {submitting && <BrandSplash label={t("login.signingIn")} />}
      <LanguageSwitcher className="absolute right-[max(1rem,env(safe-area-inset-right))] top-[max(1rem,env(safe-area-inset-top))] z-10 lg:hidden" />
      {/* 21-dic: en computadora el formulario ocupa la columna clara, así que el selector va en su versión clara. */}
      <LanguageSwitcher tone="light" className="absolute right-6 top-6 z-10 hidden lg:inline-flex" />
      {/* 20-dic: franja de marca arriba (ondas decorativas, sin texto ni datos) y el formulario en una hoja clara que sube. */}
      <div className="flex min-h-dvh w-full max-w-[440px] flex-1 flex-col sm:min-h-0 sm:flex-none sm:overflow-hidden sm:rounded-[32px] sm:shadow-[0_30px_80px_rgba(0,0,0,.45),0_0_0_1px_rgba(185,205,179,.16)] lg:min-h-dvh lg:max-w-none lg:flex-row lg:rounded-none lg:shadow-none">
        <div className="etnara-login-hero relative flex min-h-[15.5rem] flex-[0_0_36dvh] flex-col items-center justify-center overflow-hidden px-6 pb-[4.5rem] pt-[max(3.25rem,env(safe-area-inset-top))] text-center sm:flex-none lg:flex-1 lg:items-start lg:px-[clamp(3.5rem,7vw,8rem)] lg:pb-36 lg:text-left">
          <svg aria-hidden="true" className="etnara-login-waves pointer-events-none absolute inset-x-0 top-0 h-[calc(100%+12px)] w-full" viewBox="0 0 440 320" preserveAspectRatio="none">
            <path className="w1" fill="#1A2B55" d="M0 96c60-34 120-34 190-6s150 34 250-14v244H0z" />
            <path className="w2" fill="#22407A" d="M0 150c70-30 140-22 210 6s150 22 230-22v186H0z" />
            <path className="w3" fill="#2E5785" d="M0 204c80-26 150-14 220 8s140 12 220-26v134H0z" />
            <path className="w4" fill="#3A6C9A" d="M0 266c90-22 160-8 230 8s130 4 210-24v70H0z" />
            <path className="w5" fill="none" stroke="#A9D6B0" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" d="M-20 267c95-23 170-9 245 7s135 4 235-26" />
            <path className="w5" fill="none" stroke="#A9D6B0" strokeOpacity=".35" strokeWidth="9" strokeLinecap="round" vectorEffect="non-scaling-stroke" d="M-20 267c95-23 170-9 245 7s135 4 235-26" />
          </svg>
          <div className="etnara-login-brand relative">
            <img src={`${import.meta.env.BASE_URL}etnara-mark.svg`} alt="" width={64} height={64} className="mx-auto mb-3 h-16 w-16 rounded-[20px] shadow-[0_12px_30px_rgba(0,0,0,.35)] ring-1 ring-white/15 lg:mx-0 lg:mb-7 lg:h-24 lg:w-24 lg:rounded-[28px]" />
            <h1 className="font-display text-[2rem] leading-tight text-white lg:text-[clamp(3.25rem,4.6vw,5.25rem)] lg:leading-[1.03]">{t("appName", { ns: "common" })}</h1>
            <p className="mx-auto mt-1 max-w-[18rem] text-[var(--text-small)] text-white/80 lg:mx-0 lg:mt-4 lg:max-w-[30rem] lg:text-[clamp(1.25rem,1.55vw,1.7rem)] lg:leading-snug">
              {t("login.tagline")}
            </p>
          </div>
        </div>
      <Card className="etnara-card-in etnara-login-sheet relative -mt-7 flex w-full flex-1 flex-col gap-5 rounded-none! rounded-t-[28px]! border-0! px-6! pb-[max(1.5rem,env(safe-area-inset-bottom))]! pt-7! shadow-[0_-10px_30px_rgba(8,14,32,.28)]! sm:flex-none lg:-ml-9 lg:mt-0 lg:w-[clamp(460px,38vw,660px)] lg:justify-center lg:rounded-none! lg:rounded-l-[36px]! lg:px-[clamp(3rem,4.6vw,5.5rem)]! lg:py-12! lg:shadow-[-18px_0_50px_rgba(8,14,32,.30)]!">
        {pendingTotal > 0 && (
          <p role="status" data-testid="login-pending-records" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            {t("login.pendingRecords", { count: pendingTotal })}
          </p>
        )}
        {pendingMfa ? <SecondFactorStep /> : (
        <form className="etnara-login-form flex flex-col gap-4" onSubmit={onSubmit}>
          <Input
            label={t("login.identifier")}
            type="text"
            name="identifier"
            autoComplete="username"
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
          />
          <Input
            label={t("login.password")}
            type="password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {loginError && (
            <p role="alert" className="text-[var(--text-small)] text-[var(--color-danger-700)]">{loginErrorMessage(loginError)}</p>
          )}
          <Button type="submit" size="lg" fullWidth loading={submitting}>
            {t("login.submit")}
          </Button>
          <Link to="/forgot-password" className="flex min-h-11 items-center justify-center text-[var(--text-small)] font-medium text-[var(--color-navy-700)] underline-offset-4 hover:underline">
            {t("login.forgot")}
          </Link>
        </form>
        )}
        <p className="flex items-center justify-center gap-2 border-t border-[var(--color-border,rgba(15,24,48,.1))] pt-4 font-mono text-[11px] tracking-wide text-[var(--color-text-secondary)]">
          <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full bg-emerald-600 shadow-[0_0_0_3px_rgba(5,150,105,.18)]" />
          {t("login.secure")}
        </p>
        <p className="mt-auto pt-2 text-center font-mono lg:mt-6 text-[11px] uppercase tracking-[.14em] text-[var(--color-text-muted)]">{t("login.madeIn")}</p>
      </Card>
      </div>
    </div>
  );
}
