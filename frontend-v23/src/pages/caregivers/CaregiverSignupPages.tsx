import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, BadgeCheck, CalendarClock, Clock, HeartHandshake, MailCheck, MapPin, ShieldCheck, Wallet } from "lucide-react";
import { Button, Input, Select } from "@/components/ui";
import type { ApiError } from "@/api/client";
import {
  completeSignup, getSignupLegalVersions, professionalErrorMessage, requestSignup, legalReady, type LegalVersions,
} from "@/api/professionalProfile";
import { PUERTO_RICO_MUNICIPALITIES } from "@/features/smartmatch/municipalities";
import { PrivacyNote, TURNSTILE_SITE_KEY, TurnstileWidget } from "@/features/professional/ProfessionalUi";
import { LegalAcceptText } from "@/features/professional/LegalLinks";

/**
 * ETNARA Perfil Profesional · registro gratuito del cuidador, sin invitación de una agencia (backend 190).
 * Interruptor CAREGIVER_PROFILE_SIGNUP apagado → el servidor responde 404 NOT_AVAILABLE y estas pantallas muestran
 * «próximamente». La pantalla de registro responde IGUAL exista o no el correo (nunca revela quién tiene cuenta).
 */

type Availability = "loading" | "open" | "closed";

function useSignupAvailability() {
  const [state, setState] = useState<Availability>("loading");
  const [versions, setVersions] = useState<LegalVersions | null>(null);
  useEffect(() => {
    let alive = true;
    getSignupLegalVersions()
      .then((v) => { if (alive) { setVersions(v); setState(legalReady(v) ? "open" : "closed"); } })
      .catch(() => { if (alive) setState("closed"); });
    return () => { alive = false; };
  }, []);
  return { state, versions };
}

function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-[var(--color-bg)]" data-portal="profesional">
      <header className="bg-[var(--color-navy-950)] px-5 pb-6 pt-[max(env(safe-area-inset-top),1.25rem)] text-white">
        <div className="mx-auto flex max-w-[480px] items-center justify-between">
          <Link to="/cuidadores" className="font-display text-xl tracking-tight">ETNARA <span className="text-[var(--color-ivory-200)]">Care</span></Link>
          <Link to="/login" className="inline-flex min-h-11 items-center text-[length:var(--text-small)] text-white/80 hover:text-white">Entrar</Link>
        </div>
      </header>
      <main className="mx-auto flex max-w-[480px] flex-col gap-5 px-5 pb-[max(env(safe-area-inset-bottom),2rem)] pt-6">{children}</main>
    </div>
  );
}

function ComingSoon() {
  return (
    <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 text-center" data-testid="signup-closed">
      <Clock size={32} aria-hidden className="mx-auto text-[var(--color-navy-700)]" />
      <h2 className="mt-3 font-display text-[length:var(--text-h3)] text-[var(--color-text-primary)]">Muy pronto</h2>
      <p className="mt-2 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">
        Estamos preparando el registro gratuito para cuidadores. Si ya trabajas con una agencia u hogar en ETNARA, entra con tu cuenta.
      </p>
      <Link to="/login" className="mt-4 block"><Button fullWidth size="lg" variant="secondary">Entrar con mi cuenta</Button></Link>
    </div>
  );
}

const BENEFITS = [
  { icon: BadgeCheck, title: "Tu perfil profesional", text: "Experiencia, idiomas y presentación, en un solo lugar." },
  { icon: MapPin, title: "Dónde quieres trabajar", text: "Tu municipio y hasta 10 donde te interesa trabajar." },
  { icon: CalendarClock, title: "Tu disponibilidad", text: "Días, horarios y tipo de empleo que prefieres." },
  { icon: Wallet, title: "Tu cartera de credenciales", text: "Próximamente: tus certificados, siempre contigo." },
] as const;

/** /cuidadores — «Únete a ETNARA Care» (P2: enlazable luego desde la página comercial). */
export function CaregiverJoinPage() {
  const { state } = useSignupAvailability();
  return (
    <PublicShell>
      <section className="-mx-5 -mt-6 bg-[var(--color-navy-950)] px-5 pb-8 text-white">
        <p className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] bg-white/10 px-3 py-1 text-[length:var(--text-caption)]"><HeartHandshake size={14} aria-hidden /> Para cuidadores en Puerto Rico</p>
        <h1 className="mt-4 font-display text-[length:var(--text-h1)] leading-[1.1]">Tu perfil profesional, gratis y siempre tuyo</h1>
        <p className="mt-3 text-[length:var(--text-body-lg)] text-white/80">Crea tu cuenta sin necesidad de una invitación. Tú decides qué compartes y con quién.</p>
        {state === "closed" ? (
          <p className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-[var(--radius-pill)] border border-white/30 px-5 font-medium text-white/90" data-testid="join-cta-soon">Muy pronto</p>
        ) : (
          <Link to="/cuidadores/registro" data-testid="join-cta" aria-disabled={state !== "open"}
            className={`mt-6 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[var(--radius-pill)] bg-white px-5 text-[length:var(--text-body-lg)] font-semibold text-[var(--color-navy-950)] shadow-[0_6px_20px_rgba(0,0,0,0.25)] ${state !== "open" ? "pointer-events-none opacity-70" : ""}`}>
            Crear mi perfil gratis <ArrowRight size={18} aria-hidden />
          </Link>
        )}
      </section>
      <ul className="flex flex-col gap-3" aria-label="Qué incluye">
        {BENEFITS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-success-100)] text-[var(--color-success-700)]"><Icon size={20} aria-hidden /></span>
            <span><span className="block font-medium text-[var(--color-text-primary)]">{title}</span><span className="block text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{text}</span></span>
          </li>
        ))}
      </ul>
      <PrivacyNote>Tu perfil es privado. Ninguna agencia ni hogar lo ve sin tu permiso, y nunca publicamos tus datos ni tus credenciales.</PrivacyNote>
      {state === "closed" ? <ComingSoon /> : (
        <Link to="/cuidadores/registro" className="block" aria-disabled={state !== "open"}>
          <Button fullWidth size="lg" disabled={state !== "open"} loading={state === "loading"}>Crear mi perfil gratis</Button>
        </Link>
      )}
      <p className="text-center text-[length:var(--text-small)] text-[var(--color-text-secondary)]">¿Ya tienes cuenta? <Link to="/login" className="font-medium text-[var(--color-text-primary)] underline">Entrar</Link></p>
    </PublicShell>
  );
}

/** /cuidadores/registro — correo + verificación de seguridad; respuesta uniforme. */
export function CaregiverSignupPage() {
  const { state } = useSignupAvailability();
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState(""); // trampa invisible para robots
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const onToken = useCallback((t: string | undefined) => setTurnstileToken(t), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setProblem(null);
    try {
      await requestSignup(email.trim().toLowerCase(), turnstileToken, website);
      setSent(true);
    } catch (caught) {
      const e = caught as ApiError;
      if (e.status === 0 || e.status === 429 || e.status === 400) setProblem(e.status === 400 ? "Escribe un correo electrónico válido." : professionalErrorMessage(e));
      else if (e.status === 404) setProblem("El registro todavía no está disponible.");
      else setSent(true); // cualquier otra respuesta: el mismo mensaje neutral
    } finally { setSubmitting(false); }
  }

  return (
    <PublicShell>
      <Link to="/cuidadores" className="inline-flex min-h-11 items-center gap-1.5 text-[length:var(--text-small)] text-[var(--color-text-secondary)]"><ArrowLeft size={16} aria-hidden /> Volver</Link>
      {sent ? (
        <div className="flex flex-col gap-4 text-center" data-testid="signup-sent">
          <MailCheck size={44} aria-hidden className="mx-auto text-[var(--color-success-700)]" />
          <h1 className="font-display text-[length:var(--text-h2)] leading-tight text-[var(--color-text-primary)]">Revisa tu correo</h1>
          <p className="text-[length:var(--text-body)] text-[var(--color-text-secondary)]">Te enviamos un enlace a <strong className="text-[var(--color-text-primary)]">{email.trim().toLowerCase()}</strong>. Vence en 24 horas y solo se puede usar una vez.</p>
          <p className="rounded-[var(--radius-md)] bg-[var(--color-ivory-100)] p-3 text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">¿No llega? Revisa el correo no deseado. Si ese correo ya tiene cuenta, te enviamos las instrucciones para entrar.</p>
          <Button variant="secondary" size="lg" fullWidth onClick={() => { setSent(false); setTurnstileToken(undefined); }}>Usar otro correo</Button>
        </div>
      ) : (
        <>
          <div>
            <h1 className="font-display text-[length:var(--text-h2)] leading-tight text-[var(--color-text-primary)]">Crea tu perfil gratis</h1>
            <p className="mt-2 text-[length:var(--text-body)] text-[var(--color-text-secondary)]">Sin invitación de una agencia. Primero confirmamos tu correo.</p>
          </div>
          {state === "closed" ? <ComingSoon /> : (
            <form className="flex flex-col gap-4" onSubmit={submit}>
              <Input label="Correo electrónico" type="email" name="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
                required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
              <div aria-hidden className="absolute left-[-10000px] h-0 w-0 overflow-hidden">
                <label>No llenar <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} name="website" /></label>
              </div>
              <TurnstileWidget onToken={onToken} />
              {!TURNSTILE_SITE_KEY && <p className="text-[length:var(--text-caption)] text-[var(--color-text-muted)]">La verificación de seguridad todavía no está configurada.</p>}
              {problem && <p role="alert" className="text-[length:var(--text-small)] text-[var(--color-danger-700)]">{problem}</p>}
              <Button type="submit" size="lg" fullWidth loading={submitting} disabled={!email.trim() || !turnstileToken || state !== "open"}>Enviar enlace</Button>
              <p className="flex items-start gap-2 text-[length:var(--text-caption)] text-[var(--color-text-secondary)]"><ShieldCheck size={14} aria-hidden className="mt-0.5 shrink-0" /> Solo usamos tu correo para tu cuenta. Nunca lo publicamos.</p>
            </form>
          )}
        </>
      )}
    </PublicShell>
  );
}

/** /cuidadores/registro/verificar?token=… — datos de la cuenta y consentimientos. */
export function CaregiverSignupVerifyPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const tokenOk = /^[0-9a-f]{64}$/.test(token);
  const { state, versions } = useSignupAvailability();
  const navigate = useNavigate();
  const [form, setForm] = useState({ displayName: "", password: "", confirm: "", municipality: "", accept: false });
  const [submitting, setSubmitting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const nameOk = /^[\p{L}][\p{L} .'-]{1,79}$/u.test(form.displayName.trim());
  const passwordOk = form.password.length >= 12 && form.password.length <= 128;
  const matches = form.password === form.confirm;
  const canSubmit = tokenOk && state === "open" && nameOk && passwordOk && matches && form.municipality !== "" && form.accept;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit || !legalReady(versions) || !versions?.terms || !versions.privacy) return;
    setSubmitting(true);
    setProblem(null);
    try {
      await completeSignup({ token, password: form.password, displayName: form.displayName.trim(), residenceMunicipality: form.municipality, termsVersion: versions.terms, privacyVersion: versions.privacy });
      setDone(true);
    } catch (caught) { setProblem(professionalErrorMessage(caught)); }
    finally { setSubmitting(false); }
  }

  if (done) {
    return (
      <PublicShell>
        <div className="flex flex-col gap-4 text-center" data-testid="signup-done">
          <BadgeCheck size={44} aria-hidden className="mx-auto text-[var(--color-success-700)]" />
          <h1 className="font-display text-[length:var(--text-h2)] text-[var(--color-text-primary)]">¡Tu cuenta está lista!</h1>
          <p className="text-[var(--color-text-secondary)]">Entra con tu correo y tu contraseña para completar tu perfil profesional.</p>
          <Button size="lg" fullWidth onClick={() => navigate("/login", { replace: true })}>Entrar</Button>
        </div>
      </PublicShell>
    );
  }

  return (
    <PublicShell>
      <div>
        <p className="inline-flex items-center gap-1.5 text-[length:var(--text-small)] text-[var(--color-success-700)]"><MailCheck size={16} aria-hidden /> Correo verificado</p>
        <h1 className="mt-1 font-display text-[length:var(--text-h2)] leading-tight text-[var(--color-text-primary)]">Completa tu cuenta</h1>
      </div>
      {!tokenOk ? (
        <div role="alert" className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
          <p className="text-[var(--color-text-primary)]">Este enlace no es válido.</p>
          <Link to="/cuidadores/registro" className="mt-4 block"><Button fullWidth variant="secondary">Pedir un enlace nuevo</Button></Link>
        </div>
      ) : state === "closed" ? <ComingSoon /> : (
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <Input label="Nombre y apellidos" required autoComplete="name" maxLength={80} value={form.displayName} onChange={(e) => set("displayName", e.target.value)}
            error={form.displayName && !nameOk ? "Usa solo letras, espacios y guiones." : undefined} />
          <Input label="Contraseña" type="password" required autoComplete="new-password" minLength={12} maxLength={128} value={form.password} onChange={(e) => set("password", e.target.value)}
            hint="Al menos 12 caracteres." error={form.password && !passwordOk ? "Al menos 12 caracteres." : undefined} />
          <Input label="Confirma la contraseña" type="password" required autoComplete="new-password" maxLength={128} value={form.confirm} onChange={(e) => set("confirm", e.target.value)}
            error={form.confirm && !matches ? "Las contraseñas no coinciden." : undefined} />
          <Select label="Municipio de residencia" required value={form.municipality} onChange={(e) => set("municipality", e.target.value)} hint="Solo el municipio, nunca tu dirección.">
            <option value="">Elige tu municipio</option>
            {PUERTO_RICO_MUNICIPALITIES.map((m) => <option key={m} value={m}>{m}</option>)}
          </Select>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 text-[length:var(--text-small)] text-[var(--color-text-primary)]">
            <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-navy-800)]" checked={form.accept} disabled={!legalReady(versions)} onChange={(e) => set("accept", e.target.checked)} required />
            <LegalAcceptText versions={versions} suffix=" de ETNARA Care" />
          </label>
          <p className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">Las novedades por correo son opcionales: puedes activarlas luego en Privacidad. Empiezan desactivadas.</p>
          {problem && <p role="alert" className="text-[length:var(--text-small)] text-[var(--color-danger-700)]">{problem}</p>}
          <Button type="submit" size="lg" fullWidth loading={submitting} disabled={!canSubmit}>Crear mi cuenta</Button>
          <PrivacyNote />
        </form>
      )}
    </PublicShell>
  );
}
