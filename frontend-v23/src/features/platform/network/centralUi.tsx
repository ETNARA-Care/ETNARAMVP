/** N4 · piezas compartidas de las pantallas de ETNARA Network en Central (identidad visual del portal de Central). */
import { useState, type ReactNode } from "react";
import { AlertTriangle, Info, Lock, ServerOff, WifiOff } from "lucide-react";
import { Button, Card, Modal, Select, Skeleton, Textarea } from "@/components/ui";
import { centralErrorMessage, loadProblemOf, LIST_CAP, REASON_CODE_LABELS, REASON_CODES_FOR, REASON_MAX, REASON_NOTE_MAX, reasonChoiceProblem, reasonChoiceText, reasonProblem, STALE_CODES,
  type LoadProblem, type ReasonChoice, type ReasonDecision } from "@/api/networkCentralRules";

import type { Tone } from "@/api/networkCentralRules";
export function Chip({ tone, children, testId }: { tone: Tone; children: ReactNode; testId?: string }) {
  // Texto oscuro sobre fondo claro en todos los tonos (contraste 4.5:1, como en N3).
  const cls = tone === "success" ? "bg-[var(--color-success-100)] text-[var(--color-navy-900)]"
    : tone === "action" ? "bg-[var(--color-warning-100)] text-[var(--color-navy-900)]"
    : tone === "danger" ? "bg-[var(--color-danger-100)] text-[var(--color-danger-700)]"
    : tone === "info" ? "bg-[#EEF3FA] text-[var(--color-navy-800)]" : "bg-[var(--color-ivory-100)] text-[var(--color-text-secondary)]";
  return <span data-testid={testId} className={`inline-flex shrink-0 items-center rounded-[var(--radius-pill)] px-2.5 py-1 text-[length:var(--text-caption)] font-semibold ${cls}`}>{children}</span>;
}

export function InlineError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <p role="alert" className="rounded-[var(--radius-md)] bg-[var(--color-danger-100)] px-3 py-2.5 text-[length:var(--text-small)] text-[var(--color-danger-700)]">{children}</p>;
}
export function Notice({ tone = "info", children, testId }: { tone?: "info" | "warning"; children: ReactNode; testId?: string }) {
  const cls = tone === "warning" ? "border-[var(--color-warning-700)]/40 bg-[var(--color-warning-100)] text-[var(--color-navy-900)]" : "border-[var(--color-border)] bg-[var(--color-ivory-50)] text-[var(--color-text-secondary)]";
  return (
    <div data-testid={testId} className={`flex items-start gap-2 rounded-[var(--radius-md)] border px-3 py-2.5 text-[length:var(--text-small)] leading-5 ${cls}`}>
      {tone === "warning" ? <AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" /> : <Info size={16} aria-hidden className="mt-0.5 shrink-0" />}
      <div className="min-w-0">{children}</div>
    </div>
  );
}
/** Aviso de lista truncada (198: LIMIT 200). Nunca se extrapola. */
export function TruncatedNotice({ what }: { what: string }) {
  return <Notice tone="warning" testId="truncated">La lista de {what} llegó al máximo de {LIST_CAP} filas que devuelve el servidor (las más recientes). Puede haber más que no se ven aquí y los números de esta pantalla son parciales (ampliación A6, paginación).</Notice>;
}

const PROBLEM_TEXT: Record<LoadProblem, { icon: ReactNode; title: string; text: string }> = {
  forbidden: { icon: <Lock size={22} />, title: "Sin permiso", text: "Esta sección es solo para ETNARA Central." },
  notfound: { icon: <AlertTriangle size={22} />, title: "No encontrado", text: "El servidor no encontró este elemento. Puede que ya no exista." },
  unavailable: { icon: <ServerOff size={22} />, title: "ETNARA Network no está disponible en este servidor", text: "Las rutas de Network (N1) no existen todavía aquí. No es lo mismo que tener Network apagado: con N1 desplegado, Central funciona aunque el interruptor esté apagado." },
  offline: { icon: <WifiOff size={22} />, title: "Sin conexión", text: "Revisa tu conexión e inténtalo de nuevo. No se cambió nada." },
  error: { icon: <AlertTriangle size={22} />, title: "No pudimos cargar la información", text: "Inténtalo de nuevo en unos minutos." },
};
export function LoadError({ error, onRetry, compact = false }: { error: unknown; onRetry: () => void; compact?: boolean }) {
  const p = PROBLEM_TEXT[loadProblemOf(error)];
  return (
    <Card data-testid={`load-${loadProblemOf(error)}`} className={`flex flex-col items-center gap-2 text-center ${compact ? "py-4" : "py-8"}`}>
      <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-lg)] bg-[var(--color-ivory-100)] text-[var(--color-navy-800)]">{p.icon}</span>
      <p className="font-medium text-[var(--color-text-primary)]">{p.title}</p>
      <p className="max-w-[52ch] text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{p.text}</p>
      {loadProblemOf(error) !== "forbidden" && <div className="mt-2 w-full max-w-[280px]"><Button variant="secondary" fullWidth onClick={onRetry}>Intentar de nuevo</Button></div>}
    </Card>
  );
}
export function Loading({ className = "h-40" }: { className?: string }) {
  return <div role="status" aria-label="Cargando"><Skeleton className={className} /></div>;
}

/**
 * Confirmación de una decisión de Central: siempre individual, con su efecto exacto y, si aplica, motivo obligatorio
 * (10–300). El error del servidor se muestra dentro del diálogo; `onError` permite recargar el estado real.
 */
export function CentralConfirm({ title, effect, conditional, confirmLabel, danger = false, reason, reasonNote, reasonCodes, onConfirm, onClose, onError, children }: {
  title: string; effect: ReactNode; conditional?: ReactNode; confirmLabel: string; danger?: boolean;
  /** `check`: comprobación adicional del motivo (p. ej. sin datos de contacto, 212). */
  reason?: { label: string; hint?: string; check?: (text: string) => string | null }; reasonNote?: ReactNode;
  /** 214 (reasonCodes): categoría obligatoria y nota limitada en lugar del texto libre. Tiene prioridad sobre `reason`. */
  reasonCodes?: { decision: ReasonDecision };
  onConfirm: (reason: string, choice?: ReasonChoice) => Promise<void>; onClose: () => void; onError?: (e: unknown) => void; children?: ReactNode;
}) {
  const [text, setText] = useState("");
  const [choice, setChoice] = useState<ReasonChoice>({ code: "", note: "" });
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // Si el servidor dice que la decisión ya no aplica, no se puede repetir con los datos viejos.
  const [stale, setStale] = useState(false);
  const choiceErrors = reasonCodes ? reasonChoiceProblem(choice, reasonCodes.decision) : {};
  const reasonError = reasonCodes ? choiceErrors.code ?? choiceErrors.note ?? null : reason ? reasonProblem(text) ?? reason.check?.(text) ?? null : null;
  async function go() {
    setTouched(true);
    if (saving || stale || reasonError) return;
    setSaving(true); setProblem(null);
    try { if (reasonCodes) await onConfirm(reasonChoiceText(choice), { code: choice.code, note: choice.note.trim() }); else await onConfirm(text.trim()); onClose(); }
    catch (e) {
      setProblem(centralErrorMessage(e));
      if (STALE_CODES.includes((e as { code?: string })?.code ?? "")) setStale(true);
      onError?.(e);
    }
    finally { setSaving(false); }
  }
  return (
    <Modal open onClose={() => !saving && onClose()} sheetOnMobile title={title}
      footer={<div className="flex w-full flex-col gap-2 sm:flex-row-reverse"><Button fullWidth variant={danger ? "danger" : "primary"} loading={saving} disabled={stale} onClick={() => void go()} data-testid="confirm-action">{confirmLabel}</Button><Button fullWidth variant="ghost" disabled={saving} onClick={onClose}>{stale ? "Cerrar" : "Cancelar"}</Button></div>}>
      <div className="flex flex-col gap-3 text-[var(--color-text-primary)]">
        <div data-testid="confirm-effect" className="whitespace-pre-line text-[length:var(--text-small)] leading-5">{effect}</div>
        {conditional && <Notice tone="warning" testId="confirm-conditional">{conditional}</Notice>}
        {children}
        {reasonCodes && (
          <>
            <Select data-testid="confirm-reason-code" label="Motivo" required value={choice.code} onChange={(e) => setChoice({ ...choice, code: e.target.value })}
              onBlur={() => setTouched(true)} error={touched && choiceErrors.code ? choiceErrors.code : undefined}>
              <option value="">Elige una categoría</option>
              {REASON_CODES_FOR[reasonCodes.decision].map((c) => <option key={c} value={c}>{REASON_CODE_LABELS[c]}</option>)}
            </Select>
            <Textarea data-testid="confirm-reason-note" label={choice.code === "OTRO" ? "Nota (obligatoria con «Otro motivo»)" : "Nota (opcional)"} rows={2}
              required={choice.code === "OTRO"} maxLength={REASON_NOTE_MAX + 50} value={choice.note}
              onChange={(e) => setChoice({ ...choice, note: e.target.value })} onBlur={() => setTouched(true)}
              error={touched && choiceErrors.note ? choiceErrors.note : undefined} hint={`${[...choice.note.trim()].length}/${REASON_NOTE_MAX} caracteres`} />
          </>
        )}
        {reason && !reasonCodes && (
          <Textarea data-testid="confirm-reason" label={reason.label} required rows={3} maxLength={REASON_MAX + 50} value={text}
            onChange={(e) => setText(e.target.value)} onBlur={() => setTouched(true)}
            error={touched && reasonError ? reasonError : undefined} hint={reason.hint ?? `${text.trim().length}/${REASON_MAX} caracteres`} />
        )}
        {reasonNote && <Notice testId="reason-note">{reasonNote}</Notice>}
        <InlineError>{problem}</InlineError>
      </div>
    </Modal>
  );
}
