import { useState } from "react";
import { ExternalLink, FileText } from "lucide-react";
import { Button, Modal } from "@/components/ui";

/**
 * PR 4 · enlaces para consultar los Términos y condiciones y la Política de privacidad ANTES de aceptarlos.
 * Nunca publica textos no aprobados: si la dirección oficial no está configurada (VITE_LEGAL_TERMS_URL /
 * VITE_LEGAL_PRIVACY_URL, variables de GitHub sin valor hasta la aprobación legal) el diálogo dice que el documento
 * se publicará cuando esté aprobado. El registro sigue cerrado mientras no haya versiones aprobadas.
 */
type DocKind = "terms" | "privacy";
const DOCS: Record<DocKind, { title: string; url: string | undefined }> = {
  terms: { title: "Términos y condiciones", url: import.meta.env.VITE_LEGAL_TERMS_URL || undefined },
  privacy: { title: "Política de privacidad", url: import.meta.env.VITE_LEGAL_PRIVACY_URL || undefined },
};
export const LEGAL_URLS_CONFIGURED = Boolean(DOCS.terms.url && DOCS.privacy.url);

function safeHttpsUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try { const u = new URL(raw); return u.protocol === "https:" ? u.toString() : undefined; } catch { return undefined; }
}

export function LegalAcceptText({ terms, privacy, suffix = "" }: { terms: string | null | undefined; privacy: string | null | undefined; suffix?: string }) {
  const [open, setOpen] = useState<DocKind | null>(null);
  const link = (kind: DocKind) => (
    <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(kind); }}
      className="font-medium text-[var(--color-navy-800)] underline underline-offset-2">{DOCS[kind].title}</button>
  );
  const doc = open ? DOCS[open] : null;
  const url = doc ? safeHttpsUrl(doc.url) : undefined;
  const version = open === "terms" ? terms : privacy;
  return (
    <>
      <span>Acepto los {link("terms")} (versión {terms ?? "—"}) y la {link("privacy")} (versión {privacy ?? "—"}){suffix}.</span>
      <Modal open={open !== null} onClose={() => setOpen(null)} title={doc?.title ?? ""} sheetOnMobile
        footer={<Button fullWidth variant="secondary" onClick={() => setOpen(null)}>Cerrar</Button>}>
        <div className="flex flex-col gap-3 text-[var(--color-text-primary)]" data-testid="legal-dialog">
          <p className="flex items-center gap-2 text-[length:var(--text-small)] text-[var(--color-text-secondary)]"><FileText size={16} aria-hidden /> Versión {version ?? "—"}</p>
          {url ? (
            <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-pill)] bg-[var(--color-navy-900)] px-5 font-medium text-white">
              Leer el documento completo <ExternalLink size={16} aria-hidden />
            </a>
          ) : (
            <p>Este documento se publicará aquí cuando esté aprobado. El registro no se abrirá antes de que puedas leerlo.</p>
          )}
        </div>
      </Modal>
    </>
  );
}
