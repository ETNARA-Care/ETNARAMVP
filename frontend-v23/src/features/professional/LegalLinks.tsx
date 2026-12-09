import { useState } from "react";
import { ExternalLink, FileText } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import type { LegalVersions } from "@/api/professionalProfile";

/**
 * PR 4 · enlaces para consultar los Términos y condiciones y la Política de privacidad ANTES de aceptarlos.
 * La dirección viene del servidor (backend 196: una versión solo puede estar aprobada si su documento está publicado
 * en https). Nunca se publica un texto desde la app. Sin dirección, el diálogo dice que el documento aún no está
 * publicado y la aceptación queda bloqueada (legalReady).
 */
type DocKind = "terms" | "privacy";
const TITLES: Record<DocKind, string> = { terms: "Términos y condiciones", privacy: "Política de privacidad" };

export function safeHttpsUrl(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  try { const u = new URL(raw); return u.protocol === "https:" ? u.toString() : undefined; } catch { return undefined; }
}

export function LegalAcceptText({ versions, suffix = "" }: { versions: LegalVersions | null | undefined; suffix?: string }) {
  const [open, setOpen] = useState<DocKind | null>(null);
  const link = (kind: DocKind) => (
    <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(kind); }}
      className="font-medium text-[var(--color-navy-800)] underline underline-offset-2">{TITLES[kind]}</button>
  );
  const version = open === "terms" ? versions?.terms : versions?.privacy;
  const url = safeHttpsUrl(open === "terms" ? versions?.termsUrl : open === "privacy" ? versions?.privacyUrl : undefined);
  return (
    <>
      <span>Acepto los {link("terms")} (versión {versions?.terms ?? "—"}) y la {link("privacy")} (versión {versions?.privacy ?? "—"}){suffix}.</span>
      <Modal open={open !== null} onClose={() => setOpen(null)} title={open ? TITLES[open] : ""} sheetOnMobile
        footer={<Button fullWidth variant="secondary" onClick={() => setOpen(null)}>Cerrar</Button>}>
        <div className="flex flex-col gap-3 text-[var(--color-text-primary)]" data-testid="legal-dialog">
          <p className="flex items-center gap-2 text-[length:var(--text-small)] text-[var(--color-text-secondary)]"><FileText size={16} aria-hidden /> Versión {version ?? "—"}</p>
          {url ? (
            <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-pill)] bg-[var(--color-navy-900)] px-5 font-medium text-white">
              Leer el documento completo <ExternalLink size={16} aria-hidden />
            </a>
          ) : (
            <p>Este documento todavía no está publicado. No podrás aceptarlo hasta que lo esté.</p>
          )}
        </div>
      </Modal>
    </>
  );
}
