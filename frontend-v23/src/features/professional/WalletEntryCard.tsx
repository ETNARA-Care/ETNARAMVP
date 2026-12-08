import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, FileText } from "lucide-react";
import { getToken } from "@/auth/token";
import { getWallet } from "@/api/caregiverWallet";

/** Tarjeta del Inicio del portal: con la cartera apagada queda como «Próximamente» (sin enlace), igual que en el PR 4. */
export function WalletEntryCard() {
  const [available, setAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    const token = getToken();
    (token ? getWallet(token) : Promise.reject(new Error("sin sesión"))).then(() => alive && setAvailable(true)).catch(() => alive && setAvailable(false));
    return () => { alive = false; };
  }, []);
  const body = (
    <>
      <FileText size={22} aria-hidden className="text-[var(--color-navy-700)]" />
      <div className="flex-1"><p className="font-medium text-[var(--color-text-primary)]">Cartera de credenciales</p><p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{available ? "Tus certificados y con quién los compartes" : "Próximamente"}</p></div>
    </>
  );
  if (available) return <Link to="/profesional/cartera" data-testid="wallet-entry" className="flex min-h-[64px] items-center gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">{body}<ChevronRight size={18} aria-hidden className="text-[var(--color-text-muted)]" /></Link>;
  return <div className="flex items-center gap-3 rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-4">{body}</div>;
}
