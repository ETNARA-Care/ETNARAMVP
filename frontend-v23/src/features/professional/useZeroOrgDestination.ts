import { useEffect, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { getToken } from "@/auth/token";
import { getProfileStatus } from "@/api/professionalProfile";

/**
 * PR 4 · destino de una cuenta autenticada SIN organizaciones activas (y que no es administradora de plataforma).
 * Solo va al Perfil Profesional si ya tiene perfil o si el alta desde su cuenta está abierta. En cualquier otro caso
 * (interruptores apagados, familiar o ex-cuidadora sin perfil, error o backend sin la 194) devuelve null y el flujo
 * queda EXACTAMENTE como antes. Para cuentas con organizaciones o administradoras no hace ninguna llamada.
 */
export type ZeroOrgDestination = "/profesional" | null | "pending";

export function useZeroOrgDestination(): ZeroOrgDestination {
  const { status, organizations, isPlatformAdmin } = useAuth();
  const applies = status === "authenticated" && !isPlatformAdmin && organizations.length === 0;
  const [result, setResult] = useState<{ key: string; dest: "/profesional" | null } | null>(null);
  const key = applies ? "zero-org" : "";
  useEffect(() => {
    if (!applies) return;
    const token = getToken();
    let cancelled = false;
    const done = (dest: "/profesional" | null) => { if (!cancelled) setResult({ key, dest }); };
    if (!token) { done(null); return; }
    getProfileStatus(token)
      .then((s) => done(s.hasProfile || s.canCreateFromAccount ? "/profesional" : null))
      .catch(() => done(null));
    return () => { cancelled = true; };
  }, [applies, key]);
  if (!applies) return null;
  return result?.key === key ? result.dest : "pending";
}
