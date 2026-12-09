import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ArrowLeft, BadgeCheck, CheckCircle2, Clock, FileText, HeartPulse, IdCard, GraduationCap, Stethoscope, WifiOff, XCircle } from "lucide-react";
import { Button } from "@/components/ui";
import { validityLabel, validityOf, type CredentialStatus, type Validity } from "@/api/wallet";

/**
 * ETNARA Wallet · piezas de interfaz compartidas por la cuidadora y la organización (mobile-first, objetivos táctiles
 * de 44 px o más, identidad ETNARA). La vigencia (fechas) y la verificación (revisión de una organización) usan
 * componentes distintos a propósito: nunca se confunden en pantalla.
 */

const VALIDITY_TONE: Record<Validity, string> = {
  valid: "bg-[var(--color-success-100)] text-[var(--color-success-700)]",
  "no-expiry": "bg-[var(--color-success-100)] text-[var(--color-success-700)]",
  expiring: "bg-[var(--color-warning-100)] text-[var(--color-warning-700)]",
  expired: "bg-[var(--color-danger-100)] text-[var(--color-danger-700)]",
};

/** Vigencia por fechas del documento («Vigente», «Vence en 18 días», «Vencida»). */
export function ValidityBadge({ credential }: { credential: { status: CredentialStatus; expiresAt: string | null } }) {
  const v = validityOf(credential);
  return (
    <span data-testid="validity-badge" data-validity={v}
      className={`inline-flex shrink-0 items-center rounded-[var(--radius-pill)] px-2.5 py-1 text-[length:var(--text-caption)] font-semibold ${VALIDITY_TONE[v]}`}>
      {validityLabel(v, credential.expiresAt)}
    </span>
  );
}

/** Revisión documental de UNA organización («Verificada por Hogar Santa Ana»). Distinta de la vigencia. */
export function VerifiedChip({ organizationName, rejected = false }: { organizationName?: string; rejected?: boolean }) {
  return (
    <span data-testid={rejected ? "not-approved-chip" : "verified-chip"}
      className={`inline-flex max-w-full items-start gap-1 rounded-[var(--radius-lg)] border px-2 py-0.5 text-[length:var(--text-caption)] font-medium ${rejected ? "border-[var(--color-danger-100)] bg-white text-[var(--color-danger-700)]" : "border-[#C9D6EA] bg-[#EEF3FA] text-[var(--color-navy-800)]"}`}>
      {rejected ? <XCircle size={13} aria-hidden /> : <BadgeCheck size={13} aria-hidden />}
      <span className="whitespace-normal text-left">{rejected ? (organizationName ? `No aprobada por ${organizationName}` : "No aprobada") : (organizationName ? `Verificada por ${organizationName}` : "Verificada")}</span>
    </span>
  );
}

/** Aviso fijo del servidor: una verificación no es una acreditación oficial. */
export function VerificationNotice({ text }: { text?: string | null }) {
  if (!text) return null;
  return <p className="text-[length:var(--text-caption)] text-[var(--color-text-muted)]" data-testid="verification-notice">{text}</p>;
}

export function CredentialIcon({ code, className = "" }: { code: string; className?: string }) {
  const c = code.toUpperCase();
  const Icon = /CPR|RCP|PRIMEROS/.test(c) ? HeartPulse : /BLS|ACLS|SALUD|HEALTH/.test(c) ? Stethoscope : /ID|IDENT|LICENCIA_CONDUCIR/.test(c) ? IdCard : /LICEN|DIPLOMA|CERT|TITULO|EDUC/.test(c) ? GraduationCap : FileText;
  return (
    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-ivory-100)] text-[var(--color-navy-800)] ${className}`}>
      <Icon size={20} aria-hidden />
    </span>
  );
}

export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="inline-flex min-h-11 items-center gap-1.5 self-start text-[length:var(--text-small)] text-[var(--color-text-secondary)]">
      <ArrowLeft size={16} aria-hidden /> {label}
    </Link>
  );
}

export function PageTitle({ title, description, aside }: { title: string; description?: ReactNode; aside?: ReactNode }) {
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <h1 className="font-display text-[length:var(--text-h1)] leading-tight text-[var(--color-text-primary)]">{title}</h1>
        {aside && <div className="pt-1.5">{aside}</div>}
      </div>
      {description && <div className="mt-1 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{description}</div>}
    </div>
  );
}

/** Contador de la cabecera de Mi cartera (Vigentes / Por vencer / Vencidas). */
export function CounterTile({ value, label, tone }: { value: number; label: string; tone: "success" | "warning" | "danger" }) {
  const cls = tone === "success" ? "bg-[var(--color-success-100)] text-[var(--color-success-700)]" : tone === "warning" ? "bg-[var(--color-warning-100)] text-[var(--color-warning-700)]" : "bg-[var(--color-danger-100)] text-[var(--color-danger-700)]";
  return (
    <div className={`flex flex-col items-center rounded-[var(--radius-lg)] px-2 py-3 ${cls}`}>
      <span className="font-display text-[1.75rem] leading-none">{value}</span>
      <span className="mt-1 text-[length:var(--text-small)] font-medium">{label}</span>
    </div>
  );
}

export function ListCard({ children }: { children: ReactNode }) {
  return <ul className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)]">{children}</ul>;
}

/** Estados completos (confirmación, error de conexión, «Muy pronto»). */
export function StateCard({ kind, title, text, action }: { kind: "success" | "error" | "soon" | "empty"; title: string; text?: ReactNode; action?: ReactNode }) {
  const Icon = kind === "success" ? CheckCircle2 : kind === "error" ? WifiOff : kind === "soon" ? Clock : AlertCircle;
  const tone = kind === "success" ? "bg-[var(--color-success-100)] text-[var(--color-success-700)]" : kind === "error" ? "bg-[var(--color-danger-100)] text-[var(--color-danger-700)]" : "bg-[var(--color-ivory-100)] text-[var(--color-navy-800)]";
  return (
    <section data-testid={`state-${kind}`} className="flex flex-col items-center rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-7 text-center">
      <span className={`flex h-14 w-14 items-center justify-center rounded-[var(--radius-lg)] ${tone}`}><Icon size={26} aria-hidden /></span>
      <h2 className="mt-3 font-medium text-[length:var(--text-body)] text-[var(--color-text-primary)]">{title}</h2>
      {text && <div className="mt-1 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{text}</div>}
      {action && <div className="mt-4 w-full max-w-[280px]">{action}</div>}
    </section>
  );
}

export function RetryState({ message, onRetry }: { message?: string; onRetry: () => void }) {
  return <StateCard kind="error" title="No pudimos cargar la información" text={message ?? "Revisa tu conexión e inténtalo de nuevo. Tus documentos están a salvo."}
    action={<Button variant="secondary" fullWidth onClick={onRetry}>Intentar de nuevo</Button>} />;
}

export function InlineError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <p role="alert" className="rounded-[var(--radius-md)] bg-[var(--color-danger-100)] px-3 py-2.5 text-[length:var(--text-small)] text-[var(--color-danger-700)]">{children}</p>;
}

export function initials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "·";
}
