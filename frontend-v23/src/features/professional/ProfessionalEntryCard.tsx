import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Sparkles } from "lucide-react";
import { getToken } from "@/auth/token";
import { getProfileStatus, type ProfileStatus } from "@/api/professionalProfile";

/**
 * Acceso al Perfil Profesional desde «Mi perfil» del cuidador (PR 4, P1). No se muestra nada mientras el
 * interruptor CAREGIVER_PROFILE_EXISTING esté apagado y la persona no tenga perfil; cualquier error también
 * lo oculta, para no tocar la pantalla actual.
 */
export function ProfessionalEntryCard() {
  const [status, setStatus] = useState<ProfileStatus | null>(null);
  useEffect(() => {
    const token = getToken();
    if (!token) return;
    let cancelled = false;
    getProfileStatus(token).then((s) => { if (!cancelled) setStatus(s); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);
  if (!status || (!status.hasProfile && !status.canCreateFromAccount)) return null;
  const to = status.hasProfile ? "/profesional" : "/profesional/crear";
  return (
    <Link to={to} data-testid="professional-entry" className="flex min-h-[64px] items-center gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-sm)]">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-ivory-100)] text-[var(--color-navy-800)]"><Sparkles size={20} aria-hidden /></span>
      <span className="flex-1">
        <span className="block font-medium text-[var(--color-text-primary)]">{status.hasProfile ? "Mi perfil profesional" : "Crea tu perfil profesional"}</span>
        <span className="block text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{status.hasProfile ? "Tuyo y privado, aparte de tu organización." : "Gratis. Tuyo y privado, con la misma cuenta."}</span>
      </span>
      <ChevronRight size={18} aria-hidden className="text-[var(--color-text-muted)]" />
    </Link>
  );
}
