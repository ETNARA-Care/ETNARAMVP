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
    <div className="relative isolate min-h-dvh flex flex-col items-center justify-center overflow-hidden bg-[var(--color-navy-950)] px-[var(--spacing-md)] py-16">
      {/* Fondo decorativo: cuadrícula fina y brillo. Sin texto ni datos. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          backgroundImage:
            "radial-gradient(640px 420px at 50% 18%, rgba(156,192,162,.22), transparent 65%), radial-gradient(520px 380px at 100% 100%, rgba(46,87,133,.45), transparent 60%), linear-gradient(rgba(185,205,179,.08) 1px, transparent 1px), linear-gradient(90deg, rgba(185,205,179,.08) 1px, transparent 1px)",
          backgroundSize: "auto, auto, 36px 36px, 36px 36px",
        }}
      />
      {submitting && <BrandSplash label={t("login.signingIn")} />}
      <LanguageSwitcher className="absolute right-[max(1rem,env(safe-area-inset-right))] top-[max(1rem,env(safe-area-inset-top))]" />
      <Card className="etnara-card-in w-full max-w-[400px] flex flex-col gap-5 border border-white/60 shadow-[0_0_0_1px_rgba(185,205,179,.18),0_30px_80px_rgba(0,0,0,.45),0_0_110px_rgba(156,192,162,.16)]">
        <div className="text-center">
          <img src={`${import.meta.env.BASE_URL}etnara-mark.svg`} alt="" width={52} height={52} className="mx-auto mb-3 h-[52px] w-[52px] rounded-2xl shadow-[0_8px_22px_rgba(15,24,48,.25)]" />
          <h1 className="font-display text-[length:var(--text-h1)] leading-tight text-[var(--color-text-primary)]">{t("appName", { ns: "common" })}</h1>
          <p className="text-[var(--text-small)] text-[var(--color-text-secondary)] mt-1">
            {t("login.tagline")}
          </p>
        </div>
        {pendingTotal > 0 && (
          <p role="status" data-testid="login-pending-records" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            {t("login.pendingRecords", { count: pendingTotal })}
          </p>
        )}
        {pendingMfa ? <SecondFactorStep /> : (
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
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
      </Card>
      <p className="mt-6 font-mono text-[11px] uppercase tracking-[.14em] text-white/55">{t("login.madeIn")}</p>
    </div>
  );
}
