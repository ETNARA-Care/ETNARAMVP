import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, Outlet, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AlertTriangle, ArrowLeft, BadgeCheck, Briefcase, Building2, CalendarClock, CheckCircle2, ChevronRight, Copy, Eye, FileText, Info, Lock, MapPin,
  PauseCircle, Phone, Plus, Send, ShieldCheck, Users, XCircle,
} from "lucide-react";
import { Avatar, Button, Card, Input, Modal, PageHeader, Select, Textarea, useToast } from "@/components/ui";
import { getNetworkApplicationPhoto } from "@/api/profilePhoto";
import { usePhotoUrl } from "@/features/profilePhoto/usePhotoUrl";
import { useAuth } from "@/auth/AuthProvider";
import { getToken } from "@/auth/token";
import { orgProducts } from "@/auth/products";
import {
  APPLICATION_GROUPS, EMPTY_FORM, EXPERIENCE_LABELS, OFFER_ROLES, OFFER_STATUS_LABELS, OFFER_TABS, PAUSED_REASON_LABELS, REQUIRABLE_CODES,
  accessProblemOf, applicationActions, closeOffer, confirmHire, createOffer, decideApplication, duplicateForm, estimateTotalCents, formFromOffer,
  getApplicationContact, getApplicationCredentials, getOrgIdentity, getOrgOffer, getOrgOfferFull, hireModeConflictLikely, pauseOffer, releaseApplication, listOfferDecisions,
  ORG_REASON_CODES, ORG_REASON_LABELS, ORG_NOTE_MAX, ORG_DECISION_LABELS, NO_ORG_CAPABILITIES, orgReasonProblem, type OrgCapabilities, hireModeOf, listOfferApplications, listOrgOffers,
  networkAdminErrorMessage, offerActions, offersInTab, orgApplicationLabel, parseMoneyToCents, prDateTimeToIso, profileVisible, publishOffer, resumeOffer,
  updateOffer, validateOfferForm,
  type AccessProblem, type OfferDraftForm, type OfferTab, type OrgApplication, type OrgCredential, type OrgOffer,
} from "@/api/networkAdmin";
import { CARE_SETTING_LABELS, REMUNERATION_NOTICE, estimateLabel, formatMoment, formatShift, payLabel, requirementLabel, type CareSetting } from "@/api/networkRules";
import { PUERTO_RICO_MUNICIPALITIES } from "@/features/smartmatch/municipalities";

/**
 * N3 · ETNARA Network — portal de la organización (administración). Se monta en dos sitios con las mismas pantallas:
 *   /agency/network          organizaciones con Care + Network (dentro del portal de agencias);
 *   /organizacion/network    organizaciones solo Network (portal propio, NetworkOrgLayout).
 * Rutas relativas: index (Ofertas de trabajo), nueva (?duplicar=<id>), ofertas/:offerId, ofertas/:offerId/editar,
 * ofertas/:offerId/publicar, ofertas/:offerId/solicitudes/:applicationId y solicitud/:applicationId (desde los avisos).
 * Reglas: el servidor decide todo (estado, plazas, plazos, productos); la pantalla solo ofrece lo que el estado permite,
 * nunca presenta una selección como contratación, no pide dirección y no guarda perfiles, contactos ni credenciales.
 * Sin datos de ejemplo en este archivo: todo viene del backend.
 */

const tokenOrThrow = () => { const t = getToken(); if (!t) throw { status: 401 }; return t; };

interface Scope { base: string; orgId: string; orgName: string; identityVerified: boolean; careKnownOff: boolean; reloadIdentity: () => void }
const ScopeContext = createContext<Scope | null>(null);
function useScope(): Scope {
  const s = useContext(ScopeContext);
  if (!s) throw new Error("useScope fuera de NetworkAdminSection");
  return s;
}

type Load<T> = { state: "loading" } | { state: "error"; error: unknown } | { state: "ready"; data: T };
/** Solo cuenta la última petición; una respuesta tardía se descarta. */
function useLoad<T>(fn: (token: string) => Promise<T>, key: string) {
  const [load, setLoad] = useState<Load<T>>({ state: "loading" });
  const fnRef = useRef(fn);
  useEffect(() => { fnRef.current = fn; });
  const seq = useRef(0);
  const run = useCallback(async (quiet = false) => {
    const mine = ++seq.current;
    if (!quiet) setLoad({ state: "loading" });
    try { const data = await fnRef.current(tokenOrThrow()); if (mine === seq.current) setLoad({ state: "ready", data }); }
    catch (error) { if (mine === seq.current) setLoad({ state: "error", error }); }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- la clave resume los parámetros
  useEffect(() => { void run(); }, [run]);
  return { load, reload: run };
}

function Spinner() {
  return <div className="flex min-h-[30vh] items-center justify-center"><div role="status" className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--color-navy-800)] border-t-transparent" aria-label="Cargando" /></div>;
}

function StateBox({ icon, title, text, action }: { icon: ReactNode; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <Card className="flex flex-col items-center gap-2 py-8 text-center" data-testid="state-box">
      <span className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-lg)] bg-[var(--color-ivory-100)] text-[var(--color-navy-800)]" aria-hidden>{icon}</span>
      <p className="font-medium text-[var(--color-text-primary)]">{title}</p>
      {text && <div className="max-w-[46ch] text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{text}</div>}
      {action && <div className="mt-2 w-full max-w-[280px]">{action}</div>}
    </Card>
  );
}

function ErrorBox({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const offline = (error as { status?: number })?.status === 0;
  return <StateBox icon={<AlertTriangle size={22} />} title={offline ? "Sin conexión" : "No pudimos cargar la información"}
    text={offline ? "Revisa tu conexión e inténtalo de nuevo. No se guardó nada." : networkAdminErrorMessage(error, "Inténtalo de nuevo en unos minutos.")}
    action={<Button variant="secondary" fullWidth onClick={onRetry}>Intentar de nuevo</Button>} />;
}

function InlineError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <p role="alert" className="rounded-[var(--radius-md)] bg-[var(--color-danger-100)] px-3 py-2.5 text-[length:var(--text-small)] text-[var(--color-danger-700)]">{children}</p>;
}

function Chip({ tone, children, testId }: { tone: "info" | "action" | "success" | "muted" | "danger"; children: ReactNode; testId?: string }) {
  // Texto oscuro sobre fondo claro en todos los tonos: el verde y el ámbar sobre su fondo no llegan a 4.5:1 (axe).
  const cls = tone === "success" ? "bg-[var(--color-success-100)] text-[var(--color-navy-900)]"
    : tone === "action" ? "bg-[var(--color-warning-100)] text-[var(--color-navy-900)]"
    : tone === "danger" ? "bg-[var(--color-danger-100)] text-[var(--color-danger-700)]"
    : tone === "info" ? "bg-[#EEF3FA] text-[var(--color-navy-800)]" : "bg-[var(--color-ivory-100)] text-[var(--color-text-secondary)]";
  return <span data-testid={testId} className={`inline-flex shrink-0 items-center rounded-[var(--radius-pill)] px-2.5 py-1 text-[length:var(--text-caption)] font-semibold ${cls}`}>{children}</span>;
}

const OFFER_TONE: Record<string, "info" | "action" | "success" | "muted" | "danger"> = { DRAFT: "muted", PUBLISHED: "info", PAUSED: "action", FILLED: "success", CLOSED: "muted", EXPIRED: "muted" };
const OfferStatusChip = ({ o }: { o: Pick<OrgOffer, "status"> }) => <Chip tone={OFFER_TONE[o.status] ?? "muted"} testId="offer-status">{OFFER_STATUS_LABELS[o.status] ?? o.status}</Chip>;

function Meta({ icon: Icon, children }: { icon: typeof MapPin; children: ReactNode }) {
  return <p className="flex items-start gap-2 text-[length:var(--text-small)] text-[var(--color-text-secondary)]"><Icon size={16} aria-hidden className="mt-0.5 shrink-0 text-[var(--color-navy-700)]" /><span>{children}</span></p>;
}

function Back({ to, label }: { to: string; label: string }) {
  return <Link to={to} className="inline-flex min-h-11 items-center gap-1.5 self-start text-[length:var(--text-small)] text-[var(--color-text-secondary)]"><ArrowLeft size={16} aria-hidden /> {label}</Link>;
}

function PauseDialog({ offer, onClose, onDone }: { offer: OrgOffer; onClose: () => void; onDone: () => Promise<void> }) {
  const { orgId } = useScope();
  const r = useOrgReason("PAUSE");
  return (
    <Confirm title="Pausar oferta" confirmLabel="Pausar oferta" onClose={onClose}
      text={<>Dejará de verse y de recibir solicitudes. <strong>Las solicitudes existentes se mantienen</strong>: las aceptadas quedan en espera (no podrás confirmar contrataciones ni ver contactos o credenciales mientras dure la pausa) y cada cuidadora puede retirarse. <strong>Ningún plazo se amplía</strong>: si la oferta vence estando en pausa, vence. Avisaremos a las cuidadoras con solicitud abierta o aceptada.</>}
      onConfirm={async () => { const local = r.check(); if (local) throw { code: "LOCAL_REASON", localMessage: local }; await pauseOffer(tokenOrThrow(), orgId, offer.id, r.code, r.note); await onDone(); }}>
      {r.fields}
    </Confirm>
  );
}
function ReleaseDialog({ a, onClose, onDone }: { a: OrgApplication; onClose: () => void; onDone: () => Promise<void> }) {
  const { orgId } = useScope();
  const r = useOrgReason("RELEASE");
  return (
    <Confirm title="Liberar la solicitud aceptada" danger confirmLabel="Liberar la solicitud" onClose={onClose}
      text={<>La solicitud <strong>termina</strong> y la plaza queda libre. Dejarás de ver sus credenciales compartidas y su contacto; sus documentos siguen en su Wallet. Las demás solicitudes y las contrataciones confirmadas no cambian. La cuidadora recibirá un aviso y verá <strong>solo la categoría del motivo</strong>, nunca tu nota. No se puede deshacer.</>}
      onConfirm={async () => { const local = r.check(); if (local) throw { code: "LOCAL_REASON", localMessage: local }; await releaseApplication(tokenOrThrow(), orgId, a.id, r.code, r.note); await onDone(); }}>
      {r.fields}
    </Confirm>
  );
}

function Confirm({ title, text, confirmLabel, danger = false, onConfirm, onClose, children }: {
  title: string; text: ReactNode; confirmLabel: string; danger?: boolean; onConfirm: () => Promise<void>; onClose: () => void; children?: ReactNode;
}) {
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const scope = useContext(ScopeContext);
  async function go() {
    if (saving) return;
    setSaving(true); setProblem(null);
    try { await onConfirm(); onClose(); }
    catch (e) {
      setProblem(networkAdminErrorMessage(e));
      // La identidad pudo vencer desde que se cargó la pantalla: se vuelve a preguntar al servidor.
      if ((e as { code?: string })?.code === "NETWORK_IDENTITY_REQUIRED") scope?.reloadIdentity();
    } finally { setSaving(false); }
  }
  return (
    <Modal open onClose={onClose} sheetOnMobile title={title}
      footer={<div className="flex w-full flex-col gap-2 sm:flex-row-reverse"><Button fullWidth variant={danger ? "danger" : "primary"} loading={saving} onClick={() => void go()} data-testid="confirm-action">{confirmLabel}</Button><Button fullWidth variant="ghost" onClick={onClose}>Cancelar</Button></div>}>
      <div className="flex flex-col gap-3 text-[var(--color-text-primary)]">
        <div className="text-[length:var(--text-small)]">{text}</div>
        {children}
        <InlineError>{problem}</InlineError>
      </div>
    </Modal>
  );
}

/** N5C: motivo de la organización (categoría obligatoria y nota interna opcional, 10–300). */
function useOrgReason(action: "RELEASE" | "PAUSE") {
  const [code, setCode] = useState(""); const [note, setNote] = useState(""); const [touched, setTouched] = useState(false);
  const errors = orgReasonProblem(action, code, note);
  const codeRef = useRef<HTMLSelectElement>(null); const noteRef = useRef<HTMLTextAreaElement>(null);
  /** Antes de enviar: si falta algo, muestra el error en su campo, lleva el foco allí y devuelve el mismo texto. */
  const check = (): string | null => {
    setTouched(true);
    if (errors.code) { codeRef.current?.focus(); return errors.code; }
    if (errors.note) { noteRef.current?.focus(); return errors.note; }
    return null;
  };
  const fields = (
    <>
      <Select ref={codeRef} data-testid="org-reason-code" label="Motivo" required value={code} onChange={(e) => setCode(e.target.value)} onBlur={() => setTouched(true)}
        error={touched && errors.code ? errors.code : undefined}>
        <option value="">Elige un motivo</option>
        {ORG_REASON_CODES[action].map((c) => <option key={c} value={c}>{ORG_REASON_LABELS[c]}</option>)}
      </Select>
      <Textarea ref={noteRef} data-testid="org-reason-note" label={code === "OTRO_ORG" ? "Nota interna (obligatoria con «Otro motivo»)" : "Nota interna (opcional)"} rows={2}
        required={code === "OTRO_ORG"} maxLength={ORG_NOTE_MAX + 50} value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => setTouched(true)}
        error={touched && errors.note ? errors.note : undefined} hint={`${[...note.trim()].length}/${ORG_NOTE_MAX} caracteres. Sin nombres ni datos de contacto.`} />
    </>
  );
  return { code, note, fields, check };
}

/** N5C: historial de decisiones de la organización sobre la oferta (quién, cuándo, motivo). */
function OrgDecisionsCard({ offerId, version }: { offerId: string; version: number }) {
  const { orgId } = useScope();
  const { load, reload } = useLoad((t) => listOfferDecisions(t, orgId, offerId), `${orgId}|${offerId}|decisions|${version}`);
  return (
    <Card className="flex flex-col gap-2" data-testid="org-decisions">
      <h2 className="font-display text-[1.1rem] text-[var(--color-text-primary)]">Historial de tus decisiones</h2>
      {load.state === "loading" ? <Spinner /> : load.state === "error" ? <ErrorBox error={load.error} onRetry={() => void reload()} />
        : load.data.length === 0 ? <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Todavía no hay decisiones registradas en esta oferta.</p> : (
          <ul className="divide-y divide-[var(--color-border)]">
            {load.data.map((d) => (
              <li key={d.id} className="py-2.5 text-[length:var(--text-small)]" data-testid="org-decision">
                <p className="font-medium text-[var(--color-text-primary)]">{ORG_DECISION_LABELS[d.action] ?? d.action}{d.result === "PAUSED_REPORTS" ? " (quedó retenida por reportes)" : ""}</p>
                <p className="text-[var(--color-text-secondary)]">{formatMoment(d.occurredAt)}{d.actorEmail ? ` · ${d.actorEmail}` : ""}{d.notified > 0 ? ` · avisadas: ${d.notified}` : ""}</p>
                {d.reasonLabel && <p className="break-words">Motivo: {d.reasonLabel}{d.reason ? ` — ${d.reason}` : ""}</p>}
              </li>
            ))}
          </ul>
        )}
      <p className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">ETNARA conserva este historial. La cuidadora solo ve la categoría del motivo, nunca tu nota interna.</p>
    </Card>
  );
}

// ------------------------------------------------------------------------------------------------ acceso
const ACCESS_TEXT: Record<AccessProblem, { title: string; text: string }> = {
  "loading-error": { title: "No pudimos comprobar tus permisos", text: "Intenta de nuevo. Si el problema sigue, cierra sesión y vuelve a entrar." },
  offline: { title: "Sin conexión", text: "Revisa tu conexión e inténtalo de nuevo." },
  unknown: { title: "No pudimos confirmar los productos de tu organización", text: "ETNARA no informó si tu organización tiene ETNARA Network. Actualiza la sesión para volver a consultarlo." },
  absent: { title: "Tu organización no tiene ETNARA Network", text: "Para publicar ofertas de trabajo, ETNARA tiene que activar Network para tu organización." },
  disabled: { title: "ETNARA Network está desactivado para tu organización", text: "Tus ofertas y solicitudes se conservan. Actualiza la sesión cuando ETNARA lo vuelva a activar." },
  soon: { title: "Muy pronto", text: "Las ofertas de trabajo de ETNARA Network todavía no están disponibles. Te avisaremos cuando puedas usarlas." },
  role: { title: "Solo la administración", text: "Las ofertas de trabajo las gestiona la administración de la organización." },
  forbidden: { title: "Sin acceso", text: "No tienes acceso a las ofertas de trabajo de esta organización." },
};

function AccessScreen({ problem, onRetry }: { problem: AccessProblem; onRetry?: () => void }) {
  const { refreshSession } = useAuth();
  const t = ACCESS_TEXT[problem];
  const refresh = problem === "unknown" || problem === "disabled";
  return (
    <div className="flex flex-col gap-4" data-testid={`access-${problem}`}>
      <PageHeader tone="brand" title="Ofertas de trabajo" description="ETNARA Network" />
      <StateBox icon={problem === "soon" ? <CalendarClock size={22} /> : problem === "offline" || problem === "loading-error" ? <AlertTriangle size={22} /> : <Lock size={22} />} title={t.title} text={t.text}
        action={refresh ? <Button variant="secondary" fullWidth onClick={() => void refreshSession()}>Actualizar sesión</Button>
          : onRetry && (problem === "offline" || problem === "loading-error") ? <Button variant="secondary" fullWidth onClick={onRetry}>Intentar de nuevo</Button> : undefined} />
    </div>
  );
}

/**
 * Envoltorio de todas las pantallas: comprueba organización, productos y rol con lo que dijo /me, y luego pregunta al
 * servidor (identidad). Una sola identidad y una sola organización activa; con varias, se elige en /select-organization.
 */
export function NetworkAdminSection({ base }: { base: string }) {
  const { activeOrganization, organizations, roles } = useAuth();
  const products = orgProducts(activeOrganization);
  const orgId = activeOrganization?.id ?? "";
  const eligible = Boolean(activeOrganization) && products.status === "known" && products.network && roles.includes("ORGANIZATION_ADMIN") && activeOrganization?.type !== "INDEPENDENT_PROVIDER";
  const { load, reload } = useLoad((t) => (eligible ? getOrgIdentity(t, orgId) : Promise.resolve({ identityVerified: false })), `${orgId}|${eligible}`);
  if (!activeOrganization) return organizations.length > 1 ? <Navigate to="/select-organization" replace /> : <AccessScreen problem="forbidden" />;
  if (products.status === "unknown") return <AccessScreen problem="unknown" />;
  // Sin Care ni Network (`products: []`): la organización solo existía por Network, así que está desactivado.
  if (!products.network) return <AccessScreen problem={products.care ? "absent" : "disabled"} />;
  if (activeOrganization.type === "INDEPENDENT_PROVIDER") return <AccessScreen problem="forbidden" />;
  if (!roles.includes("ORGANIZATION_ADMIN")) return <AccessScreen problem="role" />;
  if (load.state === "loading") return <Spinner />;
  if (load.state === "error") return <AccessScreen problem={accessProblemOf(load.error)} onRetry={() => void reload()} />;
  const scope: Scope = { base, orgId, orgName: activeOrganization.name, identityVerified: load.data.identityVerified, careKnownOff: !products.care, reloadIdentity: () => void reload(true) };
  return <ScopeContext.Provider value={scope}><div className="flex flex-col gap-4" data-network-base={base}><Outlet /></div></ScopeContext.Provider>;
}

function IdentityNotice() {
  const { identityVerified } = useScope();
  if (identityVerified) {
    return <p className="flex items-start gap-2 text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="identity-ok"><BadgeCheck size={16} aria-hidden className="mt-0.5 shrink-0 text-[var(--color-navy-700)]" />Identidad de tu organización verificada por ETNARA. Las cuidadoras lo verán junto a tus ofertas; no es una garantía sobre el empleo.</p>;
  }
  return (
    <p role="status" className="flex items-start gap-2 rounded-[var(--radius-md)] bg-[var(--color-warning-100)] px-3 py-2.5 text-[length:var(--text-small)] text-[var(--color-text-primary)]" data-testid="identity-missing">
      <ShieldCheck size={16} aria-hidden className="mt-0.5 shrink-0 text-[var(--color-warning-700)]" />Para publicar, ETNARA tiene que verificar la identidad de tu organización. Puedes preparar borradores mientras tanto.
    </p>
  );
}

// ------------------------------------------------------------------------------------------------ A1 · lista
export function NetworkAdminOffersPage() {
  const { base, orgId } = useScope();
  const [params, setParams] = useSearchParams();
  const tab = (OFFER_TABS.some((t) => t.id === params.get("ver")) ? params.get("ver") : "published") as OfferTab;
  const { load, reload } = useLoad((t) => listOrgOffers(t, orgId), orgId);
  return (
    <>
      <PageHeader tone="brand" title="Ofertas de trabajo" description="Publica turnos en ETNARA Network y revisa a quién te interesa contratar."
        actions={<Link to={`${base}/nueva`} className="block"><Button icon={<Plus size={18} />} data-testid="new-offer">Nueva oferta</Button></Link>} />
      <IdentityNotice />
      <nav aria-label="Estado de las ofertas" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" data-testid="offer-tabs">
        {OFFER_TABS.map((t) => {
          const n = load.state === "ready" ? offersInTab(load.data, t.id).length : null;
          const on = t.id === tab;
          return (
            <button key={t.id} type="button" onClick={() => setParams(t.id === "published" ? {} : { ver: t.id }, { replace: true })} aria-pressed={on}
              className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius-pill)] border px-3.5 text-[length:var(--text-small)] font-medium ${on ? "border-[var(--color-navy-900)] bg-[var(--color-navy-900)] text-white" : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)]"}`}>
              {t.label}{n !== null && <span className={`rounded-full px-1.5 text-[length:var(--text-caption)] ${on ? "bg-white/20" : "bg-[var(--color-ivory-100)]"}`}>{n}</span>}
            </button>
          );
        })}
      </nav>
      {load.state === "loading" ? <Spinner /> : load.state === "error" ? <ErrorBox error={load.error} onRetry={() => void reload()} /> : (() => {
        const items = offersInTab(load.data, tab);
        if (items.length === 0) {
          return load.data.length === 0
            ? <StateBox icon={<Briefcase size={22} />} title="Aún no tienes ofertas" text="Crea un borrador con el turno, el municipio y la paga. Podrás revisarlo antes de publicarlo."
                action={<Link to={`${base}/nueva`} className="block"><Button fullWidth icon={<Plus size={18} />}>Crear la primera oferta</Button></Link>} />
            : <StateBox icon={<FileText size={22} />} title={`No hay ofertas en «${OFFER_TABS.find((t) => t.id === tab)?.label}»`} />;
        }
        return (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="org-offer-list">
            {items.map((o) => (
              <li key={o.id}>
                <Link to={`${base}/ofertas/${o.id}`} className="flex h-full flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]" data-testid="org-offer-card">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-medium leading-snug text-[var(--color-text-primary)]">{o.title}</p>
                    <OfferStatusChip o={o} />
                  </div>
                  <p className="font-display text-[1.2rem] leading-tight text-[var(--color-navy-900)]">{payLabel(o)}</p>
                  <div className="flex flex-col gap-1.5">
                    <Meta icon={MapPin}>{o.municipality}</Meta>
                    <Meta icon={CalendarClock}>{formatShift(o.startsAt, o.endsAt)}</Meta>
                    <Meta icon={Users}>{o.status === "DRAFT" ? `${o.seats} ${o.seats === 1 ? "plaza" : "plazas"}` : `${o.hired} de ${o.seats} contratadas · ${o.applicationsOpen} ${o.applicationsOpen === 1 ? "solicitud abierta" : "solicitudes abiertas"}`}</Meta>
                  </div>
                  {o.status === "PAUSED" && o.pausedReason && <p className="text-[length:var(--text-small)] text-[var(--color-text-primary)]"><PauseCircle size={14} aria-hidden className="mr-1 inline text-[var(--color-warning-700)]" />{PAUSED_REASON_LABELS[o.pausedReason]}</p>}
                  <span className="mt-auto inline-flex items-center gap-1 text-[length:var(--text-small)] font-medium text-[var(--color-navy-800)]">Abrir <ChevronRight size={16} aria-hidden /></span>
                </Link>
              </li>
            ))}
          </ul>
        );
      })()}
    </>
  );
}

// ------------------------------------------------------------------------------------------------ A2 · formulario
function OfferForm({ initial, mode, onSaved, sourceTitle }: { initial: OfferDraftForm; mode: "new" | "edit" | "duplicate"; onSaved: (id: string) => void; sourceTitle?: string }) {
  const { orgId } = useScope();
  const { offerId } = useParams();
  const [f, setF] = useState<OfferDraftForm>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof OfferDraftForm, string>>>({});
  // Duplicar exige revisar fechas y remuneración: la confirmación vale solo para los valores que tenía al marcarla.
  const [reviewedFor, setReviewedFor] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const set = <K extends keyof OfferDraftForm>(k: K, v: OfferDraftForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const startsAt = prDateTimeToIso(f.startDate, f.startTime), endsAt = prDateTimeToIso(f.endDate, f.endTime);
  const cents = parseMoneyToCents(f.payAmount);
  const total = estimateTotalCents(f.payType, cents, startsAt, endsAt);
  const needsReview = mode === "duplicate";
  const reviewKey = [f.startDate, f.startTime, f.endDate, f.endTime, f.payType, f.payAmount].join("|");
  const reviewed = reviewedFor === reviewKey;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    const v = validateOfferForm(f);
    if (!v.ok) { setErrors(v.errors); setProblem("Revisa los campos marcados."); return; }
    if (needsReview && !reviewed) { setProblem("Confirma que revisaste la fecha, el horario y la remuneración."); return; }
    setErrors({}); setSaving(true); setProblem(null);
    try {
      const t = tokenOrThrow();
      const id = mode === "edit" && offerId ? (await updateOffer(t, orgId, offerId, v.input)).id : (await createOffer(t, orgId, v.input)).id;
      onSaved(id);
    } catch (err) { setProblem(networkAdminErrorMessage(err)); }
    finally { setSaving(false); }
  }

  const toggleCode = (code: string) => set("requiredCredentialCodes", f.requiredCredentialCodes.includes(code) ? f.requiredCredentialCodes.filter((c) => c !== code) : [...f.requiredCredentialCodes, code]);
  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate data-testid="offer-form">
      {mode === "duplicate" && (
        <p role="status" className="flex items-start gap-2 rounded-[var(--radius-md)] bg-[#EEF3FA] px-3 py-2.5 text-[length:var(--text-small)] text-[var(--color-text-primary)]" data-testid="duplicate-notice">
          <Copy size={16} aria-hidden className="mt-0.5 shrink-0 text-[var(--color-navy-700)]" />Copia de «{sourceTitle}». Solo se copiaron los datos de la oferta: ninguna solicitud, contratación, consentimiento, estado ni historial. Indica la fecha y el horario nuevos y revisa la remuneración.
        </p>
      )}
      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-[1.15rem] text-[var(--color-text-primary)]">El turno</h2>
        <Input label="Título" value={f.title} maxLength={80} onChange={(e) => set("title", e.target.value)} error={errors.title} hint="Ej.: Cuidado nocturno a señora de 82 años" data-testid="f-title" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="Puesto" value={f.role} onChange={(e) => set("role", e.target.value)} error={errors.role} data-testid="f-role">
            <option value="">Elige…</option>{OFFER_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </Select>
          <Select label="Lugar de trabajo" value={f.careSetting} onChange={(e) => set("careSetting", e.target.value as CareSetting | "")} error={errors.careSetting} data-testid="f-setting">
            <option value="">Elige…</option>{(Object.keys(CARE_SETTING_LABELS) as CareSetting[]).map((k) => <option key={k} value={k}>{CARE_SETTING_LABELS[k]}</option>)}
          </Select>
        </div>
        <Select label="Municipio" value={f.municipality} onChange={(e) => set("municipality", e.target.value)} error={errors.municipality} data-testid="f-municipality">
          <option value="">Elige…</option>{PUERTO_RICO_MUNICIPALITIES.map((m) => <option key={m} value={m}>{m}</option>)}
        </Select>
        <p className="flex items-start gap-2 text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="municipality-only-note"><MapPin size={15} aria-hidden className="mt-0.5 shrink-0" />La cuidadora solo verá el municipio. No escribas la dirección en ningún campo: la compartes tú cuando confirmes la contratación.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Fecha de inicio" type="date" value={f.startDate} onChange={(e) => set("startDate", e.target.value)} error={errors.startDate} data-testid="f-start-date" />
          <Input label="Hora de inicio" type="time" value={f.startTime} onChange={(e) => set("startTime", e.target.value)} data-testid="f-start-time" />
          <Input label="Fecha de fin" type="date" value={f.endDate} onChange={(e) => set("endDate", e.target.value)} error={errors.endDate} data-testid="f-end-date" />
          <Input label="Hora de fin" type="time" value={f.endTime} onChange={(e) => set("endTime", e.target.value)} data-testid="f-end-time" />
        </div>
        <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Hora de Puerto Rico. El turno empieza al menos 1 hora después de publicarlo, dentro de 180 días, y dura como máximo 24 horas.</p>
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-[1.15rem] text-[var(--color-text-primary)]">Remuneración y plazas</h2>
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-[length:var(--text-small)] font-medium text-[var(--color-text-primary)]">Cómo se paga</legend>
          {([["HOURLY", "Por hora"], ["PER_SHIFT", "Por turno completo"]] as const).map(([v, l]) => (
            <label key={v} className="flex min-h-11 cursor-pointer items-center gap-3 text-[var(--color-text-primary)]">
              <input type="radio" name="payType" checked={f.payType === v} onChange={() => set("payType", v)} className="h-5 w-5 accent-[var(--color-navy-800)]" data-testid={`f-pay-${v}`} />{l}
            </label>
          ))}
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label={f.payType === "HOURLY" ? "Monto por hora (USD)" : "Monto por turno (USD)"} inputMode="decimal" value={f.payAmount} onChange={(e) => set("payAmount", e.target.value)} error={errors.payAmount} hint="Ej.: 18.00" data-testid="f-pay" />
          <Input label="Plazas" type="number" min={1} max={20} value={f.seats} onChange={(e) => set("seats", e.target.value)} error={errors.seats} data-testid="f-seats" />
        </div>
        <p className="text-[length:var(--text-small)] text-[var(--color-text-primary)]" data-testid="f-total">
          {cents !== null && cents >= 100 ? <>La cuidadora verá <strong>{payLabel({ payType: f.payType, payAmountCents: cents })}</strong>{total !== null && <> · {estimateLabel({ payType: f.payType, estimatedTotalCents: total })}</>}. ETNARA calcula el total al guardar.</> : "Indica el monto para ver cómo lo verá la cuidadora."}
        </p>
        {needsReview && (
          <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-[var(--radius-md)] bg-[var(--color-ivory-100)] px-3 py-2.5 text-[var(--color-text-primary)]">
            <input type="checkbox" checked={reviewed} onChange={(e) => setReviewedFor(e.target.checked ? reviewKey : null)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-navy-800)]" data-testid="f-reviewed" />
            <span>Revisé la fecha, el horario y la remuneración de esta copia.</span>
          </label>
        )}
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-[1.15rem] text-[var(--color-text-primary)]">Credenciales y descripción</h2>
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-[length:var(--text-small)] font-medium text-[var(--color-text-primary)]">Credenciales que pides (opcional)</legend>
          {REQUIRABLE_CODES.map((code) => (
            <label key={code} className="flex min-h-11 cursor-pointer items-center gap-3 text-[var(--color-text-primary)]" data-code={code}>
              <input type="checkbox" checked={f.requiredCredentialCodes.includes(code)} onChange={() => toggleCode(code)} className="h-5 w-5 accent-[var(--color-navy-800)]" data-testid="f-code" />{requirementLabel(code)}
            </label>
          ))}
          <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">La certificación de la Ley 300 y los antecedentes penales no se gestionan por ETNARA Network: si los necesitas, pídelos y revísalos tú directamente con la cuidadora que contrates.</p>
        </fieldset>
        <Textarea label="Descripción (opcional)" value={f.description} maxLength={1000} rows={4} onChange={(e) => set("description", e.target.value)} error={errors.description}
          hint="Sin teléfonos, correos, enlaces, redes, direcciones, diagnósticos ni nombres de las personas que atiendes." data-testid="f-description" />
      </Card>
      <InlineError>{problem}</InlineError>
      <Button type="submit" size="lg" fullWidth loading={saving} disabled={needsReview && !reviewed} data-testid="f-save">{mode === "edit" ? "Guardar borrador" : "Guardar como borrador"}</Button>
      <p className="text-center text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Se guarda como borrador. Antes de publicar verás cómo la verá la cuidadora.</p>
    </form>
  );
}

export function NetworkAdminNewOfferPage() {
  const { base, orgId } = useScope();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const sourceId = params.get("duplicar");
  const { load, reload } = useLoad((t) => (sourceId ? getOrgOffer(t, orgId, sourceId) : Promise.resolve(null)), `${orgId}|${sourceId}`);
  return (
    <>
      <Back to={sourceId ? `${base}/ofertas/${sourceId}` : base} label={sourceId ? "Volver a la oferta" : "Ofertas de trabajo"} />
      <PageHeader title={sourceId ? "Duplicar como borrador" : "Nueva oferta"} description="Se guarda como borrador: nadie la ve hasta que la publiques." />
      {load.state === "loading" ? <Spinner /> : load.state === "error" ? <ErrorBox error={load.error} onRetry={() => void reload()} />
        : <OfferForm key={sourceId ?? "new"} initial={load.data ? duplicateForm(load.data) : EMPTY_FORM} mode={load.data ? "duplicate" : "new"} sourceTitle={load.data?.title}
            onSaved={(id) => navigate(`${base}/ofertas/${id}/publicar`, { state: { saved: true } })} />}
    </>
  );
}

export function NetworkAdminEditOfferPage() {
  const { base, orgId } = useScope();
  const { offerId = "" } = useParams();
  const navigate = useNavigate();
  const { load, reload } = useLoad((t) => getOrgOffer(t, orgId, offerId), `${orgId}|${offerId}`);
  return (
    <>
      <Back to={`${base}/ofertas/${offerId}`} label="Volver a la oferta" />
      <PageHeader title="Editar borrador" />
      {load.state === "loading" ? <Spinner /> : load.state === "error" ? <ErrorBox error={load.error} onRetry={() => void reload()} />
        : load.data.status !== "DRAFT"
          ? <StateBox icon={<Lock size={22} />} title="Esta oferta ya no se puede editar" text="Solo se editan los borradores. Para cambiar una oferta publicada, ciérrala y duplícala como borrador."
              action={<Link to={`${base}/nueva?duplicar=${load.data.id}`} className="block"><Button fullWidth variant="secondary" icon={<Copy size={18} />}>Duplicar como borrador</Button></Link>} />
          : <OfferForm initial={formFromOffer(load.data)} mode="edit" onSaved={(id) => navigate(`${base}/ofertas/${id}/publicar`)} />}
    </>
  );
}

// ------------------------------------------------------------------------------------------------ A3 · vista previa y publicar
export function NetworkAdminPublishPage() {
  const { base, orgId, orgName, identityVerified } = useScope();
  const { offerId = "" } = useParams();
  const navigate = useNavigate();
  const { show } = useToast();
  const { load, reload } = useLoad((t) => getOrgOffer(t, orgId, offerId), `${orgId}|${offerId}`);
  const [expiryDate, setExpiryDate] = useState("");
  const [expiryTime, setExpiryTime] = useState("");
  const [confirming, setConfirming] = useState(false);
  if (load.state === "loading") return <Spinner />;
  if (load.state === "error") return <ErrorBox error={load.error} onRetry={() => void reload()} />;
  const o = load.data;
  const actions = offerActions(o, identityVerified);
  const expiresAt = expiryDate && expiryTime ? prDateTimeToIso(expiryDate, expiryTime) : null;
  const expiryIncomplete = Boolean(expiryDate) !== Boolean(expiryTime);
  return (
    <>
      <Back to={`${base}/ofertas/${o.id}`} label="Volver a la oferta" />
      <PageHeader title="Vista previa" description="Así la verá la cuidadora en «Ofertas de trabajo»." />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <OfferPreview o={o} orgName={orgName} identityVerified={identityVerified} />
        <Card className="flex flex-col gap-3 self-start">
          <OfferStatusChip o={o} />
          {o.status !== "DRAFT" ? <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Esta oferta ya no es un borrador.</p> : (
            <>
              <IdentityNotice />
              <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Vence, como tarde, al empezar el turno o a los 30 días. Si quieres que deje de recibir solicitudes antes, indica cuándo (opcional).</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Dejar de recibir solicitudes el" type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} data-testid="p-expiry-date" />
                <Input label="A las" type="time" value={expiryTime} onChange={(e) => setExpiryTime(e.target.value)} data-testid="p-expiry-time" />
              </div>
              <Link to={`${base}/ofertas/${o.id}/editar`} className="block"><Button fullWidth variant="secondary">Editar borrador</Button></Link>
              {expiryIncomplete && <p role="alert" className="text-[length:var(--text-small)] text-[var(--color-danger-700)]">Indica la fecha y la hora, o deja las dos vacías.</p>}
              <Button fullWidth icon={<Send size={18} />} disabled={!actions.publish || expiryIncomplete} onClick={() => setConfirming(true)} data-testid="publish-button">Publicar</Button>
            </>
          )}
        </Card>
      </div>
      {confirming && (
        <Confirm title="Publicar oferta" confirmLabel="Publicar" onClose={() => setConfirming(false)}
          text={<>Las cuidadoras de ETNARA Network podrán verla y solicitarla. <strong>Una vez publicada no se puede editar</strong>: para cambiarla tendrás que cerrarla y duplicarla.</>}
          onConfirm={async () => { await publishOffer(tokenOrThrow(), orgId, o.id, expiresAt); show("Oferta publicada", "success"); navigate(`${base}/ofertas/${o.id}`); }} />
      )}
    </>
  );
}

function OfferPreview({ o, orgName, identityVerified }: { o: OrgOffer; orgName: string; identityVerified: boolean }) {
  return (
    <section aria-label="Vista previa para la cuidadora" className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-dashed border-[var(--color-navy-700)]/40 bg-[var(--color-bg)] p-4" data-testid="offer-preview">
      <p className="flex items-center gap-1.5 text-[length:var(--text-caption)] font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]"><Eye size={14} aria-hidden /> Vista de la cuidadora</p>
      <div>
        <p className="font-display text-[1.35rem] leading-tight text-[var(--color-text-primary)]">{o.title}</p>
        <p className="flex items-center gap-1.5 text-[var(--color-text-secondary)]"><Building2 size={15} aria-hidden /> {orgName}</p>
      </div>
      <span className={`inline-flex w-fit items-center gap-1 rounded-[var(--radius-pill)] px-2.5 py-0.5 text-[length:var(--text-caption)] font-medium ${identityVerified ? "bg-[#EEF3FA] text-[var(--color-navy-800)]" : "bg-[var(--color-ivory-100)] text-[var(--color-text-secondary)]"}`}>
        {identityVerified ? <BadgeCheck size={13} aria-hidden /> : <Info size={13} aria-hidden />}{identityVerified ? "Identidad verificada por ETNARA" : "Sin identidad verificada: aún no se puede publicar"}
      </span>
      <div className="rounded-[var(--radius-md)] bg-[var(--color-surface)] p-3">
        <p className="font-display text-[1.5rem] leading-tight text-[var(--color-navy-900)]" data-testid="preview-pay">{payLabel(o)}</p>
        {estimateLabel(o) && <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{estimateLabel(o)}</p>}
        <p className="mt-2 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{REMUNERATION_NOTICE}</p>
      </div>
      <Meta icon={CalendarClock}>{formatShift(o.startsAt, o.endsAt)}</Meta>
      <Meta icon={MapPin}>{o.municipality} · {CARE_SETTING_LABELS[o.careSetting] ?? o.careSetting}</Meta>
      <Meta icon={Briefcase}>{o.role}</Meta>
      <Meta icon={Users}>{o.seats === 1 ? "1 plaza" : `${o.seats} plazas`}</Meta>
      {o.requiredCredentialCodes.length > 0 && (
        <div><p className="text-[length:var(--text-small)] font-medium text-[var(--color-text-primary)]">La organización pide</p>
          <ul className="mt-1 flex flex-col gap-1">{o.requiredCredentialCodes.map((c) => <li key={c} data-code={c} className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">· {requirementLabel(c)}</li>)}</ul></div>
      )}
      {o.description && <p className="whitespace-pre-line text-[var(--color-text-primary)]">{o.description}</p>}
      <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Solo se muestra el municipio. ETNARA no comparte direcciones en las ofertas.</p>
    </section>
  );
}

// ------------------------------------------------------------------------------------------------ A4 + A5 · detalle y solicitudes
export function NetworkAdminOfferPage() {
  const { base, orgId, identityVerified } = useScope();
  const { offerId = "" } = useParams();
  const { show } = useToast();
  const { load, reload } = useLoad(async (t) => {
    const { offer, capabilities } = await getOrgOfferFull(t, orgId, offerId);
    const applications = offer.status === "DRAFT" ? [] : await listOfferApplications(t, orgId, offerId);
    return { offer, applications, capabilities };
  }, `${orgId}|${offerId}`);
  const [dialog, setDialog] = useState<null | "close" | "resume" | "pause">(null);
  const [historyVersion, setHistoryVersion] = useState(0);
  if (load.state === "loading") return <Spinner />;
  if (load.state === "error") {
    const gone = (load.error as { code?: string })?.code === "NETWORK_OFFER_NOT_FOUND" || (load.error as { code?: string })?.code === "INVALID_ID";
    return <>
      <Back to={base} label="Ofertas de trabajo" />
      {gone ? <NotInThisOrganization what="oferta" /> : <ErrorBox error={load.error} onRetry={() => void reload()} />}
    </>;
  }
  const { offer: o, applications, capabilities: caps } = load.data;
  const a = offerActions(o, identityVerified, caps);
  // Aviso orientativo: el reloj del dispositivo no decide nada (regla de N3); el servidor solo bloquea con plazos abiertos
  // y el botón sigue disponible, así que una selección ya vencida que la tarea aún no procesó no impide intentarlo.
  const liveSelections = applications.filter((x) => x.status === "SELECTED").length;
  return (
    <>
      <Back to={base} label="Ofertas de trabajo" />
      <PageHeader title={o.title} description={`${o.municipality} · ${formatShift(o.startsAt, o.endsAt)}`} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)] lg:items-start">
        <div className="flex flex-col gap-4 lg:col-start-1 lg:row-start-1">
          <Card className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><OfferStatusChip o={o} />{o.expiresAt && o.status === "PUBLISHED" && <span className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Recibe solicitudes hasta {formatMoment(o.expiresAt)}</span>}</div>
            {o.status === "PAUSED" && o.pausedReason && (
              <p role="status" className="flex items-start gap-2 rounded-[var(--radius-md)] bg-[var(--color-warning-100)] px-3 py-2.5 text-[length:var(--text-small)] text-[var(--color-text-primary)]" data-testid="paused-reason">
                <PauseCircle size={16} aria-hidden className="mt-0.5 shrink-0 text-[var(--color-warning-700)]" />{PAUSED_REASON_LABELS[o.pausedReason]} Mientras esté en pausa no se puede seleccionar, ver contactos ni confirmar contrataciones.
              </p>
            )}
            {o.status === "CLOSED" && <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Cerrada el {formatMoment(o.closedAt)}. Las solicitudes abiertas terminaron y cada cuidadora recibió aviso.</p>}
            {o.status === "EXPIRED" && <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Venció: ya no recibe solicitudes. Las aceptadas siguen esperando tu confirmación.</p>}
            {o.status === "FILLED" && <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Todas las plazas están contratadas.</p>}
            <p className="font-display text-[1.5rem] leading-tight text-[var(--color-navy-900)]">{payLabel(o)}</p>
            {estimateLabel(o) && <p className="-mt-2 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{estimateLabel(o)}</p>}
            <div className="grid gap-1.5 sm:grid-cols-2">
              <Meta icon={Briefcase}>{o.role} · {CARE_SETTING_LABELS[o.careSetting] ?? o.careSetting}</Meta>
              <Meta icon={Users}>{o.seats} {o.seats === 1 ? "plaza" : "plazas"} · {o.seatsTaken} ocupadas · {o.hired} contratadas</Meta>
            </div>
            {o.requiredCredentialCodes.length > 0 && <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Pide: {o.requiredCredentialCodes.map(requirementLabel).join(" · ")}</p>}
          </Card>
        </div>
        <Card className="flex flex-col gap-2 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1" data-testid="offer-actions">
          <h2 className="font-display text-[1.1rem] text-[var(--color-text-primary)]">Acciones</h2>
          {a.edit && <Link to={`${base}/ofertas/${o.id}/editar`} className="block"><Button fullWidth variant="secondary" data-testid="edit-offer">Editar borrador</Button></Link>}
          {o.status === "DRAFT" && <Link to={`${base}/ofertas/${o.id}/publicar`} className="block"><Button fullWidth icon={<Eye size={18} />} data-testid="preview-offer">Vista previa y publicar</Button></Link>}
          {a.publishBlockedByIdentity && <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Publicar requiere la identidad verificada por ETNARA.</p>}
          {a.resume && <Button fullWidth onClick={() => setDialog("resume")} data-testid="resume-offer">Reanudar</Button>}
          {a.pause && <Button fullWidth variant="secondary" icon={<PauseCircle size={18} />} onClick={() => setDialog("pause")} data-testid="pause-offer">Pausar</Button>}
          {a.pause && liveSelections > 0 && <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="pause-blocked">Con {liveSelections === 1 ? "una cuidadora seleccionada esperando" : `${liveSelections} cuidadoras seleccionadas esperando`} para responder, no podrás pausar mientras su plazo siga abierto.</p>}
          <Link to={`${base}/nueva?duplicar=${o.id}`} className="block"><Button fullWidth variant="secondary" icon={<Copy size={18} />} data-testid="duplicate-offer">Duplicar como borrador</Button></Link>
          {a.close && <Button fullWidth variant="ghost" onClick={() => setDialog("close")} data-testid="close-offer">Cerrar oferta</Button>}
          {!a.edit && o.status !== "DRAFT" && <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Una oferta publicada no se edita: ciérrala y duplícala para cambiarla.</p>}
        </Card>
        {a.applications && <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-2"><ApplicationsList offer={o} applications={applications} />
          {caps.decisions && <OrgDecisionsCard offerId={o.id} version={historyVersion} />}</div>}
      </div>
      {dialog === "close" && (
        <Confirm title="Cerrar oferta" danger confirmLabel="Cerrar oferta" onClose={() => setDialog(null)}
          text={o.status === "DRAFT" ? "El borrador dejará de estar disponible." : <>Dejará de recibir solicitudes y <strong>terminarán todas las solicitudes abiertas</strong>, también las que ya aceptaron. Cada cuidadora recibirá un aviso. Las contrataciones confirmadas no cambian.{o.status === "PAUSED" && (o.pausedReason === "REPORTS" || o.pausedReason === "CENTRAL") && <> Como ETNARA la está revisando, quedará <strong>cerrada por ETNARA</strong>: ya no podrás ver el contacto de sus contrataciones.</>}</>}
          onConfirm={async () => { await closeOffer(tokenOrThrow(), orgId, o.id); show("Oferta cerrada", "success"); await reload(true); }} />
      )}
      {dialog === "resume" && (
        <Confirm title="Reanudar oferta" confirmLabel="Reanudar" onClose={() => setDialog(null)}
          text={o.pausedReason === "ORGANIZATION"
            ? <>Volverá a estar publicada si sigue vigente, tu organización está activa con la identidad vigente, no superas el máximo de ofertas activas y no alcanzó el umbral de reportes. <strong>Ningún plazo se amplía.</strong> Avisaremos a las cuidadoras que tienen una solicitud abierta o aceptada.</>
            : "Volverá a estar publicada si ETNARA confirma que tu organización está activa, con la identidad vigente y sin reportes pendientes."}
          onConfirm={async () => {
            const r = await resumeOffer(tokenOrThrow(), orgId, o.id);
            show(r.status === "PAUSED" ? "No se publicó: alcanzó el umbral de reportes y ETNARA la está revisando." : "Oferta reanudada", r.status === "PAUSED" ? "info" : "success");
            setHistoryVersion((v) => v + 1); await reload(true);
          }} />
      )}
      {dialog === "pause" && <PauseDialog offer={o} onClose={() => setDialog(null)} onDone={async () => { show("Oferta en pausa", "success"); setHistoryVersion((v) => v + 1); await reload(true); }} />}
    </>
  );
}

// 219: la foto de perfil solo existe si la cuidadora la compartió en ESTA solicitud y sigue activa; si no, iniciales.
const PHOTO_STATUSES = ["SUBMITTED", "SHORTLISTED", "SELECTED", "ACCEPTED"];
function ApplicationAvatar({ orgId, a, name, size }: { orgId: string; a: Pick<OrgApplication, "id" | "status">; name: string; size: number }) {
  const active = PHOTO_STATUSES.includes(a.status);
  const url = usePhotoUrl(active ? (t) => getNetworkApplicationPhoto(t, orgId, a.id) : null, active ? `${a.id}-${a.status}` : null);
  return <Avatar name={name} size={size} src={url} />;
}

function ApplicationsList({ offer, applications }: { offer: OrgOffer; applications: OrgApplication[] }) {
  const { base, orgId } = useScope();
  if (applications.length === 0) {
    return <StateBox icon={<Users size={22} />} title="Todavía no hay solicitudes" text={offer.status === "PUBLISHED" ? "Te avisaremos cuando llegue la primera." : undefined} />;
  }
  return (
    <section aria-label="Solicitudes" className="flex flex-col gap-4" data-testid="applications">
      {APPLICATION_GROUPS.map((g) => {
        const items = applications.filter((x) => (g.statuses as readonly string[]).includes(x.status));
        if (items.length === 0) return null;
        return (
          <div key={g.id} className="flex flex-col gap-2">
            <h2 className="font-display text-[1.1rem] text-[var(--color-text-primary)]">{g.label} <span className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">({items.length})</span></h2>
            <ul className="grid gap-2 md:grid-cols-2">
              {items.map((x) => {
                const st = orgApplicationLabel(x.status);
                return (
                  <li key={x.id}>
                    <Link to={`${base}/ofertas/${offer.id}/solicitudes/${x.id}`} className="flex min-h-11 flex-col gap-1.5 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3" data-testid="application-row">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          {profileVisible(x.status) && <ApplicationAvatar orgId={orgId} a={x} name={x.displayName ?? "Sin nombre"} size={36} />}
                          <p className="font-medium text-[var(--color-text-primary)]">{profileVisible(x.status) ? (x.displayName ?? "Sin nombre") : "Perfil no disponible"}</p>
                        </div>
                        <Chip tone={st.tone} testId="org-application-status">{st.label}</Chip>
                      </div>
                      {profileVisible(x.status) && <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{[x.headlineRole, x.residenceMunicipality, x.experienceBand ? EXPERIENCE_LABELS[x.experienceBand] ?? null : null].filter(Boolean).join(" · ")}</p>}
                      {x.status === "SELECTED" && x.acceptanceDeadline && <p className="text-[length:var(--text-small)] text-[var(--color-text-primary)]">Tiene hasta el {formatMoment(x.acceptanceDeadline)} para responder.</p>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

// ------------------------------------------------------------------------------------------------ A6–A9 · solicitud
export function NetworkAdminApplicationPage() {
  const { base, orgId } = useScope();
  const { offerId = "", applicationId = "" } = useParams();
  const { load, reload } = useLoad(async (t) => {
    const [full, applications] = await Promise.all([getOrgOfferFull(t, orgId, offerId), listOfferApplications(t, orgId, offerId)]);
    return { offer: full.offer, capabilities: full.capabilities, application: applications.find((x) => x.id === applicationId) ?? null };
  }, `${orgId}|${offerId}|${applicationId}`);
  // Tras una decisión el detalle se vuelve a montar con el estado nuevo: el foco va a ese estado (no se pierde en la página).
  const [changed, setChanged] = useState(false);
  return (
    <>
      <Back to={`${base}/ofertas/${offerId}`} label="Volver a la oferta" />
      {load.state === "loading" ? <Spinner /> : load.state === "error"
        ? (["NETWORK_OFFER_NOT_FOUND", "INVALID_ID"].includes((load.error as { code?: string })?.code ?? "") ? <NotInThisOrganization what="solicitud" /> : <ErrorBox error={load.error} onRetry={() => void reload()} />)
        : !load.data.application ? <NotInThisOrganization what="solicitud" />
        : <ApplicationDetail key={load.data.application.status} offer={load.data.offer} a={load.data.application} caps={load.data.capabilities} focusStatus={changed}
            onChanged={async () => { await reload(true); setChanged(true); }} />}
    </>
  );
}

function ApplicationDetail({ offer, a, caps = NO_ORG_CAPABILITIES, focusStatus = false, onChanged }: { offer: OrgOffer; a: OrgApplication; caps?: OrgCapabilities; focusStatus?: boolean; onChanged: () => Promise<void> }) {
  const statusRef = useRef<HTMLDivElement>(null);
  // Después de que el diálogo se cierre (devuelve el foco a un botón que ya no existe).
  useEffect(() => { if (!focusStatus) return; const t = setTimeout(() => statusRef.current?.focus(), 80); return () => clearTimeout(t); }, [focusStatus]);
  const { orgId, careKnownOff } = useScope();
  const { show } = useToast();
  const { identityVerified } = useScope();
  const act = applicationActions(a, offer, identityVerified);
  const st = orgApplicationLabel(a.status);
  const mode = hireModeOf(a);
  const [dialog, setDialog] = useState<null | "select" | "reject" | "hire" | "release">(null);
  // N5C (D3): liberar una aceptada en cualquier estado de la oferta; nunca una contratación confirmada.
  const canRelease = caps.release && a.status === "ACCEPTED";
  const [modeChanged, setModeChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const visible = profileVisible(a.status);

  async function shortlist() {
    setBusy(true); setProblem(null);
    try { await decideApplication(tokenOrThrow(), orgId, a.id, "SHORTLIST"); show("Preseleccionada", "success"); await onChanged(); }
    catch (e) { setProblem(networkAdminErrorMessage(e)); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title={visible ? (a.displayName ?? "Sin nombre") : "Perfil no disponible"} description={offer.title} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)] lg:items-start">
        <div className="flex flex-col gap-4 lg:col-start-1 lg:row-start-1">
          <Card className="flex flex-col gap-3" data-testid="application-profile">
            {visible && (
              <div className="flex items-center gap-3" data-testid="application-photo">
                <ApplicationAvatar orgId={orgId} a={a} name={a.displayName ?? "Sin nombre"} size={64} />
                <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">La foto solo aparece si la cuidadora decidió compartirla en esta solicitud; puede retirarla cuando quiera. No la uses para decidir.</p>
              </div>
            )}
            <div ref={statusRef} tabIndex={-1} className="w-fit rounded-[var(--radius-pill)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-navy-700)]" data-testid="org-application-status-focus">
              <Chip tone={st.tone} testId="org-application-status">{st.label}</Chip>
            </div>
            {a.status === "SELECTED" && (
              <p className="rounded-[var(--radius-md)] bg-[var(--color-ivory-100)] px-3 py-2.5 text-[length:var(--text-small)] text-[var(--color-text-primary)]" data-testid="selected-note">
                La seleccionaste: <strong>todavía no es una contratación</strong>. Tiene hasta el {formatMoment(a.acceptanceDeadline)} (hora de Puerto Rico) para aceptar o rechazar; el plazo lo controla ETNARA.
              </p>
            )}
            {a.status === "ACCEPTED" && (
              <p className="rounded-[var(--radius-md)] bg-[var(--color-ivory-100)] px-3 py-2.5 text-[length:var(--text-small)] text-[var(--color-text-primary)]" data-testid="accepted-note">
                {mode === "IN_ETNARA" ? "Aceptó y dio su consentimiento para unirse a tu equipo en ETNARA Care cuando confirmes la contratación." : "Aceptó. Tu organización no la incorpora en ETNARA Care: la relación laboral se gestiona fuera de ETNARA."}
              </p>
            )}
            {a.status === "HIRED" && <p className="text-[length:var(--text-small)] text-[var(--color-success-700)]"><CheckCircle2 size={15} aria-hidden className="mr-1 inline" />{mode === "IN_ETNARA" ? "Contratación confirmada: ya forma parte de tu equipo en ETNARA Care." : "Contratación confirmada fuera de ETNARA."} {formatMoment(a.hiredAt)}</p>}
            {visible ? (
              <>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {a.headlineRole && <Meta icon={Briefcase}>{a.headlineRole}</Meta>}
                  {a.residenceMunicipality && <Meta icon={MapPin}>Vive en {a.residenceMunicipality}</Meta>}
                  {a.experienceBand && <Meta icon={CalendarClock}>Experiencia: {EXPERIENCE_LABELS[a.experienceBand] ?? a.experienceBand}</Meta>}
                  {a.languages && a.languages.length > 0 && <Meta icon={Info}>Idiomas: {a.languages.map((l) => (l === "es" ? "español" : l === "en" ? "inglés" : l)).join(", ")}</Meta>}
                </div>
                {a.bio && <p className="whitespace-pre-line text-[var(--color-text-primary)]">{a.bio}</p>}
                <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Solo ves su perfil profesional. ETNARA nunca muestra el teléfono ni el correo de su cuenta, ni su dirección.</p>
              </>
            ) : <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="profile-hidden">La solicitud terminó: el perfil ya no está disponible.</p>}
          </Card>
        </div>
        <Card className="flex flex-col gap-2 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1" data-testid="application-actions">
          <h2 className="font-display text-[1.1rem] text-[var(--color-text-primary)]">Decisión</h2>
          {act.shortlist && <Button fullWidth variant="secondary" loading={busy} onClick={() => void shortlist()} data-testid="shortlist">Preseleccionar</Button>}
          {act.select && <Button fullWidth onClick={() => setDialog("select")} data-testid="select">Seleccionar</Button>}
          {act.selectBlockedFull && <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="seats-full">No quedan plazas libres: no se puede seleccionar a nadie más.</p>}
          {(a.status === "SUBMITTED" || a.status === "SHORTLISTED") && offer.status !== "PUBLISHED" && <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Solo se selecciona con la oferta publicada.</p>}
          {act.hire && !modeChanged && (hireModeConflictLikely(a, careKnownOff)
            ? <ModeChangedPanel offer={offer} likely />
            : <Button fullWidth onClick={() => setDialog("hire")} data-testid="hire">Confirmar contratación</Button>)}
          {modeChanged && <ModeChangedPanel offer={offer} />}
          {a.status === "ACCEPTED" && offer.status === "PAUSED" && <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">La oferta está en pausa: no se puede confirmar la contratación mientras siga en pausa. Revisa el motivo en la oferta.</p>}
          {act.blockedByIdentity && <p className="text-[length:var(--text-small)] text-[var(--color-text-primary)]" data-testid="identity-blocks">La identidad verificada de tu organización no está vigente: hasta que ETNARA la renueve no puedes seleccionar, ver contactos o credenciales ni confirmar contrataciones.</p>}
          {canRelease && <Button fullWidth variant="ghost" onClick={() => setDialog("release")} data-testid="release">Liberar la solicitud</Button>}
          {act.reject && <Button fullWidth variant="ghost" onClick={() => setDialog("reject")} data-testid="reject">{a.status === "SELECTED" ? "Retirar la selección" : "Rechazar"}</Button>}
          {!act.shortlist && !act.select && !act.reject && !act.hire && !canRelease && !modeChanged && !act.blockedByIdentity && !(a.status === "ACCEPTED" && offer.status === "PAUSED") && <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">No hay decisiones pendientes en esta solicitud.</p>}
          <InlineError>{problem}</InlineError>
        </Card>
        {(a.credentialsIncluded > 0 || act.contact) && (
          <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-2">
            {a.credentialsIncluded > 0 && <CredentialsCard a={a} allowed={act.credentials} />}
            {act.contact && <ContactCard a={a} />}
          </div>
        )}
      </div>
      {dialog === "release" && <ReleaseDialog a={a} onClose={() => setDialog(null)} onDone={async () => { show("Solicitud liberada: la plaza quedó libre", "success"); await onChanged(); }} />}
      {dialog === "select" && (
        <Confirm title="Seleccionar" confirmLabel="Seleccionar" onClose={() => setDialog(null)}
          text={<>Le avisaremos y tendrá <strong>hasta 48 horas</strong> (o hasta el inicio del turno, si es antes) para aceptar o rechazar. Seleccionar <strong>no es contratar</strong>: la contratación la confirmas tú después de que acepte. Ocupa una plaza mientras espera.</>}
          onConfirm={async () => { await decideApplication(tokenOrThrow(), orgId, a.id, "SELECT"); show("Seleccionada: esperando su respuesta", "success"); await onChanged(); }} />
      )}
      {dialog === "reject" && (
        <Confirm title={a.status === "SELECTED" ? "Retirar la selección" : "Rechazar solicitud"} danger confirmLabel={a.status === "SELECTED" ? "Retirar la selección" : "Rechazar"} onClose={() => setDialog(null)}
          text="La solicitud termina y la cuidadora recibe un aviso de que no fue seleccionada. Su perfil dejará de estar visible. No se puede deshacer."
          onConfirm={async () => { await decideApplication(tokenOrThrow(), orgId, a.id, "REJECT"); show("Solicitud rechazada", "success"); await onChanged(); }} />
      )}
      {dialog === "hire" && (
        <Confirm title="Confirmar contratación" confirmLabel="Confirmar contratación" onClose={() => setDialog(null)}
          text={mode === "IN_ETNARA"
            ? <>Se unirá a tu equipo en ETNARA Care con el consentimiento que dio al aceptar, y podrás asignarle turnos con el flujo de siempre.</>
            : <>La contratación queda <strong>confirmada fuera de ETNARA</strong>: ETNARA no gestiona esa relación laboral ni la incorpora a tu organización. {a.contactShared ? "Podrás ver el contacto que compartió durante 30 días." : "No compartió contacto."}</>}
          onConfirm={async () => {
            try { await confirmHire(tokenOrThrow(), orgId, a.id); show("Contratación confirmada", "success"); await onChanged(); }
            catch (e) { if ((e as { code?: string })?.code === "NETWORK_HIRE_MODE_CHANGED") { setModeChanged(true); return; } throw e; }
          }} />
      )}
    </>
  );
}

/**
 * A8 · NETWORK_HIRE_MODE_CHANGED: aceptó UNIRSE (dentro de ETNARA) y la organización ya no tiene Care. N1 no adivina:
 * no se convierte en contratación externa, no se toca ningún consentimiento y no se incorpora a nadie.
 */
function ModeChangedPanel({ offer, likely = false }: { offer: OrgOffer; likely?: boolean }) {
  const { base } = useScope();
  return (
    <div role="status" className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--color-warning-700)]/40 bg-[var(--color-warning-100)] p-3 text-[length:var(--text-small)] text-[var(--color-text-primary)]" data-testid="mode-changed">
      <p className="font-medium"><AlertTriangle size={15} aria-hidden className="mr-1 inline text-[var(--color-warning-700)]" />{likely ? "No se puede confirmar ahora" : "ETNARA no pudo confirmar la contratación"}</p>
      <p>Aceptó <strong>unirse a tu equipo en ETNARA Care</strong>, pero tu organización ya no tiene ETNARA Care activo. ETNARA no cambia su consentimiento ni la incorpora de otra forma.</p>
      <p className="font-medium">Qué puedes hacer:</p>
      <ol className="ml-4 list-decimal space-y-1">
        <li>Pedir a ETNARA que revise los productos de tu organización. Si vuelve a tener Care, podrás confirmar aquí mismo.</li>
        {/* Cerrar solo se ofrece si el estado de la oferta lo permite (una vencida ya no se puede cerrar). */}
        {offerActions(offer, true).close && <li>Cerrar la oferta desde <Link to={`${base}/ofertas/${offer.id}`} className="font-medium text-[var(--color-navy-800)] underline underline-offset-2">la oferta</Link>: terminarán todas sus solicitudes abiertas y cada cuidadora recibirá aviso.</li>}
        <li>No hacer nada: la solicitud se cerrará sola 7 días después del turno, y ella puede retirarla antes.</li>
      </ol>
    </div>
  );
}

function CredentialsCard({ a, allowed }: { a: OrgApplication; allowed: boolean }) {
  const { orgId } = useScope();
  const [items, setItems] = useState<OrgCredential[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // Se piden solo al pulsar y viven en memoria mientras la pantalla está abierta.
  async function open() {
    setLoading(true); setProblem(null);
    try { setItems(await getApplicationCredentials(tokenOrThrow(), orgId, a.id)); } catch (e) { setProblem(networkAdminErrorMessage(e)); } finally { setLoading(false); }
  }
  return (
    <Card className="flex flex-col gap-3" data-testid="credentials-card">
      <h2 className="font-display text-[1.1rem] text-[var(--color-text-primary)]">Credenciales que autorizó ver ({a.credentialsIncluded})</h2>
      {!allowed ? <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="credentials-blocked">No están disponibles ahora: la solicitud terminó, la oferta está en pausa o cerrada, o la identidad de tu organización no está vigente.</p>
        : items === null ? <Button variant="secondary" fullWidth loading={loading} onClick={() => void open()} data-testid="show-credentials">Ver credenciales</Button>
        : items.length === 0 ? <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Ya no hay credenciales disponibles: puede que las haya retirado.</p>
        : <ul className="flex flex-col divide-y divide-[var(--color-border)]">
            {items.map((c, i) => (
              <li key={`${c.credentialTypeCode}-${i}`} className="flex flex-col gap-0.5 py-2" data-code={c.credentialTypeCode}>
                <p className="font-medium text-[var(--color-text-primary)]">{requirementLabel(c.credentialTypeCode)}</p>
                <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{[c.issuingEntityName, c.expiresAt ? `vence el ${c.expiresAt.split("-").reverse().join("/")}` : "sin vencimiento", c.status === "expired" ? "vencida" : null].filter(Boolean).join(" · ")}</p>
                {c.verifiedByOrganization ? <p className="text-[length:var(--text-small)] text-[var(--color-navy-800)]"><BadgeCheck size={14} aria-hidden className="mr-1 inline" />Verificada por tu organización</p>
                  : <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Declarada por la cuidadora; tu organización no la ha verificado.</p>}
              </li>
            ))}
          </ul>}
      <InlineError>{problem}</InlineError>
    </Card>
  );
}

function ContactCard({ a }: { a: OrgApplication }) {
  const { orgId } = useScope();
  const [contact, setContact] = useState<{ phone: string | null; email: string | null } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  async function open() {
    setLoading(true); setProblem(null);
    try { setContact(await getApplicationContact(tokenOrThrow(), orgId, a.id)); } catch (e) { setProblem(networkAdminErrorMessage(e)); } finally { setLoading(false); }
  }
  return (
    <Card className="flex flex-col gap-3" data-testid="contact-card">
      <h2 className="font-display text-[1.1rem] text-[var(--color-text-primary)]">Contacto que compartió</h2>
      <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Solo lo que ella decidió compartir al aceptar, para coordinar el turno. {a.status === "HIRED" ? "Se puede ver durante los 30 días siguientes a la contratación." : ""}</p>
      {contact === null ? <Button variant="secondary" fullWidth loading={loading} onClick={() => void open()} icon={<Phone size={18} />} data-testid="show-contact">Ver contacto</Button>
        : <dl className="grid gap-1 text-[var(--color-text-primary)]" data-testid="contact">
            {contact.phone && <><dt className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Teléfono</dt><dd>{contact.phone}</dd></>}
            {contact.email && <><dt className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Correo</dt><dd>{contact.email}</dd></>}
          </dl>}
      <InlineError>{problem}</InlineError>
    </Card>
  );
}

/**
 * Una oferta o solicitud que la organización ACTIVA no tiene: el servidor no devuelve nada de otra organización. Con
 * varias organizaciones se ofrece cambiar; nunca se busca ni se muestra en otra organización por cuenta propia.
 */
function NotInThisOrganization({ what, fromNotice = false }: { what: "oferta" | "solicitud"; fromNotice?: boolean }) {
  const { organizations } = useAuth();
  const { orgName } = useScope();
  const many = organizations.length > 1;
  return (
    <div data-testid="not-in-organization">
      <StateBox icon={<XCircle size={22} />} title={what === "oferta" ? `No encontramos esta oferta en ${orgName}` : `No encontramos esta solicitud en ${orgName}`}
        text={<>
          {many ? "Puede ser de otra de tus organizaciones: cambia de organización para buscarla. Cada organización solo ve sus propias ofertas y sus solicitudes." : "Puede que el enlace no sea válido."}
          {fromNotice && " Desde un aviso se busca entre las 200 ofertas más recientes de la organización."}
        </>}
        action={many ? <Link to="/select-organization" className="block"><Button fullWidth variant="secondary">Cambiar de organización</Button></Link> : undefined} />
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ A10 · desde un aviso
/**
 * Un aviso trae solo el id de la solicitud. N1 no tiene una ruta para leerla sin su oferta: se busca entre las ofertas
 * de la organización activa. Si no aparece, puede ser de otra organización: se ofrece cambiar de organización.
 */
export function NetworkAdminApplicationFromNoticePage() {
  const { base, orgId } = useScope();
  const { applicationId = "" } = useParams();
  const { load, reload } = useLoad(async (t) => {
    const offers = await listOrgOffers(t, orgId);
    // Primero las ofertas con solicitudes abiertas o contratadas; de 3 en 3; se para al encontrarla. Nada se guarda.
    const queue = offers.filter((x) => x.status !== "DRAFT").sort((x, y) => (y.applicationsOpen + y.hired) - (x.applicationsOpen + x.hired));
    for (let i = 0; i < queue.length; i += 3) {
      const batch = queue.slice(i, i + 3);
      const found = await Promise.all(batch.map(async (o) => ((await listOfferApplications(t, orgId, o.id)).some((x) => x.id === applicationId) ? o.id : null)));
      const hit = found.find(Boolean);
      if (hit) return hit;
    }
    return null;
  }, `${orgId}|${applicationId}`);
  if (load.state === "loading") return <Spinner />;
  if (load.state === "error") return <ErrorBox error={load.error} onRetry={() => void reload()} />;
  if (load.data) return <Navigate to={`${base}/ofertas/${load.data}/solicitudes/${applicationId}`} replace />;
  return (
    <>
      <Back to={base} label="Ofertas de trabajo" />
      <NotInThisOrganization what="solicitud" fromNotice />
    </>
  );
}
