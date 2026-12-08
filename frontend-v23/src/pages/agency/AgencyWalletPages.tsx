import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { AlarmClock, CalendarRange, ChevronRight, Eye, FileText, Info, ShieldAlert, ShieldCheck, UserCheck, UserRound } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { getToken } from "@/auth/token";
import { hasOrgFeature } from "@/auth/orgFeatures";
import { isIndependentOrganization } from "@/features/practice/modality";
import { Button, Input, Modal, Select, Textarea, useToast } from "@/components/ui";
import { listWorkers, type WorkerMembership } from "@/api/shifts";
import { listTeam, staffRoleLabel, type TeamMember } from "@/api/team";
import {
  ANNUL_REASONS, REJECTION_REASONS, annulVerification, daysUntil, formatBytes, formatDateTime, formatDay, getAffectedAssignments,
  invalidationLabel, listPendingVerifications, listSharedCredentials, listWalletViewers, listWorkerVerifications, openSharedDocument,
  rejectionLabel, scopeLabel, setWalletViewer, todayInPuertoRico, validityOf, verifySharedCredential, walletErrorMessage,
  type AffectedAssignments, type AnnulReason, type OrgVerification, type OrgVerifications, type PendingVerification, type RejectionReason,
  type SharedCredential, type VerificationDecision, type WalletViewer,
} from "@/api/wallet";
import {
  BackLink, CounterTile, CredentialIcon, InlineError, ListCard, PageTitle, RetryState, StateCard, ValidityBadge, VerificationNotice, VerifiedChip, initials,
} from "@/features/wallet/WalletUi";

/**
 * PR 5 · Wallet en el portal de agencias y hogares (pantallas 12–15 y asignaciones afectadas).
 * Rutas: /agency/credenciales (cola), /cuidadora/:workerId, /cuidadora/:workerId/:grantId (verificar),
 * /acceso (quién puede ver documentos, solo administración) y /anulaciones/:verificationId.
 *
 * Solo con CARTERA_VERIFICACION encendida por ETNARA central, solo administración o supervisión y NUNCA en la
 * modalidad independiente (acuerdo previo: los independientes quedan fuera de la verificación organizacional).
 * Ocultar aquí es comodidad: la base repite todas las comprobaciones (persona autorizada, concesión vigente, versión
 * abierta, interruptores) y la cuidadora ve cada consulta en su historial.
 */

const tokenOrThrow = () => { const t = getToken(); if (!t) throw { status: 401 }; return t; };

export function useWalletOrgAccess() {
  const { activeOrganization, roles } = useAuth();
  const isAdmin = roles.includes("ORGANIZATION_ADMIN");
  const isManager = isAdmin || roles.includes("SUPERVISOR");
  const enabled = Boolean(activeOrganization) && hasOrgFeature(activeOrganization?.features, "CARTERA_VERIFICACION")
    && !isIndependentOrganization(activeOrganization) && isManager;
  return { enabled, isAdmin, organizationId: activeOrganization?.id ?? null, organizationName: activeOrganization?.name ?? "" };
}

/** Puerta de ruta: sin la función, en un independiente o sin rol de gestión, vuelve al inicio del portal. */
export function WalletOrgRoute({ adminOnly = false, children }: { adminOnly?: boolean; children: ReactNode }) {
  const { enabled, isAdmin } = useWalletOrgAccess();
  if (!enabled || (adminOnly && !isAdmin)) return <Navigate to="/agency" replace />;
  return <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">{children}</div>;
}

function Spinner() {
  return <div className="flex min-h-[30vh] items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--color-navy-800)] border-t-transparent" aria-label="Cargando" /></div>;
}
function useWorkers(organizationId: string | null) {
  const [workers, setWorkers] = useState<WorkerMembership[]>([]);
  useEffect(() => {
    if (!organizationId) return;
    listWorkers(organizationId, tokenOrThrow()).then((w) => setWorkers(Array.isArray(w) ? w : [])).catch(() => setWorkers([]));
  }, [organizationId]);
  return workers;
}
const workerName = (workers: WorkerMembership[], workerId: string) => workers.find((w) => w.worker_id === workerId)?.display_name ?? "Cuidadora";
function Avatar({ name }: { name: string }) {
  return <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--color-ivory-100)] font-semibold text-[var(--color-navy-800)]">{initials(name)}</span>;
}
function Pill({ tone, children }: { tone: "warning" | "success" | "neutral" | "danger"; children: ReactNode }) {
  const cls = tone === "warning" ? "bg-[var(--color-warning-100)] text-[var(--color-warning-700)]" : tone === "success" ? "bg-[var(--color-success-100)] text-[var(--color-success-700)]" : tone === "danger" ? "bg-[var(--color-danger-100)] text-[var(--color-danger-700)]" : "bg-[var(--color-ivory-200)] text-[var(--color-text-secondary)]";
  return <span className={`inline-flex shrink-0 items-center rounded-[var(--radius-pill)] px-2.5 py-1 text-[length:var(--text-caption)] font-semibold ${cls}`}>{children}</span>;
}

// ------------------------------------------------------------------------------------------------ 12
/** /agency/credenciales — cola de credenciales compartidas por verificar. */
export function AgencyWalletQueuePage() {
  const { organizationId, isAdmin } = useWalletOrgAccess();
  const workers = useWorkers(organizationId);
  const [items, setItems] = useState<PendingVerification[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!organizationId) return;
    setProblem(null);
    try { setItems(await listPendingVerifications(tokenOrThrow(), organizationId)); } catch (e) { setProblem(walletErrorMessage(e)); }
  }, [organizationId]);
  useEffect(() => { void load(); }, [load]);
  const people = useMemo(() => new Set((items ?? []).map((i) => i.workerId)).size, [items]);

  return (
    <WalletOrgRoute>
      <PageTitle title="Verificar credenciales" description="Documentos que tu equipo compartió contigo." />
      {problem ? <RetryState message={problem} onRetry={() => void load()} /> : !items ? <Spinner /> : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <CounterTile value={items.length} label="Por verificar" tone="warning" />
            <CounterTile value={people} label={people === 1 ? "Cuidadora" : "Cuidadoras"} tone="success" />
          </div>
          {items.length === 0 ? (
            <StateCard kind="empty" title="Nada por verificar" text="Cuando una cuidadora comparta un documento contigo, aparecerá aquí." />
          ) : (
            <ListCard>
              {items.map((p) => {
                const name = workerName(workers, p.workerId);
                return (
                  <li key={p.grantId} className="border-t border-[var(--color-border)] first:border-t-0">
                    <Link to={`/agency/credenciales/cuidadora/${p.workerId}/${p.grantId}`} className="flex min-h-[68px] items-center gap-3 px-4 py-3" data-testid="pending-row">
                      <Avatar name={name} />
                      <span className="min-w-0 flex-1"><span className="block font-medium text-[var(--color-text-primary)]">{name}</span><span className="block text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{p.type.name} · compartida {formatDay(p.grantedAt)}</span></span>
                      <Pill tone="warning">Por verificar</Pill>
                    </Link>
                  </li>
                );
              })}
            </ListCard>
          )}
        </>
      )}
      <p className="flex items-start gap-2 rounded-[var(--radius-md)] bg-[var(--color-ivory-100)] px-3 py-3 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">
        <UserCheck size={17} aria-hidden className="mt-0.5 shrink-0" />
        <span>Solo las personas autorizadas por la administración pueden abrir documentos. Cada acceso queda registrado y la cuidadora lo ve.</span>
      </p>
      {isAdmin && <Link to="/agency/credenciales/acceso" className="flex min-h-12 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 font-medium text-[var(--color-text-primary)]"><ShieldCheck size={18} aria-hidden /> <span className="flex-1">Quién puede ver documentos</span><ChevronRight size={18} aria-hidden className="text-[var(--color-text-muted)]" /></Link>}
    </WalletOrgRoute>
  );
}

// ------------------------------------------------------------------------------------------------ 13
function credentialState(c: SharedCredential, vs: OrgVerification[]) {
  const current = vs.find((v) => v.grantId === c.grantId && v.state === "CURRENT");
  if (current?.decision === "approved") return { label: "Verificada", tone: "success" as const, current };
  if (current?.decision === "rejected") return { label: "No aprobada", tone: "danger" as const, current };
  if (c.scope === "DOCUMENT" && c.document) return { label: "Por verificar", tone: "warning" as const, current: null };
  return { label: "Sin documento", tone: "neutral" as const, current: null };
}

/** /agency/credenciales/cuidadora/:workerId — lo que esta cuidadora compartió y su estado de verificación. */
export function AgencyWalletWorkerPage() {
  const { workerId = "" } = useParams();
  const { organizationId, isAdmin } = useWalletOrgAccess();
  const workers = useWorkers(organizationId);
  const navigate = useNavigate();
  const { show } = useToast();
  const [shared, setShared] = useState<SharedCredential[] | null>(null);
  const [ver, setVer] = useState<OrgVerifications | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [annulling, setAnnulling] = useState<OrgVerification | null>(null);
  const [reason, setReason] = useState<AnnulReason | "">("");
  const [annulProblem, setAnnulProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const load = useCallback(async () => {
    if (!organizationId) return;
    setProblem(null);
    try {
      const token = tokenOrThrow();
      const [s, v] = await Promise.all([listSharedCredentials(token, organizationId, workerId), listWorkerVerifications(token, organizationId, workerId)]);
      setShared(s); setVer(v);
    } catch (e) { setProblem(walletErrorMessage(e)); }
  }, [organizationId, workerId]);
  useEffect(() => { void load(); }, [load]);
  const name = workerName(workers, workerId);
  const membership = workers.find((w) => w.worker_id === workerId);
  const today = todayInPuertoRico();
  const expiring = (shared ?? []).filter((c) => validityOf(c, today) === "expiring" && c.expiresAt).sort((a, b) => (a.expiresAt ?? "").localeCompare(b.expiresAt ?? ""))[0];

  async function annul() {
    if (!annulling || !reason || !organizationId) return;
    setSaving(true); setAnnulProblem(null);
    try {
      await annulVerification(tokenOrThrow(), organizationId, annulling.id, reason);
      show("Verificación anulada", "success");
      navigate(`/agency/credenciales/anulaciones/${annulling.id}`);
    } catch (e) { setAnnulProblem(walletErrorMessage(e)); } finally { setSaving(false); }
  }

  return (
    <WalletOrgRoute>
      <BackLink to={membership ? `/agency/workers/${membership.id}` : "/agency/credenciales"} label={membership ? "Ficha de la cuidadora" : "Verificar credenciales"} />
      <div className="flex items-center gap-3">
        <Avatar name={name} />
        <div><h1 className="font-display text-[length:var(--text-h2)] leading-tight text-[var(--color-text-primary)]">{name}</h1>
          {shared && <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Cuidadora · compartió {shared.length} {shared.length === 1 ? "credencial" : "credenciales"}</p>}</div>
      </div>
      {problem ? <RetryState message={problem} onRetry={() => void load()} /> : !shared || !ver ? <Spinner /> : shared.length === 0 ? (
        <StateCard kind="empty" title="No compartió credenciales" text="La cuidadora decide qué comparte desde su cartera." />
      ) : (
        <>
          <ListCard>
            {shared.map((c) => {
              const st = credentialState(c, ver.items);
              const row = (
                <>
                  <CredentialIcon code={c.type.code} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-[var(--color-text-primary)]">{c.type.name}</span>
                    <span className="block text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{c.expiresAt ? `Vence ${formatDay(c.expiresAt)}` : "Sin vencimiento"} · {scopeLabel(c.scope).toLowerCase()}</span>
                    {st.current && <span className="block text-[length:var(--text-caption)] text-[var(--color-text-muted)]">{st.current.decision === "approved" ? "verificada" : `no aprobada (${rejectionLabel(st.current.rejectionReason).toLowerCase()})`} el {formatDay(st.current.verifiedAt)} por {st.current.verifiedBy.name}</span>}
                    {c.notice && <span className="block text-[length:var(--text-caption)] text-[var(--color-warning-700)]">{c.notice}</span>}
                    <span className="mt-1 block"><ValidityBadge credential={c} /></span>
                  </span>
                  <Pill tone={st.tone}>{st.label}</Pill>
                </>
              );
              return (
                <li key={c.grantId} className="border-t border-[var(--color-border)] first:border-t-0" data-testid="shared-credential">
                  {c.scope === "DOCUMENT" && c.document
                    ? <Link to={`/agency/credenciales/cuidadora/${workerId}/${c.grantId}`} className="flex min-h-[72px] items-start gap-3 px-4 py-3">{row}</Link>
                    : <div className="flex min-h-[72px] items-start gap-3 px-4 py-3">{row}</div>}
                  {isAdmin && st.current?.decision === "approved" && (
                    <div className="px-4 pb-3"><Button size="sm" variant="ghost" icon={<ShieldAlert size={16} />} onClick={() => { setAnnulling(st.current); setReason(""); setAnnulProblem(null); }}>Anular por fraude o impedimento legal</Button></div>
                  )}
                </li>
              );
            })}
          </ListCard>
          {expiring?.expiresAt && (
            <p className="flex items-start gap-2 rounded-[var(--radius-md)] bg-[var(--color-warning-100)] px-3 py-3 text-[length:var(--text-small)] text-[var(--color-warning-700)]"><AlarmClock size={17} aria-hidden className="mt-0.5 shrink-0" /> {expiring.type.name}: vence en {daysUntil(expiring.expiresAt, today)} días. Si vence, los turnos que lo requieran aparecerán en tu lista de pendientes.</p>
          )}
          <VerificationNotice text={ver.notice} />
          {ver.items.some((v) => v.state !== "CURRENT") && (
            <details className="rounded-[var(--radius-md)] bg-[var(--color-surface)] px-4 py-2 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">
              <summary className="min-h-11 cursor-pointer py-2.5">Revisiones anteriores</summary>
              <ul className="flex flex-col gap-1 pb-2">{ver.items.filter((v) => v.state !== "CURRENT").map((v) => <li key={v.id}>{v.type.name}: {v.decision === "approved" ? "aprobada" : "no aprobada"} el {formatDay(v.verifiedAt)} — {invalidationLabel(v.invalidationReason)}.</li>)}</ul>
            </details>
          )}
        </>
      )}
      <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">La cuidadora decide qué comparte y puede retirarlo en cualquier momento.</p>
      <Modal open={annulling !== null} onClose={() => setAnnulling(null)} sheetOnMobile title="Anular verificación"
        footer={<div className="flex w-full flex-col gap-2"><Button variant="danger" fullWidth loading={saving} disabled={!reason} onClick={() => void annul()}>Anular verificación</Button><Button variant="secondary" fullWidth onClick={() => setAnnulling(null)} disabled={saving}>Cancelar</Button></div>}>
        <div className="flex flex-col gap-3">
          <p className="text-[var(--color-text-secondary)]">Solo para fraude confirmado o impedimento legal. La anulación queda registrada, la cuidadora lo ve y los turnos que dependían de esta verificación dejarán de poder iniciarse.</p>
          <Select label="Motivo" value={reason} onChange={(e) => setReason(e.target.value as AnnulReason)} required>
            <option value="">Elige un motivo</option>
            {ANNUL_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </Select>
          <InlineError>{annulProblem}</InlineError>
        </div>
      </Modal>
    </WalletOrgRoute>
  );
}

// ------------------------------------------------------------------------------------------------ 14
/** /agency/credenciales/cuidadora/:workerId/:grantId — abrir el documento, aprobar o no aprobar. */
export function AgencyWalletVerifyPage() {
  const { workerId = "", grantId = "" } = useParams();
  const { organizationId, organizationName } = useWalletOrgAccess();
  const navigate = useNavigate();
  const { show } = useToast();
  const [credential, setCredential] = useState<SharedCredential | null | undefined>(undefined);
  const [current, setCurrent] = useState<OrgVerification | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [docUrl, setDocUrl] = useState<string | null>(null);
  const [docType, setDocType] = useState<string>("");
  const [opening, setOpening] = useState(false);
  const [decision, setDecision] = useState<VerificationDecision | "">("");
  const [reason, setReason] = useState<RejectionReason | "">("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [formProblem, setFormProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!organizationId) return;
    setProblem(null);
    try {
      const token = tokenOrThrow();
      const [list, ver] = await Promise.all([listSharedCredentials(token, organizationId, workerId), listWorkerVerifications(token, organizationId, workerId)]);
      setCredential(list.find((c) => c.grantId === grantId) ?? null);
      setCurrent(ver.items.find((v) => v.grantId === grantId && v.state === "CURRENT") ?? null);
      setNotice(ver.notice);
    } catch (e) { setProblem(walletErrorMessage(e)); }
  }, [organizationId, workerId, grantId]);
  useEffect(() => { void load(); }, [load]);
  // El documento vive solo en memoria mientras la pantalla está abierta.
  useEffect(() => () => { if (docUrl) URL.revokeObjectURL(docUrl); }, [docUrl]);

  async function openDocument() {
    if (!organizationId) return;
    setOpening(true); setFormProblem(null);
    try {
      const blob = await openSharedDocument(tokenOrThrow(), organizationId, workerId, grantId);
      // Solo se muestran PDF o imágenes, con el tipo que registró el servidor al inspeccionar el archivo (nunca otro).
      const declared = credential?.document?.contentType ?? blob.type;
      const type = declared === "application/pdf" || declared === "image/jpeg" || declared === "image/png" ? declared : "";
      if (!type) { setFormProblem("No pudimos mostrar este documento."); return; }
      setDocType(type);
      setDocUrl(URL.createObjectURL(new Blob([blob], { type })));
    } catch (e) { setFormProblem(walletErrorMessage(e, "No pudimos abrir el documento.")); } finally { setOpening(false); }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!organizationId || !decision) return;
    if (decision === "rejected" && !reason) { setFormProblem("Elige el motivo."); return; }
    setSaving(true); setFormProblem(null);
    try {
      await verifySharedCredential(tokenOrThrow(), organizationId, workerId, grantId, {
        decision, ...(decision === "rejected" ? { rejectionReason: reason as RejectionReason } : {}), ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      show(decision === "approved" ? "Credencial verificada" : "Revisión registrada", "success");
      navigate(`/agency/credenciales/cuidadora/${workerId}`);
    } catch (e) { setFormProblem(walletErrorMessage(e)); } finally { setSaving(false); }
  }

  const expired = credential ? validityOf(credential) === "expired" : false;
  return (
    <WalletOrgRoute>
      <BackLink to={`/agency/credenciales/cuidadora/${workerId}`} label="Credenciales de la cuidadora" />
      {problem ? <RetryState message={problem} onRetry={() => void load()} /> : credential === undefined ? <Spinner /> : credential === null ? (
        <StateCard kind="empty" title="Ya no tienes acceso" text="La cuidadora retiró el acceso o la credencial ya no existe." action={<Link to="/agency/credenciales"><Button variant="secondary" fullWidth>Volver</Button></Link>} />
      ) : (
        <>
          <PageTitle title={credential.type.name} aside={current ? <VerifiedChip rejected={current.decision === "rejected"} /> : <Pill tone="warning">Por verificar</Pill>} />
          <section className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-ivory-100)] text-[var(--color-navy-800)]"><FileText size={20} aria-hidden /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-[var(--color-text-primary)]">{credential.document?.filename ?? "Sin documento"}</p>
                <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{[credential.issuingEntityName, credential.issuedAt && `emitida ${formatDay(credential.issuedAt)}`, credential.expiresAt && `vence ${formatDay(credential.expiresAt)}`, credential.document && formatBytes(credential.document.sizeBytes)].filter(Boolean).join(" · ")}</p>
                <div className="mt-1"><ValidityBadge credential={credential} /></div>
              </div>
            </div>
            {credential.notice && <p className="mt-3 text-[length:var(--text-small)] text-[var(--color-warning-700)]">{credential.notice}</p>}
            {credential.document && !docUrl && <Button className="mt-3" variant="secondary" fullWidth icon={<Eye size={18} />} loading={opening} onClick={() => void openDocument()}>Abrir documento</Button>}
            {docUrl && (
              <div className="relative mt-3 overflow-hidden rounded-[var(--radius-md)] bg-[#2B3244] p-2" data-testid="org-document">
                {docType.startsWith("image/")
                  ? <img src={docUrl} alt={`Documento: ${credential.type.name}`} className="mx-auto max-h-[60vh] w-auto max-w-full bg-white object-contain" />
                  : <iframe src={docUrl} title={`Documento: ${credential.type.name}`} className="h-[60vh] w-full bg-white" />}
                <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"><span className="-rotate-[24deg] whitespace-nowrap text-xl font-semibold uppercase tracking-widest text-[rgba(139,30,45,0.16)]">Uso exclusivo de {organizationName} · {formatDay(todayInPuertoRico())}</span></div>
              </div>
            )}
            {docUrl && <p className="mt-2 text-[length:var(--text-caption)] text-[var(--color-text-muted)]">Esta consulta queda en el historial de la cuidadora con tu nombre profesional.</p>}
          </section>

          {credential.scope === "DOCUMENT" && credential.document ? (
            <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-[length:var(--text-small)] font-medium text-[var(--color-text-primary)]">Resultado</legend>
                <div className="grid grid-cols-2 gap-2">
                  {([["approved", "Aprobar"], ["rejected", "No aprobar"]] as const).map(([value, label]) => (
                    <label key={value} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--radius-lg)] border-2 bg-[var(--color-surface)] px-4 ${decision === value ? "border-[var(--color-navy-800)]" : "border-[var(--color-border)]"} ${value === "approved" && expired ? "cursor-not-allowed opacity-50" : ""}`}>
                      <input type="radio" name="decision" checked={decision === value} disabled={value === "approved" && expired} onChange={() => setDecision(value)} className="h-5 w-5 accent-[var(--color-navy-800)]" />
                      <span className="font-medium text-[var(--color-text-primary)]">{label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {decision === "rejected" && (
                <Select label="Motivo" value={reason} onChange={(e) => setReason(e.target.value as RejectionReason)} required hint="La cuidadora verá el motivo.">
                  <option value="">Elige un motivo</option>
                  {REJECTION_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </Select>
              )}
              <Textarea label="Nota interna (opcional)" value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} placeholder="Solo la ve tu organización" />
              <InlineError>{formProblem}</InlineError>
              <Button type="submit" size="lg" fullWidth loading={saving} disabled={!docUrl || !decision || (decision === "rejected" && !reason)}
                icon={<ShieldCheck size={18} />}>{decision === "rejected" ? "Registrar no aprobación" : "Aprobar credencial"}</Button>
              <p className="text-center text-[length:var(--text-caption)] text-[var(--color-text-muted)]">{docUrl ? (expired ? "Una credencial vencida no se puede aprobar." : "La cuidadora recibirá el resultado.") : "Debes abrir el documento antes de decidir."}</p>
              <VerificationNotice text={notice} />
            </form>
          ) : <InlineError>{formProblem}</InlineError>}
        </>
      )}
    </WalletOrgRoute>
  );
}

// ------------------------------------------------------------------------------------------------ 15
/** /agency/credenciales/acceso — la administración autoriza quién puede abrir documentos (con nombre profesional). */
export function AgencyWalletViewersPage() {
  const { organizationId } = useWalletOrgAccess();
  const { show } = useToast();
  const [members, setMembers] = useState<TeamMember[] | null>(null);
  const [viewers, setViewers] = useState<WalletViewer[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ member: TeamMember; authorize: boolean } | null>(null);
  const [professionalName, setProfessionalName] = useState("");
  const [formProblem, setFormProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const load = useCallback(async () => {
    if (!organizationId) return;
    setProblem(null);
    try {
      const token = tokenOrThrow();
      const [team, v] = await Promise.all([listTeam(organizationId, token), listWalletViewers(token, organizationId)]);
      setMembers(team.members.filter((m) => m.roles.length > 0)); setViewers(v);
    } catch (e) { setProblem(walletErrorMessage(e)); }
  }, [organizationId]);
  useEffect(() => { void load(); }, [load]);

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (!editing || !organizationId) return;
    if (editing.authorize && professionalName.trim().length < 2) { setFormProblem("Escribe el nombre profesional que verá la cuidadora."); return; }
    setSaving(true); setFormProblem(null);
    try {
      await setWalletViewer(tokenOrThrow(), organizationId, { membershipId: editing.member.membershipId, authorized: editing.authorize, ...(editing.authorize ? { professionalName: professionalName.trim() } : {}) });
      show(editing.authorize ? "Persona autorizada" : "Autorización retirada", "success");
      setEditing(null); await load();
    } catch (e) { setFormProblem(walletErrorMessage(e)); } finally { setSaving(false); }
  }

  return (
    <WalletOrgRoute adminOnly>
      <BackLink to="/agency/credenciales" label="Verificar credenciales" />
      <PageTitle title="Quién puede ver documentos" description="Autoriza solo a quien verifica credenciales. Su nombre aparece en el historial de la cuidadora." />
      {problem ? <RetryState message={problem} onRetry={() => void load()} /> : !members ? <Spinner /> : (
        <ListCard>
          {members.map((m) => {
            const v = viewers.find((x) => x.membershipId === m.membershipId);
            return (
              <li key={m.membershipId} className="border-t border-[var(--color-border)] first:border-t-0">
                <button type="button" onClick={() => { setEditing({ member: m, authorize: !v }); setProfessionalName(""); setFormProblem(null); }} className="flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left" data-testid="viewer-row">
                  <Avatar name={v?.professionalName ?? m.email} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-[var(--color-text-primary)]">{v?.professionalName ?? m.email}</span>
                    <span className="block truncate text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{m.roles.map((r) => staffRoleLabel[r]).join(" · ")}{v ? ` · autorizada desde ${formatDay(v.grantedAt)}` : ""}</span>
                  </span>
                  {v ? <Pill tone="success">Sí</Pill> : <Pill tone="neutral">No</Pill>}
                </button>
              </li>
            );
          })}
        </ListCard>
      )}
      <p className="flex items-start gap-2 rounded-[var(--radius-md)] bg-[#EEF3FA] px-3 py-3 text-[length:var(--text-small)] text-[var(--color-navy-800)]"><Info size={17} aria-hidden className="mt-0.5 shrink-0" /> Para autorizar a alguien hay que indicar el nombre profesional que verá la cuidadora. Retirar la autorización es inmediato.</p>
      <Modal open={editing !== null} onClose={() => setEditing(null)} sheetOnMobile title={editing?.authorize ? "Autorizar para ver documentos" : "Retirar autorización"}
        footer={<div className="flex w-full flex-col gap-2"><Button variant={editing?.authorize ? "primary" : "danger"} fullWidth loading={saving} onClick={() => void save()}>{editing?.authorize ? "Autorizar" : "Retirar autorización"}</Button><Button variant="secondary" fullWidth disabled={saving} onClick={() => setEditing(null)}>Cancelar</Button></div>}>
        {editing && (
          <form onSubmit={save} className="flex flex-col gap-3">
            <p className="flex items-center gap-2 text-[var(--color-text-secondary)]"><UserRound size={16} aria-hidden /> {editing.member.email}</p>
            {editing.authorize ? (
              <Input label="Nombre profesional" value={professionalName} maxLength={120} onChange={(e) => setProfessionalName(e.target.value)} required hint="Por ejemplo: Lcda. Carmen Ortiz. Lo verá cada cuidadora en su historial." />
            ) : <p className="text-[var(--color-text-secondary)]">Dejará de poder abrir documentos compartidos desde este momento.</p>}
            <InlineError>{formProblem}</InlineError>
          </form>
        )}
      </Modal>
    </WalletOrgRoute>
  );
}

// ------------------------------------------------------------------------------------------------ anulación
/** /agency/credenciales/anulaciones/:verificationId — asignaciones afectadas por una verificación anulada. */
export function AgencyWalletAffectedPage() {
  const { verificationId = "" } = useParams();
  const { organizationId } = useWalletOrgAccess();
  const [data, setData] = useState<AffectedAssignments | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!organizationId) return;
    setProblem(null);
    try { setData(await getAffectedAssignments(tokenOrThrow(), organizationId, verificationId)); } catch (e) { setProblem(walletErrorMessage(e)); }
  }, [organizationId, verificationId]);
  useEffect(() => { void load(); }, [load]);
  return (
    <WalletOrgRoute>
      <BackLink to={data?.worker ? `/agency/credenciales/cuidadora/${data.worker.id}` : "/agency/credenciales"} label="Credenciales" />
      <PageTitle title="Turnos afectados" description={data?.worker?.name ? `Verificación de ${data.worker.name}` : undefined} />
      {problem ? <RetryState message={problem} onRetry={() => void load()} /> : !data ? <Spinner /> : (
        <>
          <p className="rounded-[var(--radius-md)] bg-[var(--color-danger-100)] px-3 py-3 text-[length:var(--text-small)] text-[var(--color-danger-700)]">
            {data.blocksExistingAssignments ? "Anulada por fraude confirmado o impedimento legal: estos turnos ya no pueden iniciarse con esta verificación." : `La verificación ya no vale para asignaciones nuevas (${invalidationLabel(data.invalidationReason)}). Revisa los turnos futuros.`}
          </p>
          {data.assignments.length === 0 ? <StateCard kind="empty" title="Sin turnos afectados" text="Ningún turno futuro dependía de esta verificación." /> : (
            <ListCard>
              {data.assignments.map((a) => (
                <li key={a.assignmentId} className="border-t border-[var(--color-border)] first:border-t-0">
                  <Link to={`/agency/shifts/${a.shiftId}`} className="flex min-h-[60px] items-center gap-3 px-4 py-3">
                    <CalendarRange size={20} aria-hidden className="text-[var(--color-navy-700)]" />
                    <span className="flex-1 text-[var(--color-text-primary)]">{formatDateTime(a.scheduledStart)}{a.scheduledEnd ? ` – ${formatDateTime(a.scheduledEnd)}` : ""}</span>
                    <ChevronRight size={18} aria-hidden className="text-[var(--color-text-muted)]" />
                  </Link>
                </li>
              ))}
            </ListCard>
          )}
          <VerificationNotice text={data.notice} />
        </>
      )}
    </WalletOrgRoute>
  );
}

/** Tarjeta en la ficha de la cuidadora (Equipo → persona) que abre sus credenciales compartidas. */
export function WorkerWalletLink({ workerId }: { workerId: string }) {
  const { enabled } = useWalletOrgAccess();
  if (!enabled) return null;
  return (
    <Link to={`/agency/credenciales/cuidadora/${workerId}`} className="flex min-h-[60px] items-center gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3" data-testid="worker-wallet-link">
      <ShieldCheck size={20} aria-hidden className="text-[var(--color-navy-700)]" />
      <span className="flex-1"><span className="block font-medium text-[var(--color-text-primary)]">Credenciales compartidas</span><span className="block text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Lo que esta cuidadora compartió desde su cartera</span></span>
      <ChevronRight size={18} aria-hidden className="text-[var(--color-text-muted)]" />
    </Link>
  );
}
