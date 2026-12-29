import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  AlarmClock, AlertCircle, BellRing, Building2, ChevronRight, Download, Eye, FileText, History, Lock, Plus, RefreshCw, Share2,
  ShieldCheck, ShieldOff, Trash2, Upload, Wallet as WalletIcon, X,
} from "lucide-react";
import { Button, Input, Modal, Select, useToast } from "@/components/ui";
import { getToken } from "@/auth/token";
import { listMyNotifications, markNotificationRead, walletNotificationText, type NotificationItem } from "@/api/notifications";
import {
  WALLET_ACCEPT, activeGrants, addableTypes, canUpload, createCredential, createGrant, deleteCredential, currentFile, daysUntil, formatBytes, formatDateTime,
  formatDay, getAccessLog, getFileViewUrl, getGrants, getMyVerifications, getWallet, grantsByOrganization, invalidationLabel, isNotAvailable,
  listCredentialTypes, nextExpiring, precheckFile, rejectionLabel, revokeGrant, revokeOrganization, roleLabel, scopeLabel, shareReady,
  todayInPuertoRico, updateCredential, uploadCredentialFile, validityOf, verificationsFor, walletCounts, walletErrorMessage,
  type AccessLogEntry, type CredentialType, type GrantScope, type MyVerifications, type Wallet, type WalletCredential, type WalletGrants,
} from "@/api/wallet";
import { safeHttpsUrl } from "@/features/professional/LegalLinks";
import { PrivacyNote, ProfessionalCard } from "@/features/professional/ProfessionalUi";
import {
  BackLink, CounterTile, CredentialIcon, InlineError, ListCard, PageTitle, RetryState, StateCard, ValidityBadge, VerificationNotice, VerifiedChip,
} from "@/features/wallet/WalletUi";
import { RequireProfile } from "./ProfessionalPages";

/**
 * PR 5 · Wallet de la cuidadora (pantallas 1–11) dentro del Perfil Profesional, pestaña «Cartera».
 * Rutas: /profesional/cartera (Mi cartera · vacía · «Muy pronto»), /nueva, /avisos, /compartido, /historial,
 * /credencial/:id, /credencial/:id/actualizar, /credencial/:id/ver/:fileId y /credencial/:id/compartir.
 *
 * Reglas (aprobación del 8-dic, 15:27): la cartera es de la cuidadora y privada; ninguna organización ve nada sin un
 * consentimiento vigente; retirar un acceso es inmediato y no hay «Deshacer» (volver a compartir exige un
 * consentimiento nuevo); «Vigente» y «Verificada por <organización>» se muestran por separado; Ley 300 y antecedentes
 * siguen deshabilitados. Con CAREGIVER_WALLET apagado se ve «Muy pronto», pero retirar accesos sigue disponible.
 */

const tokenOrThrow = () => { const t = getToken(); if (!t) throw { status: 401 }; return t; };

interface WalletData {
  wallet: Wallet | null;
  grants: WalletGrants | null;
  verifications: MyVerifications | null;
  notAvailable: boolean;
  failed: boolean;
  loading: boolean;
  reload: () => Promise<void>;
}
const WalletContext = createContext<WalletData | null>(null);
function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet fuera de WalletLayout");
  return ctx;
}

function Spinner() {
  return <div className="flex min-h-[30vh] items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--color-navy-800)] border-t-transparent" role="status" aria-label="Cargando" /></div>;
}

/** Carga la cartera, los accesos y las verificaciones una vez para todas las pantallas de la Wallet. */
export function WalletLayout() {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [grants, setGrants] = useState<WalletGrants | null>(null);
  const [verifications, setVerifications] = useState<MyVerifications | null>(null);
  const [notAvailable, setNotAvailable] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setFailed(false);
    let token: string;
    try { token = tokenOrThrow(); } catch { setFailed(true); setLoading(false); return; }
    // Los accesos se consultan siempre: retirar uno funciona aunque la cartera esté apagada.
    const grantsP = getGrants(token).then(setGrants).catch(() => setGrants(null));
    try {
      const w = await getWallet(token);
      setWallet(w); setNotAvailable(false);
      await Promise.all([grantsP, getMyVerifications(token).then(setVerifications).catch(() => setVerifications(null))]);
    } catch (e) {
      if (isNotAvailable(e)) { setNotAvailable(true); setWallet(null); await grantsP; } else setFailed(true);
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const value: WalletData = { wallet, grants, verifications, notAvailable, failed, loading, reload };
  return (
    <RequireProfile>
      <WalletContext.Provider value={value}>
        {loading ? <Spinner /> : failed ? <RetryState onRetry={() => { setLoading(true); void reload(); }} /> : <Outlet />}
      </WalletContext.Provider>
    </RequireProfile>
  );
}

/** Pantallas que necesitan la cartera encendida: con el interruptor apagado vuelven a «Muy pronto». */
function RequireWallet({ children }: { children: ReactNode }) {
  const { wallet, notAvailable } = useWallet();
  if (notAvailable || !wallet) return <Navigate to="/profesional/cartera" replace />;
  return <>{children}</>;
}

function useCredential(): WalletCredential | null {
  const { id } = useParams();
  const { wallet } = useWallet();
  return wallet?.credentials.find((c) => c.id === id) ?? null;
}

// ------------------------------------------------------------------------------------------------ 1 · 2 · 11
/** /profesional/cartera — Mi cartera, cartera vacía o «Muy pronto». */
export function WalletHomePage() {
  const { wallet, notAvailable, grants, verifications } = useWallet();
  const location = useLocation();
  const navigate = useNavigate();
  const saved = (location.state as { saved?: { expiresAt: string | null } } | null)?.saved;
  const shared = activeGrants(grants);

  if (notAvailable || !wallet) {
    return (
      <>
        <PageTitle title="Mi cartera" />
        <StateCard kind="soon" title="Muy pronto" text="La cartera de credenciales todavía no está disponible. Te avisaremos cuando puedas usarla." />
        {shared.length > 0 && (
          <ProfessionalCard title="Accesos que diste" description="Puedes retirar en cualquier momento el acceso que diste a una organización.">
            <Link to="/profesional/cartera/compartido"><Button fullWidth variant="secondary" icon={<ShieldOff size={18} />}>Revisar o retirar accesos</Button></Link>
          </ProfessionalCard>
        )}
        <PrivacyNote />
      </>
    );
  }

  const { credentials, quota } = wallet;
  if (credentials.length === 0) {
    return (
      <>
        <section className="flex flex-col items-center px-2 pt-6 text-center" data-testid="wallet-empty">
          <span className="flex h-20 w-20 items-center justify-center rounded-[var(--radius-lg)] bg-[var(--color-ivory-100)] text-[var(--color-navy-800)]"><WalletIcon size={36} aria-hidden /></span>
          <h1 className="mt-5 font-display text-[length:var(--text-h2)] text-[var(--color-text-primary)]">Tu cartera está vacía</h1>
          <p className="mt-2 text-[var(--color-text-secondary)]">Guarda aquí tus certificaciones, licencias e identificación. Te avisaremos antes de que venzan.</p>
        </section>
        <ul className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-[var(--color-text-primary)]">
          <li className="flex items-start gap-3"><ShieldCheck size={20} aria-hidden className="mt-0.5 shrink-0 text-[var(--color-success-700)]" /> Privada: nadie la ve sin tu permiso</li>
          <li className="flex items-start gap-3"><BellRing size={20} aria-hidden className="mt-0.5 shrink-0 text-[var(--color-navy-700)]" /> Avisos a 60, 30 y 7 días del vencimiento</li>
          <li className="flex items-start gap-3"><Share2 size={20} aria-hidden className="mt-0.5 shrink-0 text-[var(--color-navy-700)]" /> Compártela con tu agencia u hogar cuando quieras</li>
        </ul>
        <Button size="lg" fullWidth icon={<Plus size={20} />} onClick={() => navigate("/profesional/cartera/nueva")}>Añadir mi primera credencial</Button>
      </>
    );
  }

  const today = todayInPuertoRico();
  const counts = walletCounts(credentials, today);
  const soon = nextExpiring(credentials, today);
  const order = { expired: 0, expiring: 1, valid: 2, "no-expiry": 3 } as const;
  const sorted = [...credentials].sort((a, b) => order[validityOf(a, today)] - order[validityOf(b, today)] || a.type.name.localeCompare(b.type.name, "es"));
  const vItems = verifications?.items ?? [];
  return (
    <>
      <PageTitle title="Mi cartera" description={<>
        <p>Tus credenciales, en un solo lugar. Solo tú decides con quién las compartes.</p>
        <p className="mt-0.5 text-[length:var(--text-caption)] text-[var(--color-text-muted)]">{quota.credentials.used} de {quota.credentials.max} credenciales · {formatBytes(quota.storageBytes.used)} de {formatBytes(quota.storageBytes.max)}</p>
      </>} />
      {saved && (
        <StateCard kind="success" title="Credencial guardada"
          text={saved.expiresAt ? `Te avisaremos antes del ${formatDay(saved.expiresAt)}.` : "Ya está en tu cartera, privada."}
          action={<Button variant="secondary" fullWidth onClick={() => navigate(".", { replace: true, state: null })}>Entendido</Button>} />
      )}
      <div className="grid grid-cols-3 gap-2" data-testid="wallet-counters">
        <CounterTile value={counts.valid} label={counts.valid === 1 ? "Vigente" : "Vigentes"} tone="success" />
        <CounterTile value={counts.expiring} label="Por vencer" tone="warning" />
        <CounterTile value={counts.expired} label={counts.expired === 1 ? "Vencida" : "Vencidas"} tone="danger" />
      </div>
      {soon?.expiresAt && (
        <Link to={`/profesional/cartera/credencial/${soon.id}`} className="flex items-start gap-2 rounded-[var(--radius-md)] bg-[var(--color-warning-100)] px-3 py-3 text-[length:var(--text-small)] text-[var(--color-warning-700)]">
          <AlarmClock size={18} aria-hidden className="mt-0.5 shrink-0" />
          <span><strong>Tu {soon.type.name} vence en {daysUntil(soon.expiresAt, today)} días</strong> ({formatDay(soon.expiresAt)}). Sube la renovación para seguir al día.</span>
        </Link>
      )}
      <ListCard>
        {sorted.map((c) => {
          const v = verificationsFor(c.id, vItems);
          const v0 = validityOf(c, today);
          return (
            <li key={c.id} className="border-t border-[var(--color-border)] first:border-t-0">
              <Link to={`/profesional/cartera/credencial/${c.id}`} className="flex min-h-[72px] items-center gap-3 px-4 py-3" data-testid="wallet-row">
                <CredentialIcon code={c.type.code} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-[var(--color-text-primary)]">{c.type.name}</span>
                  <span className="block text-[length:var(--text-small)] text-[var(--color-text-secondary)]">
                    {[c.issuingEntityName, c.expiresAt ? `${v0 === "expired" ? "venció" : "vence"} ${formatDay(c.expiresAt)}` : "sin vencimiento"].filter(Boolean).join(" · ")}
                  </span>
                  {v.approved.length > 0 && <span className="mt-1 flex flex-wrap gap-1">{v.approved.map((x) => <VerifiedChip key={x.id} organizationName={x.organization.name} />)}</span>}
                </span>
                <ValidityBadge credential={c} />
              </Link>
            </li>
          );
        })}
      </ListCard>
      <div className="grid grid-cols-2 gap-2">
        <Link to="/profesional/cartera/compartido" className="flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[length:var(--text-small)] font-medium text-[var(--color-text-primary)]"><Building2 size={17} aria-hidden /> Con quién compartes</Link>
        <Link to="/profesional/cartera/historial" className="flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[length:var(--text-small)] font-medium text-[var(--color-text-primary)]"><History size={17} aria-hidden /> Historial de accesos</Link>
      </div>
      <Link to="/profesional/cartera/avisos" className="flex min-h-12 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-[length:var(--text-small)] font-medium text-[var(--color-text-primary)]"><BellRing size={17} aria-hidden /> <span className="flex-1">Avisos de la cartera</span><ChevronRight size={18} aria-hidden className="text-[var(--color-text-muted)]" /></Link>
      <div className="sticky bottom-[calc(96px+env(safe-area-inset-bottom))] flex justify-end">
        <Button size="lg" icon={<Plus size={20} />} onClick={() => navigate("/profesional/cartera/nueva")} className="shadow-[0_6px_20px_rgba(15,24,48,0.25)]"
          disabled={quota.credentials.used >= quota.credentials.max}>Añadir credencial</Button>
      </div>
      <PrivacyNote>Privada: ninguna organización ve tu cartera sin tu consentimiento.</PrivacyNote>
    </>
  );
}

// ------------------------------------------------------------------------------------------------ 3 · 4
function FilePicker({ file, onFile, problem }: { file: File | null; onFile: (f: File | null) => void; problem: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div>
      <input ref={input} type="file" accept={WALLET_ACCEPT} className="sr-only" aria-label="Tomar foto o elegir archivo" data-testid="wallet-file-input"
        onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
      {file ? (
        <div className={`flex items-center gap-3 rounded-[var(--radius-lg)] border bg-[var(--color-surface)] p-4 ${problem ? "border-[var(--color-danger-700)]" : "border-[var(--color-border)]"}`}>
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] ${problem ? "bg-[var(--color-danger-100)] text-[var(--color-danger-700)]" : "bg-[var(--color-ivory-100)] text-[var(--color-navy-800)]"}`}><FileText size={20} aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium text-[var(--color-text-primary)]">{file.name}</span>
            <span className={`block text-[length:var(--text-small)] ${problem ? "text-[var(--color-danger-700)]" : "text-[var(--color-text-secondary)]"}`}>{problem ?? formatBytes(file.size)}</span>
          </span>
          <button type="button" onClick={() => { onFile(null); if (input.current) input.current.value = ""; }} aria-label="Quitar archivo" className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-text-secondary)]"><X size={18} aria-hidden /></button>
        </div>
      ) : (
        <button type="button" onClick={() => input.current?.click()} className="flex w-full flex-col items-center gap-1 rounded-[var(--radius-lg)] border-2 border-dashed border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-6 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-ivory-100)] text-[var(--color-navy-800)]"><Upload size={20} aria-hidden /></span>
          <span className="mt-1 font-medium text-[var(--color-text-primary)]">Tomar foto o elegir archivo</span>
          <span className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">PDF, JPG o PNG · hasta 10 MB</span>
        </button>
      )}
      {file && problem && <Button className="mt-2" variant="secondary" fullWidth onClick={() => input.current?.click()}>Elegir otro archivo</Button>}
    </div>
  );
}

function UploadingBar({ name }: { name: string }) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4" role="status" data-testid="uploading">
      <p className="truncate font-medium text-[var(--color-text-primary)]">{name}</p>
      <div className="mt-3 h-2 w-full overflow-hidden rounded-[var(--radius-pill)] bg-[var(--color-ivory-200)]"><div className="h-full w-1/2 animate-pulse rounded-[var(--radius-pill)] bg-[var(--color-navy-800)]" /></div>
      <p className="mt-2 text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">Subiendo y comprobando el archivo… no cierres esta pantalla.</p>
    </div>
  );
}

/** /profesional/cartera/nueva — tipo, emisor, fechas y archivo. */
export function WalletAddPage() {
  const { wallet, reload } = useWallet();
  const navigate = useNavigate();
  const [types, setTypes] = useState<CredentialType[] | null>(null);
  const [typesFailed, setTypesFailed] = useState(false);
  const [form, setForm] = useState({ type: "", issuer: "", issuedAt: "", expiresAt: "" });
  const [file, setFile] = useState<File | null>(null);
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listCredentialTypes(tokenOrThrow()).then((t) => setTypes(addableTypes(t))).catch(() => setTypesFailed(true));
  }, []);
  const selected = types?.find((t) => t.code === form.type) ?? null;
  const pickFile = (f: File | null) => { setFile(f); setFileProblem(f ? precheckFile(f) : null); };

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!selected) { setProblem("Elige el tipo de credencial."); return; }
    if (selected.requiresExpiry && !form.expiresAt) { setProblem("Este tipo de credencial necesita fecha de vencimiento."); return; }
    if (form.issuedAt && form.expiresAt && form.expiresAt < form.issuedAt) { setProblem("La fecha de vencimiento no puede ser anterior a la de emisión."); return; }
    if (file && fileProblem) return;
    setSaving(true); setProblem(null);
    let createdId: string | null = null;
    try {
      const token = tokenOrThrow();
      createdId = (await createCredential(token, {
        credentialTypeCode: selected.code, issuingEntityName: form.issuer.trim() || null, issuedAt: form.issuedAt || null, expiresAt: form.expiresAt || null,
      })).id;
      if (file) await uploadCredentialFile(token, createdId, file, file.type, file.name);
      await reload();
      navigate("/profesional/cartera", { state: { saved: { expiresAt: form.expiresAt || null } } });
    } catch (e) {
      if (createdId) {
        // La credencial quedó guardada sin documento: se completa desde «Actualizar documento».
        await reload();
        navigate(`/profesional/cartera/credencial/${createdId}/actualizar`, { state: { uploadError: walletErrorMessage(e) } });
        return;
      }
      setProblem(walletErrorMessage(e));
    } finally { setSaving(false); }
  }

  const full = wallet ? wallet.quota.credentials.used >= wallet.quota.credentials.max : false;
  return (
    <RequireWallet>
      <BackLink to="/profesional/cartera" label="Cartera" />
      <PageTitle title="Añadir credencial" />
      {full ? <InlineError>Llegaste al máximo de {wallet?.quota.credentials.max} credenciales.</InlineError> : (
        <form onSubmit={save} className="flex flex-col gap-4" noValidate>
          <ProfessionalCard>
            <div className="flex flex-col gap-4">
              {typesFailed ? <InlineError>No pudimos cargar los tipos de credencial. Vuelve a intentarlo.</InlineError> : (
                <Select label="Tipo de credencial" value={form.type} required onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))} disabled={!types}>
                  <option value="">{types ? "Elige un tipo" : "Cargando…"}</option>
                  {types?.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
                </Select>
              )}
              <Input label="Entidad que la emitió" value={form.issuer} maxLength={160} onChange={(e) => setForm((f) => ({ ...f, issuer: e.target.value }))} hint="Por ejemplo: Cruz Roja Americana" />
              <div className="grid grid-cols-2 gap-3">
                <Input label="Emitida" type="date" value={form.issuedAt} onChange={(e) => setForm((f) => ({ ...f, issuedAt: e.target.value }))} />
                <Input label="Vence" type="date" value={form.expiresAt} required={selected?.requiresExpiry} onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))} />
              </div>
            </div>
          </ProfessionalCard>
          {saving && file ? <UploadingBar name={file.name} /> : <FilePicker file={file} onFile={pickFile} problem={fileProblem} />}
          <PrivacyNote>Privado: solo tú puedes verlo. Comprobamos el archivo antes de aceptarlo.</PrivacyNote>
          <InlineError>{problem}</InlineError>
          <Button type="submit" size="lg" fullWidth loading={saving} disabled={!types || Boolean(file && fileProblem)}>Guardar credencial</Button>
        </form>
      )}
    </RequireWallet>
  );
}

/** /profesional/cartera/credencial/:id/actualizar — nueva versión del documento y fechas. */
export function WalletUpdatePage() {
  const credential = useCredential();
  const { wallet, grants, reload } = useWallet();
  const navigate = useNavigate();
  const location = useLocation();
  const { show } = useToast();
  const initialError = (location.state as { uploadError?: string } | null)?.uploadError ?? null;
  const [form, setForm] = useState(() => ({ issuer: credential?.issuingEntityName ?? "", issuedAt: credential?.issuedAt ?? "", expiresAt: credential?.expiresAt ?? "" }));
  const [file, setFile] = useState<File | null>(null);
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(initialError);
  const [saving, setSaving] = useState(false);
  if (!credential) return <RequireWallet><Navigate to="/profesional/cartera" replace /></RequireWallet>;
  const pickFile = (f: File | null) => { setFile(f); setFileProblem(f ? precheckFile(f) : null); setProblem(null); };
  const hasShares = activeGrants(grants).some((g) => g.credentialId === credential.id);
  const changedDates = form.issuer.trim() !== (credential.issuingEntityName ?? "") || form.issuedAt !== (credential.issuedAt ?? "") || form.expiresAt !== (credential.expiresAt ?? "");

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!credential) return;
    if (form.issuedAt && form.expiresAt && form.expiresAt < form.issuedAt) { setProblem("La fecha de vencimiento no puede ser anterior a la de emisión."); return; }
    if (file && fileProblem) return;
    setSaving(true); setProblem(null);
    try {
      const token = tokenOrThrow();
      if (changedDates) await updateCredential(token, credential.id, { issuingEntityName: form.issuer.trim() || null, issuedAt: form.issuedAt || null, expiresAt: form.expiresAt || null });
      if (file) await uploadCredentialFile(token, credential.id, file, file.type, file.name);
      await reload();
      show("Credencial actualizada", "success");
      navigate(`/profesional/cartera/credencial/${credential.id}`);
    } catch (e) { setProblem(walletErrorMessage(e)); await reload(); } finally { setSaving(false); }
  }

  const uploads = canUpload(credential);
  return (
    <RequireWallet>
      <BackLink to={`/profesional/cartera/credencial/${credential.id}`} label={credential.type.name} />
      <PageTitle title="Actualizar documento" />
      <form onSubmit={save} className="flex flex-col gap-4" noValidate>
        {uploads ? (saving && file ? <UploadingBar name={file.name} /> : <FilePicker file={file} onFile={pickFile} problem={fileProblem} />)
          : <InlineError>Este tipo de credencial no admite documentos por ahora.</InlineError>}
        <ProfessionalCard>
          <div className="flex flex-col gap-4">
            <Input label="Entidad que la emitió" value={form.issuer} maxLength={160} onChange={(e) => setForm((f) => ({ ...f, issuer: e.target.value }))} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Emitida" type="date" value={form.issuedAt} onChange={(e) => setForm((f) => ({ ...f, issuedAt: e.target.value }))} />
              <Input label="Vence" type="date" value={form.expiresAt} onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))} />
            </div>
          </div>
        </ProfessionalCard>
        <p className="flex items-start gap-2 rounded-[var(--radius-md)] bg-[#EEF3FA] px-3 py-3 text-[length:var(--text-small)] text-[var(--color-navy-800)]">
          <History size={16} aria-hidden className="mt-0.5 shrink-0" />
          <span>Guardamos las <strong>3 versiones</strong> más recientes.{hasShares ? " Las organizaciones con acceso verán la nueva versión y deberán verificarla de nuevo." : ""}</span>
        </p>
        <InlineError>{problem}</InlineError>
        {wallet && <p className="text-[length:var(--text-caption)] text-[var(--color-text-muted)]">Hoy llevas {wallet.quota.dailyUploads.used} de {wallet.quota.dailyUploads.max} subidas · {formatBytes(wallet.quota.storageBytes.used)} de {formatBytes(wallet.quota.storageBytes.max)}.</p>}
        <Button type="submit" size="lg" fullWidth loading={saving} disabled={(!file && !changedDates) || Boolean(file && fileProblem)}>Guardar cambios</Button>
      </form>
    </RequireWallet>
  );
}

// ------------------------------------------------------------------------------------------------ 5
/** /profesional/cartera/credencial/:id — vigencia, documento, versiones, organizaciones y verificaciones. */
export function WalletCredentialPage() {
  const credential = useCredential();
  const { grants, verifications } = useWallet();
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState(false);
  if (!credential) return <RequireWallet><Navigate to="/profesional/cartera" replace /></RequireWallet>;
  const today = todayInPuertoRico();
  const v = validityOf(credential, today);
  const file = currentFile(credential);
  const older = [...credential.files].sort((a, b) => b.version - a.version).slice(1);
  const shares = activeGrants(grants).filter((g) => g.credentialId === credential.id);
  const ver = verificationsFor(credential.id, verifications?.items ?? []);
  const left = credential.expiresAt ? daysUntil(credential.expiresAt, today) : null;
  const span = credential.issuedAt && credential.expiresAt ? Math.max(1, daysUntil(credential.expiresAt, credential.issuedAt)) : null;
  const pct = span && left !== null ? Math.min(100, Math.max(0, Math.round((left / span) * 100))) : null;
  const barTone = v === "expired" ? "bg-[var(--color-danger-700)]" : v === "expiring" ? "bg-[var(--color-warning-700)]" : "bg-[var(--color-success-700)]";

  return (
    <RequireWallet>
      <BackLink to="/profesional/cartera" label="Cartera" />
      <PageTitle title={credential.type.name} aside={<ValidityBadge credential={credential} />} />
      <ProfessionalCard>
        <div data-testid="validity-card">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{v === "expired" ? "Venció" : "Vence"}</p>
            {left !== null && <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{left < 0 ? `hace ${-left} días` : left === 0 ? "hoy" : `quedan ${left} días`}</p>}
          </div>
          <p className="text-[length:var(--text-h3)] font-medium text-[var(--color-text-primary)]">{credential.expiresAt ? formatDay(credential.expiresAt) : "Sin vencimiento"}</p>
          {pct !== null && <div className="mt-3 h-2 w-full overflow-hidden rounded-[var(--radius-pill)] bg-[var(--color-ivory-200)]" aria-hidden><div className={`h-full rounded-[var(--radius-pill)] ${barTone}`} style={{ width: `${pct}%` }} /></div>}
          <div className="mt-3 flex flex-wrap justify-between gap-2 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">
            <span>{credential.issuingEntityName ?? "Emisor sin indicar"}</span>
            {credential.issuedAt && <span>Emitida {formatDay(credential.issuedAt)}</span>}
          </div>
        </div>
      </ProfessionalCard>

      <ListCard>
        {file ? (
          <li className="flex min-h-[64px] items-center gap-3 px-4 py-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-ivory-100)] text-[var(--color-navy-800)]"><FileText size={20} aria-hidden /></span>
            <span className="min-w-0 flex-1"><span className="block truncate font-medium text-[var(--color-text-primary)]">{file.filename}</span><span className="block text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Versión actual · {formatBytes(file.sizeBytes)}</span></span>
            <Link to={`/profesional/cartera/credencial/${credential.id}/ver/${file.id}`} className="inline-flex min-h-11 items-center gap-1 px-2 font-medium text-[var(--color-navy-800)] underline underline-offset-2"><Eye size={16} aria-hidden /> Ver</Link>
          </li>
        ) : (
          <li className="flex min-h-[64px] items-center gap-3 px-4 py-3 text-[var(--color-text-secondary)]"><AlertCircle size={20} aria-hidden /> Aún no subiste el documento.</li>
        )}
        {older.map((f) => (
          <li key={f.id} className="flex min-h-[56px] items-center gap-3 border-t border-[var(--color-border)] px-4 py-2">
            <History size={18} aria-hidden className="ml-3 text-[var(--color-text-muted)]" />
            <span className="min-w-0 flex-1 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Versión anterior · {formatDay(f.uploadedAt)} · {formatBytes(f.sizeBytes)}</span>
            <Link to={`/profesional/cartera/credencial/${credential.id}/ver/${f.id}`} className="inline-flex min-h-11 items-center px-2 text-[length:var(--text-small)] font-medium text-[var(--color-navy-800)] underline underline-offset-2">Ver</Link>
          </li>
        ))}
      </ListCard>

      <section className="flex flex-col gap-2" data-testid="credential-shares">
        <h2 className="text-[length:var(--text-small)] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">Organizaciones con acceso</h2>
        {shares.length === 0 ? (
          <p className="rounded-[var(--radius-md)] bg-[var(--color-surface)] px-4 py-3 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">No la compartiste con nadie. Solo tú la ves.</p>
        ) : (
          <ListCard>
            {shares.map((g) => {
              const ok = ver.approved.find((x) => x.organization.id === g.organizationId);
              const no = ver.rejected.find((x) => x.organization.id === g.organizationId);
              return (
                <li key={g.id} className="flex min-h-[64px] items-center gap-3 border-t border-[var(--color-border)] px-4 py-3 first:border-t-0">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[#EEF3FA] text-[var(--color-navy-800)]"><Building2 size={20} aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-[var(--color-text-primary)]">{g.organizationName}</span>
                    <span className="block text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{scopeLabel(g.scope)} · desde {formatDay(g.grantedAt)}</span>
                    {no && <span className="block text-[length:var(--text-caption)] text-[var(--color-danger-700)]">Motivo: {rejectionLabel(no.rejectionReason).toLowerCase()}</span>}
                  </span>
                  {ok ? <VerifiedChip /> : no ? <VerifiedChip rejected /> : <span className="rounded-[var(--radius-pill)] bg-[var(--color-ivory-200)] px-2.5 py-1 text-[length:var(--text-caption)] font-semibold text-[var(--color-text-secondary)]">Compartida</span>}
                </li>
              );
            })}
          </ListCard>
        )}
        {(ver.approved.length > 0 || ver.rejected.length > 0) && <VerificationNotice text={verifications?.notice} />}
        {ver.history.length > 0 && (
          <details className="rounded-[var(--radius-md)] bg-[var(--color-surface)] px-4 py-2 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">
            <summary className="min-h-11 cursor-pointer py-2.5">Revisiones anteriores ({ver.history.length})</summary>
            <ul className="flex flex-col gap-1 pb-2">
              {ver.history.map((h) => <li key={h.id}>{h.organization.name}: {h.decision === "approved" ? "aprobada" : "no aprobada"} el {formatDay(h.verifiedAt)} — {invalidationLabel(h.invalidationReason)}.</li>)}
            </ul>
          </details>
        )}
      </section>

      <div className="grid grid-cols-2 gap-2">
        <Button size="lg" variant="secondary" icon={<RefreshCw size={18} />} onClick={() => navigate(`/profesional/cartera/credencial/${credential.id}/actualizar`)} disabled={!canUpload(credential)}>Actualizar</Button>
        <Button size="lg" icon={<Share2 size={18} />} onClick={() => navigate(`/profesional/cartera/credencial/${credential.id}/compartir`)}>Compartir</Button>
      </div>
      <Button variant="ghost" fullWidth icon={<Trash2 size={18} />} className="!text-[var(--color-danger-700)]" onClick={() => setDeleting(true)} data-testid="delete-credential">Eliminar credencial</Button>
      <DeleteCredentialSheet open={deleting} onClose={() => setDeleting(false)} credential={credential}
        organizations={[...new Set(shares.map((g) => g.organizationName))]} verifiedBy={ver.approved.map((x) => x.organization.name)} />
    </RequireWallet>
  );
}

/**
 * Eliminar una credencial (backend 191–193, sin cambios): la base revoca al instante cada acceso (CREDENTIAL_DELETED),
 * pasa sus verificaciones a históricas —dejan de valer para asignaciones nuevas y la organización recibe el aviso de
 * revisar los turnos futuros; los turnos ya asignados siguen sus reglas— y borra los archivos. El historial de accesos,
 * las concesiones y las verificaciones se conservan como evidencia. Un documento en retención no se puede borrar.
 */
function DeleteCredentialSheet({ open, onClose, credential, organizations, verifiedBy }: {
  open: boolean; onClose: () => void; credential: WalletCredential; organizations: string[]; verifiedBy: string[];
}) {
  const { reload } = useWallet();
  const navigate = useNavigate();
  const { show } = useToast();
  const [understood, setUnderstood] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const close = () => { if (!saving) { setUnderstood(false); setProblem(null); onClose(); } };
  async function remove() {
    setSaving(true); setProblem(null);
    try {
      await deleteCredential(tokenOrThrow(), credential.id);
      await reload();
      show(`${credential.type.name} eliminada`, "success");
      navigate("/profesional/cartera", { replace: true });
    } catch (e) { setProblem(walletErrorMessage(e)); setSaving(false); }
  }
  return (
    <Modal open={open} onClose={close} sheetOnMobile title={`¿Eliminar ${credential.type.name}?`}
      footer={<div className="flex w-full flex-col gap-2">
        <Button variant="danger" size="lg" fullWidth loading={saving} disabled={!understood} onClick={() => void remove()} data-testid="confirm-delete">Eliminar credencial</Button>
        <Button variant="secondary" size="lg" fullWidth onClick={close} disabled={saving}>Cancelar</Button>
      </div>}>
      <div className="flex flex-col gap-3 text-[var(--color-text-secondary)]" data-testid="delete-sheet">
        <p>Se borrarán la credencial y {credential.files.length === 1 ? "su documento" : `sus ${credential.files.length} versiones del documento`}. No se puede deshacer.</p>
        {organizations.length > 0 && (
          <div className="rounded-[var(--radius-md)] bg-[var(--color-warning-100)] px-3 py-3 text-[length:var(--text-small)] text-[var(--color-warning-700)]" data-testid="delete-warning-orgs">
            <p className="font-semibold">{organizations.length === 1 ? "Tiene" : "Tienen"} acceso: {organizations.join(", ")}.</p>
            <p className="mt-1">Perderán el acceso de inmediato.{verifiedBy.length > 0 ? ` La verificación de ${[...new Set(verifiedBy)].join(", ")} dejará de valer para asignaciones nuevas y recibirán un aviso para revisar los turnos futuros que dependían de ella; los turnos ya asignados siguen sus reglas.` : ""}</p>
          </div>
        )}
        <p className="text-[length:var(--text-small)]">Tu historial de accesos y el registro de las revisiones se conservan; nadie puede borrarlos.</p>
        <label className="flex cursor-pointer items-start gap-3 text-[var(--color-text-primary)]">
          <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-danger-700)]" data-testid="delete-understood" />
          <span>Entiendo que esta acción es definitiva.</span>
        </label>
        <InlineError>{problem}</InlineError>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------------------------------------ 6
/** /profesional/cartera/credencial/:id/ver/:fileId — visor dentro de la app con el enlace temporal de 60 s. */
export function WalletViewerPage() {
  const credential = useCredential();
  const { fileId } = useParams();
  const [url, setUrl] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const file = credential?.files.find((f) => f.id === fileId) ?? null;
  const open = useCallback(async () => {
    if (!fileId) return;
    setProblem(null); setUrl(null);
    try {
      const r = await getFileViewUrl(tokenOrThrow(), fileId);
      setUrl(safeHttpsUrl(r.url) ?? null);
      if (!safeHttpsUrl(r.url)) setProblem("No pudimos abrir el documento.");
    } catch (e) { setProblem(walletErrorMessage(e, "No pudimos abrir el documento.")); }
  }, [fileId]);
  useEffect(() => { void open(); }, [open]);
  if (!credential || !file) return <RequireWallet><Navigate to="/profesional/cartera" replace /></RequireWallet>;
  const latest = currentFile(credential)?.id === file.id;
  const image = file.contentType.startsWith("image/");
  return (
    <RequireWallet>
      <div className="-mx-4 -mt-5 flex min-h-[calc(100dvh-190px)] flex-col bg-[#2B3244] text-white" data-testid="wallet-viewer">
        <div className="flex items-center gap-3 bg-[var(--color-navy-950)] px-4 py-3">
          <Link to={`/profesional/cartera/credencial/${credential.id}`} aria-label="Cerrar visor" className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-sm)] hover:bg-white/10"><X size={20} aria-hidden /></Link>
          <div className="min-w-0 flex-1"><p className="truncate font-medium">{file.filename}</p><p className="text-[length:var(--text-caption)] text-white/70">{credential.type.name} · {latest ? "versión actual" : `versión de ${formatDay(file.uploadedAt)}`}</p></div>
          {url && <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Abrir o descargar" className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-sm)] hover:bg-white/10"><Download size={20} aria-hidden /></a>}
        </div>
        <div className="relative flex flex-1 items-center justify-center p-4">
          {problem ? (
            <div className="text-center"><p>{problem}</p><Button className="mt-3" variant="secondary" onClick={() => void open()}>Volver a abrir</Button></div>
          ) : !url ? <Spinner /> : image ? (
            <img src={url} alt={`Documento: ${credential.type.name}`} referrerPolicy="no-referrer" className="max-h-[65vh] w-auto max-w-full rounded-[var(--radius-sm)] bg-white object-contain" />
          ) : (
            <iframe src={url} title={`Documento: ${credential.type.name}`} referrerPolicy="no-referrer" className="h-[65vh] w-full rounded-[var(--radius-sm)] bg-white" />
          )}
          {url && !problem && (
            <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
              <span className="-rotate-[24deg] select-none whitespace-nowrap text-lg font-semibold uppercase tracking-widest text-[rgba(139,30,45,0.18)]">Solo para ti · ETNARA · {formatDay(todayInPuertoRico())}</span>
            </div>
          )}
        </div>
        <p className="flex items-center gap-2 bg-[var(--color-navy-950)] px-4 py-3 text-[length:var(--text-small)] text-white/80"><Lock size={15} aria-hidden /> Enlace temporal de 60 segundos. Solo lo ves tú.</p>
      </div>
    </RequireWallet>
  );
}

// ------------------------------------------------------------------------------------------------ 7
const isWalletCaregiverNotice = (n: NotificationItem) => n.type.startsWith("WALLET_CREDENTIAL_") || n.type.startsWith("WALLET_VERIFICATION_");

/** /profesional/cartera/avisos — vencimientos y revisiones de las organizaciones. */
export function WalletNoticesPage() {
  const { wallet, verifications } = useWallet();
  const navigate = useNavigate();
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    try { setItems((await listMyNotifications(tokenOrThrow())).items.filter(isWalletCaregiverNotice)); } catch { setFailed(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const credentialFor = (n: NotificationItem): WalletCredential | null => {
    const id = n.relatedEntityType === "caregiver_wallet_org_verification"
      ? verifications?.items.find((v) => v.id === n.relatedEntityId)?.credentialId
      : n.relatedEntityId;
    return wallet?.credentials.find((c) => c.id === id) ?? null;
  };
  async function openNotice(n: NotificationItem) {
    if (!n.readAt) { try { await markNotificationRead(n.id, tokenOrThrow()); } catch { /* el aviso se abre igual */ } }
    const c = credentialFor(n);
    navigate(c ? `/profesional/cartera/credencial/${c.id}` : "/profesional/cartera");
  }

  return (
    <>
      <BackLink to="/profesional/cartera" label="Cartera" />
      <PageTitle title="Avisos" />
      {failed ? <RetryState onRetry={() => void load()} /> : !items ? <Spinner /> : items.length === 0 ? (
        <StateCard kind="empty" title="Sin avisos" text="Te avisaremos a 60, 30 y 7 días de cada vencimiento, y cuando una organización revise una credencial." />
      ) : (
        <ListCard>
          {items.map((n) => {
            const c = credentialFor(n);
            const ver = n.relatedEntityType === "caregiver_wallet_org_verification" ? verifications?.items.find((v) => v.id === n.relatedEntityId) ?? null : null;
            const t = walletNotificationText(n.type, { credentialName: c?.type.name ?? ver?.type.name ?? null, expiresAt: c?.expiresAt ?? null, organizationName: ver?.organization.name ?? null, rejectionReason: ver?.rejectionReason ? rejectionLabel(ver.rejectionReason) : null }, todayInPuertoRico());
            const tone = t.tone === "danger" ? "bg-[var(--color-danger-100)] text-[var(--color-danger-700)]" : t.tone === "warning" ? "bg-[var(--color-warning-100)] text-[var(--color-warning-700)]" : "bg-[var(--color-success-100)] text-[var(--color-success-700)]";
            return (
              <li key={n.id} className="border-t border-[var(--color-border)] first:border-t-0">
                <button type="button" onClick={() => void openNotice(n)} className="flex w-full items-start gap-3 px-4 py-3 text-left" data-testid="wallet-notice">
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] ${tone}`}>{t.tone === "success" ? <ShieldCheck size={20} aria-hidden /> : t.tone === "warning" ? <AlarmClock size={20} aria-hidden /> : <AlertCircle size={20} aria-hidden />}</span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[var(--color-text-primary)] ${n.readAt ? "" : "font-semibold"}`}>{t.title}</span>
                    {t.detail && <span className="block text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{t.detail}</span>}
                    <span className="block text-[length:var(--text-caption)] text-[var(--color-text-muted)]">{formatDateTime(n.createdAt)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ListCard>
      )}
      <p className="text-center text-[length:var(--text-caption)] text-[var(--color-text-muted)]">Te avisamos a 60, 30 y 7 días, y al vencer. Una sola vez por umbral.</p>
    </>
  );
}

// ------------------------------------------------------------------------------------------------ 8
/** /profesional/cartera/credencial/:id/compartir — organización, alcance y consentimiento. */
export function WalletSharePage() {
  const credential = useCredential();
  const { grants, reload } = useWallet();
  const navigate = useNavigate();
  const { show } = useToast();
  const orgs = grants?.organizations ?? [];
  const [orgId, setOrgId] = useState(() => (orgs.length === 1 ? orgs[0].id : ""));
  const [scope, setScope] = useState<GrantScope | "">("");
  // El consentimiento es para ESTA organización y ESTE alcance: cambiar cualquiera de los dos lo desmarca (incorporado de #330).
  const [consent, setConsent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  if (!credential) return <RequireWallet><Navigate to="/profesional/cartera" replace /></RequireWallet>;
  const ready = shareReady(grants);
  const consentUrl = safeHttpsUrl(grants?.consentUrl);
  const org = orgs.find((o) => o.id === orgId);
  const hasDocument = Boolean(currentFile(credential));
  const already = activeGrants(grants).find((g) => g.credentialId === credential.id && g.organizationId === orgId);

  async function share(event: FormEvent) {
    event.preventDefault();
    if (!credential || !ready || !org || !scope || !consent || !grants?.consentVersion) return;
    setSaving(true); setProblem(null);
    try {
      await createGrant(tokenOrThrow(), { credentialId: credential.id, organizationId: org.id, scope, consentVersion: grants.consentVersion });
      await reload();
      show(`Compartida con ${org.name}`, "success");
      navigate(`/profesional/cartera/credencial/${credential.id}`);
    } catch (e) { setProblem(walletErrorMessage(e)); } finally { setSaving(false); }
  }

  const option = (value: GrantScope, title: string, text: string, disabled = false) => (
    <label className={`flex cursor-pointer items-start gap-3 rounded-[var(--radius-lg)] border-2 bg-[var(--color-surface)] p-4 ${scope === value ? "border-[var(--color-navy-800)]" : "border-[var(--color-border)]"} ${disabled ? "cursor-not-allowed opacity-50" : ""}`}>
      <input type="radio" name="scope" value={value} checked={scope === value} disabled={disabled} onChange={() => { setScope(value); setConsent(false); }} className="mt-1 h-5 w-5 accent-[var(--color-navy-800)]" />
      <span><span className="block font-medium text-[var(--color-text-primary)]">{title}</span><span className="block text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{text}</span></span>
    </label>
  );

  return (
    <RequireWallet>
      <BackLink to={`/profesional/cartera/credencial/${credential.id}`} label={credential.type.name} />
      <PageTitle title="Compartir credencial" />
      {!ready ? (
        <StateCard kind="soon" title="Compartir aún no está disponible" text="Podrás compartir cuando el documento de consentimiento esté aprobado y publicado. Tu credencial sigue privada." />
      ) : orgs.length === 0 ? (
        <StateCard kind="empty" title="No hay organizaciones" text="Solo puedes compartir con agencias u hogares con los que trabajas." />
      ) : (
        <form onSubmit={share} className="flex flex-col gap-4" noValidate>
          <div>
            <Select label="¿Con quién?" value={orgId} onChange={(e) => { setOrgId(e.target.value); setConsent(false); }} required hint="Solo organizaciones con las que trabajas.">
              <option value="">Elige una organización</option>
              {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </Select>
          </div>
          {already && <p className="rounded-[var(--radius-md)] bg-[var(--color-ivory-100)] px-3 py-2.5 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Ya la compartes con {org?.name} ({scopeLabel(already.scope).toLowerCase()}). Si eliges otro alcance, se actualizará.</p>}
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[length:var(--text-small)] font-medium text-[var(--color-text-primary)]">¿Qué pueden ver?</legend>
            {option("METADATA", "Solo los datos", "Tipo, emisor y fechas. Sin el documento.")}
            {option("DOCUMENT", "Datos y documento", hasDocument ? "Podrán abrir el documento para verificarlo. Cada acceso queda en tu historial." : "Primero sube el documento.", !hasDocument)}
          </fieldset>
          <label className="flex cursor-pointer items-start gap-3 text-[var(--color-text-primary)]">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-navy-800)]" data-testid="consent-checkbox" />
            <span>Doy mi consentimiento según el <a href={consentUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-[var(--color-navy-800)] underline underline-offset-2">Consentimiento para compartir credenciales</a> (versión {grants?.consentVersion}). Puedo retirarlo cuando quiera.</span>
          </label>
          <InlineError>{problem}</InlineError>
          <Button type="submit" size="lg" fullWidth icon={<Share2 size={18} />} loading={saving} disabled={!org || !scope || !consent}>{org ? `Compartir con ${org.name}` : "Compartir"}</Button>
          <p className="text-center text-[length:var(--text-caption)] text-[var(--color-text-muted)]">La organización ve tu credencial solo mientras mantengas este permiso.</p>
        </form>
      )}
    </RequireWallet>
  );
}

// ------------------------------------------------------------------------------------------------ 9
/** /profesional/cartera/compartido — organizaciones con acceso y retirada inmediata (sin «Deshacer»). */
export function WalletSharedPage() {
  const { grants, wallet, reload } = useWallet();
  const { show } = useToast();
  const groups = grantsByOrganization(grants?.grants ?? []);
  const [target, setTarget] = useState<(typeof groups)[number] | null>(null);
  const [choice, setChoice] = useState<string>("ALL");
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const name = (g: { credentialId: string; credentialType: { name: string } | null }) =>
    g.credentialType?.name ?? wallet?.credentials.find((c) => c.id === g.credentialId)?.type.name ?? "Credencial";

  async function revoke() {
    if (!target) return;
    setSaving(true); setProblem(null);
    try {
      const token = tokenOrThrow();
      if (choice === "ALL") await revokeOrganization(token, target.organizationId);
      else await revokeGrant(token, choice);
      await reload();
      show(`Acceso retirado: ${target.organizationName}`, "success");
      setTarget(null);
    } catch (e) { setProblem(walletErrorMessage(e)); } finally { setSaving(false); }
  }

  return (
    <>
      <BackLink to="/profesional/cartera" label="Cartera" />
      <PageTitle title="Con quién compartes" />
      {grants === null ? <RetryState onRetry={() => void reload()} /> : groups.length === 0 ? (
        <StateCard kind="empty" title="No compartes nada" text="Tus credenciales son privadas. Puedes compartir una desde su detalle." />
      ) : (
        <ListCard>
          {groups.map((g) => (
            <li key={g.organizationId} className="border-t border-[var(--color-border)] first:border-t-0">
              <button type="button" onClick={() => { setTarget(g); setChoice("ALL"); setProblem(null); }} className="flex min-h-[72px] w-full items-center gap-3 px-4 py-3 text-left" data-testid="shared-org">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[#EEF3FA] text-[var(--color-navy-800)]"><Building2 size={20} aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-[var(--color-text-primary)]">{g.organizationName}</span>
                  <span className="block text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{g.grants.length} {g.grants.length === 1 ? "credencial" : "credenciales"} · {g.grants.filter((x) => x.scope === "DOCUMENT").length} con documento</span>
                </span>
                <span className="text-[length:var(--text-small)] font-medium text-[var(--color-danger-700)]">Retirar</span>
              </button>
            </li>
          ))}
        </ListCard>
      )}
      <p className="text-[length:var(--text-caption)] text-[var(--color-text-muted)]">Retirar es inmediato: la organización deja de ver lo que compartiste en ese momento. Para volver a compartir tendrás que dar tu consentimiento otra vez.</p>
      <Modal open={target !== null} onClose={() => setTarget(null)} sheetOnMobile title={target ? `¿Dejar de compartir con ${target.organizationName}?` : ""}
        footer={<div className="flex w-full flex-col gap-2">
          <Button variant="danger" size="lg" fullWidth loading={saving} onClick={() => void revoke()} data-testid="confirm-revoke">Dejar de compartir</Button>
          <Button variant="secondary" size="lg" fullWidth onClick={() => setTarget(null)} disabled={saving}>Cancelar</Button>
        </div>}>
        {target && (
          <div className="flex flex-col gap-3">
            <p className="text-[var(--color-text-secondary)]">Perderán el acceso de inmediato. Lo que ya verificaron queda en su registro, pero no podrán volver a abrir tus documentos.</p>
            <fieldset className="flex flex-col gap-2">
              <legend className="sr-only">Qué dejar de compartir</legend>
              {[{ value: "ALL", label: target.grants.length === 1 ? `«${name(target.grants[0])}»` : `Todas las credenciales (${target.grants.length})` },
                ...(target.grants.length > 1 ? target.grants.map((g) => ({ value: g.id, label: `Solo «${name(g)}»` })) : [])].map((o) => (
                <label key={o.value} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--radius-lg)] border-2 px-4 ${choice === o.value ? "border-[var(--color-navy-800)]" : "border-[var(--color-border)]"}`}>
                  <input type="radio" name="revoke" checked={choice === o.value} onChange={() => setChoice(o.value)} className="h-5 w-5 accent-[var(--color-navy-800)]" />
                  <span className="text-[var(--color-text-primary)]">{o.label}</span>
                </label>
              ))}
            </fieldset>
            <InlineError>{problem}</InlineError>
          </div>
        )}
      </Modal>
    </>
  );
}

// ------------------------------------------------------------------------------------------------ 10
const ACTION_TEXT: Record<string, { verb: string; icon: typeof Eye; tone: string }> = {
  ORG_VIEWED: { verb: "Vio tu", icon: Eye, tone: "bg-[var(--color-ivory-100)] text-[var(--color-navy-800)]" },
  ORG_DOWNLOADED: { verb: "Descargó tu", icon: Download, tone: "bg-[var(--color-ivory-100)] text-[var(--color-navy-800)]" },
  GRANT_CREATED: { verb: "Compartiste tu", icon: Share2, tone: "bg-[var(--color-success-100)] text-[var(--color-success-700)]" },
  GRANT_REVOKED: { verb: "Se retiró el acceso a tu", icon: ShieldOff, tone: "bg-[var(--color-danger-100)] text-[var(--color-danger-700)]" },
};
function dayBucket(iso: string, today: string): "Hoy" | "Esta semana" | "Antes" {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Puerto_Rico" }).format(new Date(iso));
  const d = daysUntil(today, day);
  return d <= 0 ? "Hoy" : d < 7 ? "Esta semana" : "Antes";
}

/** /profesional/cartera/historial — quién vio, descargó, compartiste y retiraste. Nadie puede borrarlo. */
export function WalletAccessLogPage() {
  const { wallet, grants } = useWallet();
  const [items, setItems] = useState<AccessLogEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState("ALL");
  const load = useCallback(async () => { setFailed(false); try { setItems(await getAccessLog(tokenOrThrow(), 200)); } catch { setFailed(true); } }, []);
  useEffect(() => { void load(); }, [load]);
  const orgs = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of items ?? []) if (e.organizationId && e.organizationName) m.set(e.organizationId, e.organizationName);
    return [...m.entries()];
  }, [items]);
  const credName = (id: string | null) => wallet?.credentials.find((c) => c.id === id)?.type.name
    ?? grants?.grants.find((g) => g.credentialId === id)?.credentialType?.name ?? "credencial";
  const today = todayInPuertoRico();
  const visible = (items ?? []).filter((e) => filter === "ALL" || e.organizationId === filter);
  const buckets = (["Hoy", "Esta semana", "Antes"] as const).map((b) => ({ b, rows: visible.filter((e) => dayBucket(e.at, today) === b) })).filter((x) => x.rows.length > 0);

  return (
    <>
      <BackLink to="/profesional/cartera" label="Cartera" />
      <PageTitle title="Historial de accesos" />
      {orgs.length > 0 && (
        <div role="tablist" aria-label="Filtrar por organización" className="flex gap-1 overflow-x-auto rounded-[var(--radius-pill)] bg-[var(--color-ivory-200)] p-1">
          {[["ALL", "Todo"] as [string, string], ...orgs].map(([id, label]) => (
            <button key={id} role="tab" aria-selected={filter === id} type="button" onClick={() => setFilter(id)}
              className={`min-h-10 shrink-0 rounded-[var(--radius-pill)] px-4 text-[length:var(--text-small)] ${filter === id ? "bg-[var(--color-surface)] font-medium text-[var(--color-text-primary)] shadow-sm" : "text-[var(--color-text-secondary)]"}`}>{label}</button>
          ))}
        </div>
      )}
      {failed ? <RetryState onRetry={() => void load()} /> : !items ? <Spinner /> : visible.length === 0 ? (
        <StateCard kind="empty" title="Sin movimientos" text="Aquí verás cada vez que compartas, retires un acceso o una organización abra un documento." />
      ) : buckets.map(({ b, rows }) => (
        <section key={b} className="flex flex-col gap-2">
          <h2 className="text-[length:var(--text-caption)] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">{b}</h2>
          <ListCard>
            {rows.map((e, i) => {
              const a = ACTION_TEXT[e.action] ?? { verb: "Movimiento en tu", icon: History, tone: "bg-[var(--color-ivory-100)] text-[var(--color-navy-800)]" };
              const Icon = a.icon;
              const who = [e.organizationName, e.actorName ? `${e.actorName}${e.actorRole ? ` (${roleLabel(e.actorRole).toLowerCase()})` : ""}` : null, formatDateTime(e.at)].filter(Boolean).join(" · ");
              return (
                <li key={`${e.at}-${i}`} className="flex items-start gap-3 border-t border-[var(--color-border)] px-4 py-3 first:border-t-0" data-testid="access-row">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] ${a.tone}`}><Icon size={18} aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-[var(--color-text-primary)]">{a.verb} {credName(e.credentialId)}</span>
                    <span className="block text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{who}{e.action === "GRANT_CREATED" && e.scope ? ` · ${scopeLabel(e.scope).toLowerCase()}` : ""}</span>
                  </span>
                </li>
              );
            })}
          </ListCard>
        </section>
      ))}
      <p className="text-center text-[length:var(--text-caption)] text-[var(--color-text-muted)]">Ves quién abrió o descargó cada documento. Nadie puede borrar este historial.</p>
    </>
  );
}
