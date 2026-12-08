import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronRight, Eye, FileText, Lock, Plus, Share2, ShieldCheck, Trash2, Upload } from "lucide-react";
import { Button, Input, Select, useToast } from "@/components/ui";
import { getToken } from "@/auth/token";
import {
  ACCESS_ACTION_LABELS, INVALIDATION_REASON_LABELS, REJECTION_REASON_LABELS, REVOKE_REASON_LABELS, SCOPE_LABELS,
  VERIFICATION_STATE_LABELS, checkWalletFile, createGrant, createWalletCredential, deleteWalletCredential, deleteWalletFile,
  expiryState, getAccessLog, getMyGrants, getMyVerifications, getWallet, isWalletUnavailable, listWalletTypes, revokeGrant,
  revokeOrganizationGrants, updateWalletCredential, uploadWalletFile, walletDownloadUrl, walletErrorMessage,
  type GrantScope, type Wallet, type WalletAccessEvent, type WalletCredential, type WalletGrants, type WalletType, type WalletVerification,
} from "@/api/caregiverWallet";
import { PrivacyNote, ProfessionalCard } from "@/features/professional/ProfessionalUi";
import { RequireProfile } from "@/pages/professional/ProfessionalPages";

/**
 * PR 5 · Cartera de credenciales del cuidador dentro del portal profesional (/profesional/cartera/*). Solo interfaz:
 * usa las rutas existentes /me/wallet/* (backend 191, 192, 193). El backend decide quién ve qué; esta interfaz nunca
 * amplía permisos. Con CAREGIVER_WALLET apagado (404 NOT_AVAILABLE) ninguna de estas pantallas se muestra.
 */

const tokenOrThrow = () => { const t = getToken(); if (!t) throw { status: 401 }; return t; };
const fmtDay = (d: string | null) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("es-PR", { day: "numeric", month: "short", year: "numeric" }) : "—");
const fmtWhen = (d: string | null) => (d ? new Date(d).toLocaleString("es-PR", { dateStyle: "medium", timeStyle: "short" }) : "—");
const fmtSize = (n: number) => (n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function Spinner() {
  return <div className="flex min-h-[30vh] items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--color-navy-800)] border-t-transparent" aria-label="Cargando" /></div>;
}
function Header({ title, description, back = "/profesional/cartera", backLabel = "Cartera" }: { title: string; description?: string; back?: string; backLabel?: string }) {
  return (
    <div>
      <Link to={back} className="inline-flex min-h-11 items-center gap-1.5 text-[length:var(--text-small)] text-[var(--color-text-secondary)]"><ArrowLeft size={16} aria-hidden /> {backLabel}</Link>
      <h1 className="font-display text-[length:var(--text-h2)] leading-tight text-[var(--color-text-primary)]">{title}</h1>
      {description && <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{description}</p>}
    </div>
  );
}
function Problem({ children }: { children: ReactNode }) {
  return <p role="alert" className="text-[length:var(--text-small)] text-[var(--color-danger-700)]">{children}</p>;
}
function ExpiryBadge({ expiresAt }: { expiresAt: string | null }) {
  const state = expiryState(expiresAt);
  if (state === "none") return <span className="text-[length:var(--text-caption)] text-[var(--color-text-muted)]">Sin vencimiento</span>;
  const cls = state === "expired" ? "bg-[var(--color-danger-100)] text-[var(--color-danger-700)]" : state === "soon" ? "bg-[var(--color-warning-100)] text-[var(--color-warning-700)]" : "bg-[var(--color-success-100)] text-[var(--color-success-700)]";
  const text = state === "expired" ? `Venció el ${fmtDay(expiresAt)}` : state === "soon" ? `Vence el ${fmtDay(expiresAt)}` : `Vigente hasta ${fmtDay(expiresAt)}`;
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-[length:var(--text-caption)] font-medium ${cls}`}>{text}</span>;
}

/**
 * Carga la cartera. 404 NOT_AVAILABLE = interruptor apagado → vuelve al Inicio sin mostrar nada de la cartera.
 * Cualquier otra negativa (403 no titular, 409 cierre pendiente) se explica sin datos.
 */
function useWallet() {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "off" | "error">("loading");
  const [problem, setProblem] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try { setWallet(await getWallet(tokenOrThrow())); setState("ready"); }
    catch (e) { if (isWalletUnavailable(e)) setState("off"); else { setProblem(walletErrorMessage(e)); setState("error"); } }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  return { wallet, state, problem, reload };
}
function WalletGate({ state, problem, children }: { state: ReturnType<typeof useWallet>["state"]; problem: string | null; children: ReactNode }) {
  if (state === "loading") return <Spinner />;
  if (state === "off") return <Navigate to="/profesional" replace />;
  if (state === "error") return <ProfessionalCard title="No pudimos abrir tu cartera"><p className="text-[var(--color-text-secondary)]">{problem}</p></ProfessionalCard>;
  return <>{children}</>;
}

/** /profesional/cartera — mis credenciales, estado, vencimiento y cupos. */
export function WalletHomePage() {
  const { wallet, state, problem } = useWallet();
  const q = wallet?.quota;
  return (
    <RequireProfile>
      <WalletGate state={state} problem={problem}>
        <Header title="Cartera de credenciales" description="Tus certificados en un solo lugar. Solo tú los ves; compartir es decisión tuya, documento por documento." back="/profesional" backLabel="Inicio" />
        {wallet && wallet.credentials.length === 0 && (
          <ProfessionalCard><p className="text-[var(--color-text-secondary)]">Aún no añadiste credenciales.</p></ProfessionalCard>
        )}
        <ul className="flex flex-col gap-3">
          {wallet?.credentials.map((c) => (
            <li key={c.id}>
              <Link to={`/profesional/cartera/credenciales/${c.id}`} className="flex min-h-[72px] items-center gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-ivory-100)] text-[var(--color-navy-800)]"><FileText size={20} aria-hidden /></span>
                <span className="flex flex-1 flex-col gap-1">
                  <span className="font-medium text-[var(--color-text-primary)]">{c.type.name}</span>
                  <span className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{c.issuingEntityName ?? "Emisor sin indicar"} · {c.files.length ? `${c.files.length} ${c.files.length === 1 ? "versión" : "versiones"}` : "Sin archivo"}</span>
                  <ExpiryBadge expiresAt={c.expiresAt} />
                </span>
                <ChevronRight size={18} aria-hidden className="text-[var(--color-text-muted)]" />
              </Link>
            </li>
          ))}
        </ul>
        {q && q.credentials.used < q.credentials.max && (
          <Link to="/profesional/cartera/nueva"><Button size="lg" variant="secondary" fullWidth icon={<Plus size={18} aria-hidden />}>Añadir credencial</Button></Link>
        )}
        <ul className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)]">
          {[
            { to: "/profesional/cartera/compartir", icon: Share2, title: "Compartir con organizaciones", text: "Qué ve cada organización y retirar permisos" },
            { to: "/profesional/cartera/accesos", icon: Eye, title: "Quién abrió qué", text: "Registro de accesos a tus documentos" },
            { to: "/profesional/cartera/verificaciones", icon: ShieldCheck, title: "Verificaciones", text: "Revisiones de las organizaciones" },
          ].map(({ to, icon: Icon, title, text }) => (
            <li key={to} className="border-t border-[var(--color-border)] first:border-t-0">
              <Link to={to} className="flex min-h-[64px] items-center gap-3 px-4">
                <Icon size={20} aria-hidden className="text-[var(--color-navy-800)]" />
                <span className="flex-1"><span className="block font-medium text-[var(--color-text-primary)]">{title}</span><span className="block text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{text}</span></span>
                <ChevronRight size={18} aria-hidden className="text-[var(--color-text-muted)]" />
              </Link>
            </li>
          ))}
        </ul>
        {q && (
          <p className="text-[length:var(--text-caption)] text-[var(--color-text-muted)]">
            {q.credentials.used} de {q.credentials.max} credenciales · {fmtSize(q.storageBytes.used)} de {fmtSize(q.storageBytes.max)} · {q.dailyUploads.used} de {q.dailyUploads.max} archivos hoy
          </p>
        )}
        <PrivacyNote>Privado: ninguna organización ve tu cartera salvo lo que compartas tú, y puedes retirarlo cuando quieras.</PrivacyNote>
      </WalletGate>
    </RequireProfile>
  );
}

function CredentialFields({ value, onChange, requiresExpiry }: { value: { issuer: string; issuedAt: string; expiresAt: string }; onChange: (v: { issuer: string; issuedAt: string; expiresAt: string }) => void; requiresExpiry: boolean }) {
  return (
    <div className="flex flex-col gap-4">
      <Input label="Emisor (opcional)" maxLength={160} value={value.issuer} onChange={(e) => onChange({ ...value, issuer: e.target.value })} hint="Por ejemplo, la entidad que dio el curso. Sin enlaces ni correos." />
      <div className="grid grid-cols-2 gap-3">
        <Input label="Emitida" type="date" min="1950-01-01" max="2100-12-31" value={value.issuedAt} onChange={(e) => onChange({ ...value, issuedAt: e.target.value })} />
        <Input label={requiresExpiry ? "Vence" : "Vence (opcional)"} type="date" min="1950-01-01" max="2100-12-31" required={requiresExpiry} value={value.expiresAt} onChange={(e) => onChange({ ...value, expiresAt: e.target.value })} />
      </div>
    </div>
  );
}
const toInput = (v: { issuer: string; issuedAt: string; expiresAt: string }) => ({
  issuingEntityName: v.issuer.trim() || null, issuedAt: v.issuedAt || null, expiresAt: v.expiresAt || null,
});

/** /profesional/cartera/nueva — añadir una credencial. Los tipos restringidos (Ley 300, antecedentes) no se ofrecen. */
export function WalletNewCredentialPage() {
  const navigate = useNavigate();
  const { show } = useToast();
  const { state, problem: loadProblem } = useWallet();
  const [types, setTypes] = useState<WalletType[] | null>(null);
  const [code, setCode] = useState("");
  const [fields, setFields] = useState({ issuer: "", issuedAt: "", expiresAt: "" });
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (state !== "ready") return;
    listWalletTypes(tokenOrThrow()).then((r) => { setTypes(r.items); setCode(r.items.find((t) => !t.restricted)?.code ?? ""); })
      .catch((e) => setProblem(walletErrorMessage(e)));
  }, [state]);
  const available = (types ?? []).filter((t) => !t.restricted);
  const restricted = (types ?? []).filter((t) => t.restricted);
  const selected = available.find((t) => t.code === code);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setSaving(true); setProblem(null);
    try {
      const { id } = await createWalletCredential(tokenOrThrow(), { credentialTypeCode: selected.code, ...toInput(fields) });
      show("Credencial añadida", "success");
      navigate(`/profesional/cartera/credenciales/${id}`, { replace: true });
    } catch (e) { setProblem(walletErrorMessage(e)); } finally { setSaving(false); }
  }
  return (
    <RequireProfile>
      <WalletGate state={state} problem={loadProblem}>
        <Header title="Añadir credencial" />
        {types === null && !problem ? <Spinner /> : (
          <form onSubmit={save} className="flex flex-col gap-4">
            <ProfessionalCard>
              <div className="flex flex-col gap-4">
                <Select label="Tipo" value={code} onChange={(e) => setCode(e.target.value)} required>
                  {available.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
                </Select>
                <CredentialFields value={fields} onChange={setFields} requiresExpiry={Boolean(selected?.requiresExpiry)} />
              </div>
            </ProfessionalCard>
            {restricted.length > 0 && (
              <div className="flex items-start gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-ivory-100)] p-4" data-testid="restricted-types">
                <Lock size={18} aria-hidden className="mt-0.5 text-[var(--color-navy-700)]" />
                <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">
                  {restricted.map((t) => t.name).join(" y ")}: todavía no se pueden cargar. Requieren una aprobación legal previa; te avisaremos cuando estén disponibles.
                </p>
              </div>
            )}
            {problem && <Problem>{problem}</Problem>}
            <div className="grid grid-cols-2 gap-3">
              <Link to="/profesional/cartera"><Button type="button" variant="secondary" size="lg" fullWidth>Cancelar</Button></Link>
              <Button type="submit" size="lg" loading={saving} disabled={!selected}>Añadir</Button>
            </div>
          </form>
        )}
      </WalletGate>
    </RequireProfile>
  );
}

/** /profesional/cartera/credenciales/:id — datos, archivos (versiones), abrir, subir y eliminar. */
export function WalletCredentialPage() {
  const { credentialId = "" } = useParams();
  const navigate = useNavigate();
  const { show } = useToast();
  const { wallet, state, problem: loadProblem, reload } = useWallet();
  const credential: WalletCredential | undefined = wallet?.credentials.find((c) => c.id === credentialId);
  const [editing, setEditing] = useState(false);
  const [fields, setFields] = useState({ issuer: "", issuedAt: "", expiresAt: "" });
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (credential) setFields({ issuer: credential.issuingEntityName ?? "", issuedAt: credential.issuedAt ?? "", expiresAt: credential.expiresAt ?? "" });
  }, [credential]);

  async function run(key: string, action: () => Promise<void>) {
    setBusy(key); setProblem(null);
    try { await action(); } catch (e) { setProblem(walletErrorMessage(e)); } finally { setBusy(null); }
  }
  const saveEdit = (event: FormEvent) => { event.preventDefault(); void run("edit", async () => { await updateWalletCredential(tokenOrThrow(), credentialId, toInput(fields)); await reload(); setEditing(false); show("Cambios guardados", "success"); }); };
  const removeCredential = () => {
    if (!window.confirm("¿Eliminar esta credencial? También se retiran los permisos con que la compartiste.")) return;
    void run("delete", async () => { await deleteWalletCredential(tokenOrThrow(), credentialId); show("Credencial eliminada", "success"); navigate("/profesional/cartera", { replace: true }); });
  };
  const onFile = (file: File | undefined) => {
    if (!file) return;
    const checked = checkWalletFile(file);
    if (!checked.ok) { setProblem(checked.message); return; }
    void run("upload", async () => { await uploadWalletFile(tokenOrThrow(), credentialId, file, checked.contentType, file.name); await reload(); show("Archivo subido", "success"); });
    if (fileInput.current) fileInput.current.value = "";
  };
  // El enlace es firmado y dura 60 s: se abre en el acto y nunca se guarda.
  const open = (fileId: string) => void run(`open-${fileId}`, async () => { const { url } = await walletDownloadUrl(tokenOrThrow(), fileId); window.open(url, "_blank", "noopener,noreferrer"); });
  const removeFile = (fileId: string) => {
    if (!window.confirm("¿Eliminar esta versión del archivo?")) return;
    void run(`del-${fileId}`, async () => { await deleteWalletFile(tokenOrThrow(), fileId); await reload(); show("Versión eliminada", "success"); });
  };

  return (
    <RequireProfile>
      <WalletGate state={state} problem={loadProblem}>
        {!credential ? (
          <><Header title="Credencial" /><ProfessionalCard><p className="text-[var(--color-text-secondary)]">No encontramos esa credencial.</p></ProfessionalCard></>
        ) : (
          <>
            <Header title={credential.type.name} />
            {editing ? (
              <form onSubmit={saveEdit} className="flex flex-col gap-4">
                <ProfessionalCard><CredentialFields value={fields} onChange={setFields} requiresExpiry={false} /></ProfessionalCard>
                <div className="grid grid-cols-2 gap-3"><Button type="button" variant="secondary" size="lg" onClick={() => setEditing(false)}>Cancelar</Button><Button type="submit" size="lg" loading={busy === "edit"}>Guardar</Button></div>
              </form>
            ) : (
              <ProfessionalCard>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[length:var(--text-small)]">
                  <dt className="text-[var(--color-text-muted)]">Emisor</dt><dd className="text-[var(--color-text-primary)]">{credential.issuingEntityName ?? "—"}</dd>
                  <dt className="text-[var(--color-text-muted)]">Emitida</dt><dd className="text-[var(--color-text-primary)]">{fmtDay(credential.issuedAt)}</dd>
                  <dt className="text-[var(--color-text-muted)]">Vence</dt><dd><ExpiryBadge expiresAt={credential.expiresAt} /></dd>
                </dl>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <Button variant="secondary" onClick={() => setEditing(true)}>Editar</Button>
                  <Button variant="danger" loading={busy === "delete"} onClick={removeCredential}>Eliminar</Button>
                </div>
              </ProfessionalCard>
            )}
            <ProfessionalCard title="Archivo" description="Se guardan la versión vigente y las 2 anteriores. PDF, JPG o PNG de hasta 10 MB.">
              {credential.files.length === 0 && <p className="text-[var(--color-text-secondary)]">Aún no subiste el archivo.</p>}
              <ul className="flex flex-col">
                {credential.files.map((f, i) => (
                  <li key={f.id} className="flex items-center gap-2 border-t border-[var(--color-border)] py-2 first:border-t-0">
                    <span className="flex-1 text-[length:var(--text-small)]">
                      <span className="block text-[var(--color-text-primary)]">Versión {f.version}{i === 0 ? " · vigente" : ""}</span>
                      <span className="block text-[var(--color-text-muted)]">{fmtWhen(f.uploadedAt)} · {fmtSize(f.sizeBytes)}{f.retentionHoldUntil ? ` · se conserva hasta ${fmtDay(f.retentionHoldUntil)}` : ""}</span>
                    </span>
                    <Button size="sm" variant="ghost" loading={busy === `open-${f.id}`} onClick={() => open(f.id)}>Abrir</Button>
                    <button type="button" aria-label={`Eliminar la versión ${f.version}`} disabled={Boolean(f.retentionHoldUntil) || busy !== null} onClick={() => removeFile(f.id)} className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-danger-700)] disabled:opacity-40"><Trash2 size={18} aria-hidden /></button>
                  </li>
                ))}
              </ul>
              {credential.type.uploadsEnabled && !credential.type.restricted ? (
                <>
                  <input ref={fileInput} type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" id="wallet-file" onChange={(e) => onFile(e.target.files?.[0])} />
                  <Button className="mt-3" fullWidth variant="secondary" icon={<Upload size={18} aria-hidden />} loading={busy === "upload"} onClick={() => fileInput.current?.click()}>{credential.files.length ? "Subir otra versión" : "Subir archivo"}</Button>
                </>
              ) : <p className="mt-3 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">La carga de este tipo todavía no está habilitada.</p>}
            </ProfessionalCard>
            {problem && <Problem>{problem}</Problem>}
          </>
        )}
      </WalletGate>
    </RequireProfile>
  );
}

/**
 * /profesional/cartera/compartir — por documento y por organización, con consentimiento explícito cada vez.
 * Restaurar un permiso = concederlo de nuevo con consentimiento nuevo (nunca implícito).
 */
export function WalletSharingPage() {
  const { show } = useToast();
  const { wallet, state, problem: loadProblem } = useWallet();
  const [grants, setGrants] = useState<WalletGrants | null>(null);
  const [form, setForm] = useState<{ credentialId: string; organizationId: string; scope: GrantScope | ""; consent: boolean }>({ credentialId: "", organizationId: "", scope: "", consent: false });
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const load = useCallback(async () => { try { setGrants(await getMyGrants(tokenOrThrow())); } catch (e) { setProblem(walletErrorMessage(e)); } }, []);
  useEffect(() => { if (state === "ready") void load(); }, [state, load]);
  const active = (grants?.grants ?? []).filter((g) => g.active);
  const byOrg = new Map<string, { name: string; items: typeof active }>();
  for (const g of active) { const e = byOrg.get(g.organizationId) ?? { name: g.organizationName, items: [] }; e.items.push(g); byOrg.set(g.organizationId, e); }
  const credentialName = (id: string) => wallet?.credentials.find((c) => c.id === id)?.type.name ?? "Credencial";

  async function grant(event: FormEvent) {
    event.preventDefault();
    if (!grants?.consentVersion || !form.consent || !form.scope) return;
    setBusy("grant"); setProblem(null);
    try {
      await createGrant(tokenOrThrow(), { credentialId: form.credentialId, organizationId: form.organizationId, scope: form.scope, consentVersion: grants.consentVersion });
      // El consentimiento se pide de nuevo para cada permiso: el formulario vuelve a quedar sin marcar.
      setForm({ credentialId: "", organizationId: "", scope: "", consent: false });
      await load(); show("Compartido", "success");
    } catch (e) { setProblem(walletErrorMessage(e)); } finally { setBusy(null); }
  }
  async function revoke(id: string) {
    setBusy(id); setProblem(null);
    try { await revokeGrant(tokenOrThrow(), id); await load(); show("Permiso retirado", "success"); }
    catch (e) { setProblem(walletErrorMessage(e)); } finally { setBusy(null); }
  }
  async function revokeAll(orgId: string, name: string) {
    if (!window.confirm(`¿Retirar todos los permisos de ${name}?`)) return;
    setBusy(`org-${orgId}`); setProblem(null);
    try { const r = await revokeOrganizationGrants(tokenOrThrow(), orgId); await load(); show(`${r.revoked} ${r.revoked === 1 ? "permiso retirado" : "permisos retirados"}`, "success"); }
    catch (e) { setProblem(walletErrorMessage(e)); } finally { setBusy(null); }
  }
  const shareable = (wallet?.credentials ?? []).filter((c) => !c.type.restricted);
  const canSubmit = Boolean(form.credentialId && form.organizationId && form.scope && form.consent);

  return (
    <RequireProfile>
      <WalletGate state={state} problem={loadProblem}>
        <Header title="Compartir con organizaciones" description="Cada organización ve solo lo que compartes con ella, documento por documento. Puedes retirarlo cuando quieras." />
        {grants === null && !problem ? <Spinner /> : grants && (
          <>
            {byOrg.size === 0 && <ProfessionalCard><p className="text-[var(--color-text-secondary)]">No compartes nada con ninguna organización.</p></ProfessionalCard>}
            {[...byOrg.entries()].map(([orgId, { name, items }]) => (
              <ProfessionalCard key={orgId} title={name}>
                <ul className="flex flex-col">
                  {items.map((g) => (
                    <li key={g.id} className="flex items-center gap-2 border-t border-[var(--color-border)] py-2 first:border-t-0">
                      <span className="flex-1 text-[length:var(--text-small)]">
                        <span className="block text-[var(--color-text-primary)]">{g.credentialType?.name ?? credentialName(g.credentialId)}</span>
                        <span className="block text-[var(--color-text-muted)]">{SCOPE_LABELS[g.scope].title} · desde {fmtWhen(g.grantedAt)}</span>
                      </span>
                      <Button size="sm" variant="ghost" loading={busy === g.id} onClick={() => void revoke(g.id)}>Retirar</Button>
                    </li>
                  ))}
                </ul>
                <Button className="mt-3" fullWidth variant="secondary" loading={busy === `org-${orgId}`} onClick={() => void revokeAll(orgId, name)}>Retirar todo a esta organización</Button>
              </ProfessionalCard>
            ))}

            {!grants.sharingAvailable ? (
              <ProfessionalCard><p className="text-[var(--color-text-secondary)]" data-testid="sharing-unavailable">Compartir todavía no está disponible. Lo que ya compartiste se puede consultar y retirar.</p></ProfessionalCard>
            ) : grants.organizations.length === 0 ? (
              <ProfessionalCard><p className="text-[var(--color-text-secondary)]">Solo puedes compartir con organizaciones con las que trabajas ahora.</p></ProfessionalCard>
            ) : (
              <form onSubmit={grant} className="flex flex-col gap-4">
                <ProfessionalCard title="Compartir un documento">
                  <div className="flex flex-col gap-4">
                    <Select label="Credencial" required value={form.credentialId} onChange={(e) => setForm({ ...form, credentialId: e.target.value, consent: false })}>
                      <option value="">Elige una credencial</option>
                      {shareable.map((c) => <option key={c.id} value={c.id}>{c.type.name}</option>)}
                    </Select>
                    <Select label="Organización" required value={form.organizationId} onChange={(e) => setForm({ ...form, organizationId: e.target.value, consent: false })}>
                      <option value="">Elige una organización</option>
                      {grants.organizations.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                    </Select>
                    <fieldset className="flex flex-col gap-2">
                      <legend className="mb-1 text-[length:var(--text-small)] font-medium text-[var(--color-text-primary)]">Qué pueden ver</legend>
                      {(Object.keys(SCOPE_LABELS) as GrantScope[]).map((s) => (
                        <label key={s} className="flex min-h-12 cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] p-3">
                          <input type="radio" name="scope" value={s} checked={form.scope === s} onChange={() => setForm({ ...form, scope: s, consent: false })} className="mt-1" />
                          <span><span className="block font-medium text-[var(--color-text-primary)]">{SCOPE_LABELS[s].title}</span><span className="block text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{SCOPE_LABELS[s].text}</span></span>
                        </label>
                      ))}
                    </fieldset>
                    <label className="flex min-h-12 cursor-pointer items-start gap-3">
                      <input type="checkbox" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} className="mt-1" data-testid="consent" />
                      <span className="text-[length:var(--text-small)] text-[var(--color-text-primary)]">
                        Autorizo a esta organización a ver {form.scope === "DOCUMENT" ? "los datos y el documento" : "los datos"} de esta credencial, solo con su personal autorizado. Puedo retirarlo en cualquier momento. (Consentimiento {grants.consentVersion})
                      </span>
                    </label>
                  </div>
                </ProfessionalCard>
                <Button type="submit" size="lg" loading={busy === "grant"} disabled={!canSubmit}>Compartir</Button>
              </form>
            )}
          </>
        )}
        {problem && <Problem>{problem}</Problem>}
      </WalletGate>
    </RequireProfile>
  );
}

/** /profesional/cartera/accesos — quién abrió qué y cuándo (solo el titular). */
export function WalletAccessLogPage() {
  const { wallet, state, problem: loadProblem } = useWallet();
  const [items, setItems] = useState<WalletAccessEvent[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => { if (state === "ready") getAccessLog(tokenOrThrow()).then((r) => setItems(r.items)).catch((e) => setProblem(walletErrorMessage(e))); }, [state]);
  const credentialName = (id: string | null) => (id ? wallet?.credentials.find((c) => c.id === id)?.type.name ?? "Credencial eliminada" : "—");
  return (
    <RequireProfile>
      <WalletGate state={state} problem={loadProblem}>
        <Header title="Quién abrió qué" description="Cada vez que una organización ve tus datos o abre un documento queda aquí." />
        {items === null && !problem ? <Spinner /> : items && items.length === 0 ? (
          <ProfessionalCard><p className="text-[var(--color-text-secondary)]">Nadie ha visto tus documentos.</p></ProfessionalCard>
        ) : (
          <ul className="flex flex-col gap-2">
            {items?.map((e, i) => (
              <li key={`${e.at}-${i}`} className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-[length:var(--text-small)]">
                <p className="font-medium text-[var(--color-text-primary)]">{ACCESS_ACTION_LABELS[e.action] ?? "Acceso"} · {credentialName(e.credentialId)}</p>
                <p className="text-[var(--color-text-secondary)]">{e.organizationName ?? "—"}{e.actorName ? ` · ${e.actorName}` : ""}{e.scope ? ` · ${SCOPE_LABELS[e.scope as GrantScope]?.title ?? ""}` : ""}</p>
                <p className="text-[var(--color-text-muted)]">{fmtWhen(e.at)}{e.reason ? ` · ${REVOKE_REASON_LABELS[e.reason] ?? ""}` : ""}</p>
              </li>
            ))}
          </ul>
        )}
        {problem && <Problem>{problem}</Problem>}
      </WalletGate>
    </RequireProfile>
  );
}

/** /profesional/cartera/verificaciones — revisiones documentales de las organizaciones (no son una acreditación oficial). */
export function WalletVerificationsPage() {
  const { state, problem: loadProblem } = useWallet();
  const [data, setData] = useState<{ notice: string; items: WalletVerification[] } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => { if (state === "ready") getMyVerifications(tokenOrThrow()).then(setData).catch((e) => setProblem(walletErrorMessage(e))); }, [state]);
  return (
    <RequireProfile>
      <WalletGate state={state} problem={loadProblem}>
        <Header title="Verificaciones" description={data?.notice} />
        {data === null && !problem ? <Spinner /> : data && data.items.length === 0 ? (
          <ProfessionalCard><p className="text-[var(--color-text-secondary)]">Ninguna organización ha revisado tus documentos.</p></ProfessionalCard>
        ) : (
          <ul className="flex flex-col gap-2">
            {data?.items.map((v) => (
              <li key={v.id} className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-[length:var(--text-small)]">
                <p className="font-medium text-[var(--color-text-primary)]">{v.type.name} · {VERIFICATION_STATE_LABELS[v.state ?? ""] ?? (v.decision === "approved" ? "Aceptada" : "No aceptada")}</p>
                <p className="text-[var(--color-text-secondary)]">{v.organization.name} · {v.verifiedBy.name}</p>
                <p className="text-[var(--color-text-muted)]">
                  {fmtWhen(v.verifiedAt ?? null)}
                  {v.rejectionReason ? ` · ${REJECTION_REASON_LABELS[v.rejectionReason] ?? ""}` : ""}
                  {v.invalidationReason ? ` · ${INVALIDATION_REASON_LABELS[v.invalidationReason] ?? ""}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
        {problem && <Problem>{problem}</Problem>}
      </WalletGate>
    </RequireProfile>
  );
}
