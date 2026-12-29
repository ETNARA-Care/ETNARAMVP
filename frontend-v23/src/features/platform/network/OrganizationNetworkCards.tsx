/**
 * N4 · tarjetas de la ficha de organización en Central (C4 Identidad Network y C5 Productos).
 * - Productos: SOLO LECTURA (condición 2 del 14-dic). La ruta para cambiarlos (197) ya está en producción; esta
 *   pantalla no la llama ni tiene un interruptor de compilación para habilitarla.
 * - Identidad: solo metadatos (tipo, emisor, últimos 4 caracteres, vencimiento). No se suben copias.
 */
import { useState } from "react";
import { BadgeCheck, Plus, ShieldOff, Trash2 } from "lucide-react";
import { Button, Input, Select, useToast } from "@/components/ui";
import { getToken } from "@/auth/token";
import type { PlatformOrganizationType } from "@/api/platformOrganizations";
import {
  EVIDENCE_TYPES, NO_SESSION, SWITCH_NOTICE, currentIdentity, evidenceLabel, formatDay, formatInstant, getNetworkIdentity, getOrganizationProducts,
  identityPayload, identityProblems, initialEvidence, revokeNetworkIdentity, verifyNetworkIdentity, EMPTY_EVIDENCE,
  type EvidenceDraft, type EvidenceType, type IdentityRecord,
} from "@/api/networkCentral";
import { CentralConfirm, Chip, InlineError, LoadError, Loading, Notice } from "./centralUi";
import { useCentralLoad } from "./useCentralLoad";

/** Solo letras y números, y solo los ÚLTIMOS 4 (si se pega el número completo, el resto nunca se guarda ni se envía). */
const lastFour = (v: string) => v.replace(/[^A-Za-z0-9]/g, "").slice(-4);
const card = "space-y-3 rounded-[1.25rem] border border-[var(--color-border)] bg-white p-4";

// ------------------------------------------------------------------------------------------------ C5 · Productos (lectura)
export function OrganizationProductsCard({ organizationId }: { organizationId: string }) {
  const { data, error, reload } = useCentralLoad((t) => getOrganizationProducts(organizationId, t), [organizationId]);
  return (
    <section className={card} data-testid="products-card" aria-labelledby={`products-${organizationId}`}>
      <h3 id={`products-${organizationId}`} className="font-sans text-[length:0.9375rem] font-semibold">Productos</h3>
      {error ? <LoadError compact error={error} onRetry={() => void reload()} /> : !data ? <Loading className="h-16" /> : (
        <>
          <ul className="grid gap-2 sm:grid-cols-2">
            <li className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--color-border)] px-3 py-2.5"><span className="font-medium">ETNARA Care</span><Chip tone={data.care ? "success" : "muted"} testId="product-care">{data.care ? "Activo" : "No activo"}</Chip></li>
            <li className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--color-border)] px-3 py-2.5"><span className="font-medium">ETNARA Network</span><Chip tone={!data.networkAvailable ? "muted" : data.network ? "success" : "muted"} testId="product-network">{!data.networkAvailable ? "No disponible para esta modalidad" : data.network ? "Activo" : "No activo"}</Chip></li>
          </ul>
          <Notice testId="products-readonly">Solo lectura. Cambiar productos afecta datos reales y requiere autorización expresa: no se puede hacer desde esta versión de Central.</Notice>
          {data.history.length > 0 && (
            <details className="text-[length:var(--text-small)]" data-testid="products-history">
              <summary className="min-h-11 cursor-pointer py-2 font-medium">Historial de cambios ({data.history.length >= 50 ? "últimos 50; puede haber más" : data.history.length})</summary>
              <ul className="divide-y divide-[var(--color-border)]">
                {data.history.map((h, i) => (
                  <li key={i} className="py-2">
                    <span className="font-medium">{h.product === "NETWORK" ? "Network" : h.product === "CARE" ? "Care" : h.product} {h.enabled ? "activado" : "desactivado"}</span>
                    <span className="block text-[var(--color-text-secondary)]">{formatInstant(h.occurredAt)} · {h.actorEmail ?? "sistema"}</span>
                    <span className="block break-words">Motivo: {h.reason}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}

// ------------------------------------------------------------------------------------------------ C4 · Identidad Network
function EvidenceList({ items }: { items: IdentityRecord["evidence"] }) {
  return (
    <ul className="space-y-1 text-[length:var(--text-small)]">
      {items.map((e, i) => <li key={i}>{evidenceLabel(e.type)} · {e.issuer}{e.refLast4 ? ` · termina en ${e.refLast4}` : ""}{e.expiresOn ? ` · vence ${formatDay(e.expiresOn)}` : ""}</li>)}
    </ul>
  );
}
function recordState(r: IdentityRecord): { label: string; tone: "success" | "muted" | "danger" } {
  if (r.current) return { label: "Vigente", tone: "success" };
  if (r.revokedAt) return { label: "Revocada", tone: "danger" };
  return { label: "Vencida", tone: "muted" };
}

export function OrganizationNetworkIdentityCard({ organizationId, organizationName, organizationType }: { organizationId: string; organizationName: string; organizationType?: PlatformOrganizationType | null }) {
  const toast = useToast();
  const independent = organizationType === "independent_provider";
  const { data, error, reload } = useCentralLoad((t) => (independent ? Promise.resolve([] as IdentityRecord[]) : getNetworkIdentity(organizationId, t)), [organizationId, independent]);
  const [form, setForm] = useState<EvidenceDraft[] | null>(null);
  const [expiresOn, setExpiresOn] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [confirmVerify, setConfirmVerify] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const current = currentIdentity(data);
  const latest = data?.[0] ?? null;

  const update = (i: number, patch: Partial<EvidenceDraft>) => setForm((f) => (f ?? []).map((r, n) => (n === i ? { ...r, ...patch } : r)));
  function review() {
    if (!form) return;
    const p = identityProblems(form, expiresOn);
    setProblems(p);
    if (p.length === 0) setConfirmVerify(true);
  }
  async function verify() {
    const token = getToken();
    if (!token) throw NO_SESSION;
    if (!form) return;
    await verifyNetworkIdentity(organizationId, identityPayload(form, expiresOn), token);
    setForm(null); setExpiresOn(""); setProblems([]);
    await reload();
    toast.show("Identidad verificada.", "success");
  }
  async function revoke(reason: string) {
    const token = getToken();
    if (!token) throw NO_SESSION;
    const r = await revokeNetworkIdentity(organizationId, reason, token);
    await reload();
    toast.show(`Identidad revocada. ${r.offersPaused === 1 ? "Se pausó 1 oferta publicada" : `Se pausaron ${r.offersPaused} ofertas publicadas`} por identidad.`, "success");
  }

  return (
    <section className={card} data-testid="identity-card" aria-labelledby={`identity-${organizationId}`}>
      <h3 id={`identity-${organizationId}`} className="font-sans text-[length:0.9375rem] font-semibold">Identidad en ETNARA Network</h3>
      {independent ? <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="identity-not-available">ETNARA Network no está disponible para cuidadores independientes.</p>
        : error ? <LoadError compact error={error} onRetry={() => void reload()} /> : !data ? <Loading className="h-16" /> : (
        <>
          {current ? (
            <div className="space-y-1.5" data-testid="identity-current">
              <p className="flex flex-wrap items-center gap-2"><BadgeCheck size={18} aria-hidden className="text-[var(--color-sage-700)]" /><Chip tone="success" testId="identity-state">Vigente</Chip><span className="text-[length:var(--text-small)]">hasta el {formatDay(current.expiresOn)}</span></p>
              <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Verificada el {formatInstant(current.verifiedAt)} por {current.verifiedByEmail ?? "—"}</p>
              <EvidenceList items={current.evidence} />
            </div>
          ) : (
            <div className="space-y-1" data-testid="identity-none">
              <p className="flex flex-wrap items-center gap-2"><ShieldOff size={18} aria-hidden /><Chip tone="muted" testId="identity-state">Sin verificación vigente</Chip></p>
              <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{!latest ? "Nunca se ha verificado." : latest.revokedAt ? `La última se revocó el ${formatInstant(latest.revokedAt)}.` : `La última venció el ${formatDay(latest.expiresOn)}.`} Sin identidad vigente, la organización no puede publicar ofertas.</p>
            </div>
          )}
          <p className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">Identidad verificada no es una garantía sobre el empleo, la paga ni el trato. ETNARA no guarda copias de los documentos: solo el tipo, quién lo emite, los últimos 4 caracteres y el vencimiento.</p>
          {!form && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button data-testid="identity-start" icon={<Plus size={16} />} onClick={() => { setForm(initialEvidence()); setProblems([]); }}>{current ? "Renovar verificación" : "Verificar identidad"}</Button>
              {current && <Button variant="danger" data-testid="identity-revoke" onClick={() => setConfirmRevoke(true)}>Revocar</Button>}
            </div>
          )}
          {form && (
            <div className="space-y-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-ivory-50)] p-3" data-testid="identity-form">
              <p className="text-[length:var(--text-small)]">Obligatorias: Registro de Comerciante e identificación del representante autorizado. Escribe solo los últimos 4 caracteres de cada número, nunca el número completo.</p>
              {form.map((r, i) => (
                <fieldset key={i} className="space-y-2 rounded-xl border border-[var(--color-border)] bg-white p-3">
                  <legend className="px-1 text-[length:var(--text-small)] font-semibold">Evidencia {i + 1}</legend>
                  <Select data-testid={`ev-type-${i}`} label="Tipo" value={r.type} onChange={(e) => update(i, { type: e.target.value as EvidenceType })}>
                    <option value="">Elige el tipo</option>
                    {EVIDENCE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}{t.required ? " (obligatoria)" : ""}</option>)}
                  </Select>
                  <Input data-testid={`ev-issuer-${i}`} label="Emitida por" value={r.issuer} maxLength={120} onChange={(e) => update(i, { issuer: e.target.value })} hint="Por ejemplo: Departamento de Hacienda." />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input data-testid={`ev-last4-${i}`} label="Últimos 4 caracteres (opcional)" value={r.refLast4} autoComplete="off" hint="Si pegas el número completo, solo se conservan los últimos 4." onChange={(e) => update(i, { refLast4: lastFour(e.target.value) })} />
                    <Input data-testid={`ev-expires-${i}`} type="date" label="Vence (opcional)" value={r.expiresOn} onChange={(e) => update(i, { expiresOn: e.target.value })} />
                  </div>
                  {form.length > 1 && <Button variant="ghost" icon={<Trash2 size={16} />} onClick={() => setForm(form.filter((_, n) => n !== i))}>Quitar evidencia</Button>}
                </fieldset>
              ))}
              {form.length < 6 && <Button variant="secondary" icon={<Plus size={16} />} onClick={() => setForm([...form, { ...EMPTY_EVIDENCE }])}>Añadir evidencia</Button>}
              <Input data-testid="identity-expires" type="date" label="Vencimiento de la verificación" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)}
                hint="Obligatorio si ninguna evidencia tiene vencimiento. Vale el más cercano de todos. Como máximo a 5 años; lo comprueba el servidor." />
              {problems.length > 0 && <InlineError><span data-testid="identity-problems">{problems.join(" ")}</span></InlineError>}
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button data-testid="identity-review" onClick={review}>Revisar y verificar</Button>
                <Button variant="ghost" onClick={() => { setForm(null); setProblems([]); }}>Cancelar</Button>
              </div>
            </div>
          )}
          {data.length > 0 && (
            <details className="text-[length:var(--text-small)]" data-testid="identity-history">
              <summary className="min-h-11 cursor-pointer py-2 font-medium">Historial ({data.length >= 20 ? "últimas 20 verificaciones; puede haber más" : data.length})</summary>
              <ul className="divide-y divide-[var(--color-border)]">
                {data.map((r) => { const st = recordState(r); return (
                  <li key={r.id} className="space-y-1 py-2">
                    <p className="flex flex-wrap items-center gap-2"><Chip tone={st.tone}>{st.label}</Chip><span>Vence {formatDay(r.expiresOn)}</span></p>
                    <p className="text-[var(--color-text-secondary)]">Verificada el {formatInstant(r.verifiedAt)} por {r.verifiedByEmail ?? "—"}</p>
                    {r.revokedAt && <p className="break-words text-[var(--color-text-secondary)]">Revocada el {formatInstant(r.revokedAt)} por {r.revokedByEmail ?? "—"}. Motivo: {r.revokeReason ?? "—"}</p>}
                    <EvidenceList items={r.evidence} />
                  </li>
                ); })}
              </ul>
            </details>
          )}
        </>
      )}
      {confirmVerify && form && (
        <CentralConfirm title={`Verificar la identidad de ${organizationName}`} confirmLabel="Verificar identidad" onConfirm={async () => verify()} onClose={() => setConfirmVerify(false)}
          effect={<>
            <p>Confirmas que revisaste los documentos originales de estas evidencias:</p>
            <ul className="mt-1 list-disc pl-5">{form.map((r, i) => <li key={i}>{evidenceLabel(r.type)} · {r.issuer.trim()}{r.refLast4 ? ` · termina en ${r.refLast4}` : ""}</li>)}</ul>
            <p className="mt-2">{current ? "La verificación vigente quedará revocada como «Reemplazada por una verificación nueva». " : ""}Las ofertas en pausa por identidad no se reanudan solas: las reanuda la organización.</p>
          </>}
          reasonNote={SWITCH_NOTICE} />
      )}
      {confirmRevoke && (
        <CentralConfirm title={`Revocar la identidad de ${organizationName}`} danger confirmLabel="Revocar identidad" onConfirm={revoke} onClose={() => setConfirmRevoke(false)}
          reason={{ label: "Motivo (10 a 300 caracteres; queda en el historial)" }}
          effect="La organización deja de tener identidad vigente: no podrá publicar ofertas, y todas sus ofertas publicadas pasan a pausa por identidad (el servidor dirá cuántas). La organización podrá reanudarlas cuando ETNARA verifique de nuevo su identidad. Se avisa a la organización si se pausa alguna oferta."
          reasonNote={SWITCH_NOTICE} />
      )}
    </section>
  );
}
