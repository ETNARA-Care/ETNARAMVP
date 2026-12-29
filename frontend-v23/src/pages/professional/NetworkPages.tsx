import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AlertTriangle, BadgeCheck, Briefcase, Building2, CalendarClock, CheckCircle2, ChevronRight, Flag, HandCoins, Info, MapPin, PauseCircle, Send, Users,
} from "lucide-react";
import { Button, Modal, Select, Textarea, useToast } from "@/components/ui";
import { getToken } from "@/auth/token";
import {
  REMUNERATION_NOTICE, REPORT_REASONS, CARE_SETTING_LABELS, acceptPayload, applicationActions, applyReady, applyToOffer, canSubmitAccept, estimateLabel,
  canReportOffer, formatMoment, formatShift, fixedMode, isGone, isModeChanged, MODE_CHANGED_MESSAGE, requirementLabel, getNetworkConsent, getOffer, getOfferLogo, identityLabel, isNetworkOff, isOffline, isOpen, listMyApplications, listOffers,
  networkErrorMessage, payLabel, reportOffer, respondToSelection, revokeApplicationConsent, shareableCredentials, statusLabel, withdrawApplication,
  type CareSetting, type NetworkApplication, type NetworkConsent, type NetworkOffer, type ReportReason,
} from "@/api/network";
import { getWallet, type WalletCredential } from "@/api/wallet";
import { safeHttpsUrl } from "@/features/professional/LegalLinks";
import { PrivacyNote, ProfessionalCard } from "@/features/professional/ProfessionalUi";
import { PUERTO_RICO_MUNICIPALITIES } from "@/features/smartmatch/municipalities";
import { BackLink, InlineError, PageTitle, StateCard, initials } from "@/features/wallet/WalletUi";
import { RequireProfile, useProfessional } from "./ProfessionalPages";
import { listPhotoShares, photoErrorMessage, setApplicationPhotoShare } from "@/api/profilePhoto";
import { useMyPhotoStatus } from "@/features/profilePhoto/useMyPhotoStatus";

/**
 * N2 · ETNARA Network — portal de la cuidadora dentro del Perfil Profesional, pestaña «Ofertas».
 * Rutas: /profesional/ofertas (Ofertas de trabajo), /ofertas/:offerId (detalle), /ofertas/:offerId/solicitar,
 * /ofertas/:offerId/reportar y /ofertas/solicitudes (Mis solicitudes).
 * Reglas: solo el municipio (nunca una dirección); la paga siempre dice «por hora» o «por turno»; identidad verificada
 * no es garantía; todo consentimiento empieza desmarcado; ninguna acción depende de la hora del teléfono (el servidor
 * decide y la pantalla muestra su respuesta). Con SHIFT_BOARD apagado el servidor responde 404 NOT_AVAILABLE → «Muy pronto».
 * No hay datos de ejemplo en este archivo: todo viene del backend.
 */

const tokenOrThrow = () => { const t = getToken(); if (!t) throw { status: 401 }; return t; };

function Spinner() {
  return <div className="flex min-h-[30vh] items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--color-navy-800)] border-t-transparent" role="status" aria-label="Cargando" /></div>;
}

type Load<T> = { state: "loading" } | { state: "off" } | { state: "error"; offline: boolean; message: string; notFound: boolean } | { state: "ready"; data: T };

/** Carga con los cuatro desenlaces que la pantalla distingue: cargando, «Muy pronto», sin conexión/error y datos. */
function useLoad<T>(fn: (token: string) => Promise<T>, key: string) {
  const [load, setLoad] = useState<Load<T>>({ state: "loading" });
  const fnRef = useRef(fn);
  useEffect(() => { fnRef.current = fn; });
  // Solo cuenta la última petición: una respuesta tardía (otro filtro, una recarga anterior) se descarta.
  const seq = useRef(0);
  const run = useCallback(async (quiet = false) => {
    const mine = ++seq.current;
    if (!quiet) setLoad({ state: "loading" });
    try { const data = await fnRef.current(tokenOrThrow()); if (mine === seq.current) setLoad({ state: "ready", data }); }
    catch (e) {
      if (mine !== seq.current) return;
      if (isNetworkOff(e)) setLoad({ state: "off" });
      else setLoad({ state: "error", offline: isOffline(e), message: networkErrorMessage(e, "No pudimos cargar la información."), notFound: isGone(e) });
    }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- la clave resume los filtros
  useEffect(() => { void run(); }, [run]);
  return { load, reload: run };
}

function SoonState() {
  return (
    <>
      <StateCard kind="soon" title="Muy pronto" text="Las ofertas de trabajo de ETNARA Network todavía no están disponibles. Te avisaremos cuando puedas usarlas." />
      <PrivacyNote />
    </>
  );
}

function ErrorState({ offline, message, onRetry }: { offline: boolean; message: string; onRetry: () => void }) {
  if (message === networkErrorMessage({ status: 401 })) {
    return <StateCard kind="error" title="Tu sesión terminó" text="Vuelve a iniciar sesión para ver las ofertas." action={<Link to="/login" className="block"><Button variant="secondary" fullWidth>Iniciar sesión</Button></Link>} />;
  }
  return (
    <StateCard kind="error" title={offline ? "Sin conexión" : "No pudimos cargar la información"}
      text={offline ? "Revisa tu conexión a internet e inténtalo de nuevo. No se envió nada." : message}
      action={<Button variant="secondary" fullWidth onClick={onRetry}>Intentar de nuevo</Button>} />
  );
}

function GoneState() {
  return <StateCard kind="empty" title="Esta oferta ya no está disponible" text="La organización la cerró o ya no recibe solicitudes."
    action={<Link to="/profesional/ofertas" className="block"><Button fullWidth variant="secondary">Ver otras ofertas</Button></Link>} />;
}

function Segmented({ active }: { active: "offers" | "mine" }) {
  const cls = (on: boolean) => `flex min-h-11 flex-1 items-center justify-center rounded-[var(--radius-md)] text-[length:var(--text-small)] font-medium ${on ? "bg-[var(--color-surface)] text-[var(--color-navy-900)] shadow-sm" : "text-[var(--color-text-secondary)]"}`;
  return (
    <nav aria-label="Secciones de ofertas" className="flex gap-1 rounded-[var(--radius-lg)] bg-[var(--color-ivory-100)] p-1">
      <Link to="/profesional/ofertas" className={cls(active === "offers")} aria-current={active === "offers" ? "page" : undefined}>Ofertas</Link>
      <Link to="/profesional/ofertas/solicitudes" className={cls(active === "mine")} aria-current={active === "mine" ? "page" : undefined} data-testid="tab-mine">Mis solicitudes</Link>
    </nav>
  );
}

/** Identidad verificada ≠ garantía: el sello siempre va con su aclaración. */
function IdentityChip({ verified, withDetail = false }: { verified: boolean; withDetail?: boolean }) {
  const { label, detail } = identityLabel(verified);
  return (
    <div className="flex flex-col gap-1">
      <span data-testid={verified ? "identity-verified" : "identity-unverified"}
        className={`inline-flex w-fit items-center gap-1 rounded-[var(--radius-pill)] px-2.5 py-0.5 text-[length:var(--text-caption)] font-medium ${verified ? "bg-[#EEF3FA] text-[var(--color-navy-800)]" : "bg-[var(--color-ivory-100)] text-[var(--color-text-secondary)]"}`}>
        {verified ? <BadgeCheck size={13} aria-hidden /> : <Info size={13} aria-hidden />} {label}
      </span>
      {withDetail && <p className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]" data-testid="identity-notice">{detail}</p>}
    </div>
  );
}

function StatusChip({ status, released = false }: { status: string; released?: boolean }) {
  // N5C: una aceptada que la organización liberó termina en CLOSED, pero no fue porque «la oferta se cerró».
  const { label, tone } = released ? { label: "Liberada por la organización", tone: "muted" } : statusLabel(status);
  const cls = tone === "success" ? "bg-[var(--color-success-100)] text-[var(--color-success-700)]"
    : tone === "action" ? "bg-[var(--color-warning-100)] text-[var(--color-navy-900)]"
    : tone === "danger" ? "bg-[var(--color-danger-100)] text-[var(--color-danger-700)]"
    : tone === "info" ? "bg-[#EEF3FA] text-[var(--color-navy-800)]" : "bg-[var(--color-ivory-100)] text-[var(--color-text-secondary)]";
  return <span data-testid="application-status" data-status={status} className={`inline-flex shrink-0 items-center rounded-[var(--radius-pill)] px-2.5 py-1 text-[length:var(--text-caption)] font-semibold ${cls}`}>{label}</span>;
}

function PayBlock({ offer, large = false }: { offer: Pick<NetworkOffer, "payType" | "payAmountCents" | "estimatedTotalCents">; large?: boolean }) {
  const estimate = estimateLabel(offer);
  return (
    <div data-testid="pay">
      <p className={`font-display leading-tight text-[var(--color-navy-900)] ${large ? "text-[1.75rem]" : "text-[1.25rem]"}`}>{payLabel(offer)}</p>
      {estimate && <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{estimate}</p>}
    </div>
  );
}

function OfferLogo({ offer, size = 44 }: { offer: Pick<NetworkOffer, "id" | "hasLogo" | "organizationName">; size?: number }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const token = getToken();
    if (!offer.hasLogo || !token) return;
    let revoked = false; let made: string | null = null;
    getOfferLogo(token, offer.id).then((blob) => { if (!revoked) { made = URL.createObjectURL(blob); setUrl(made); } }).catch(() => setUrl(null));
    return () => { revoked = true; if (made) URL.revokeObjectURL(made); };
  }, [offer.id, offer.hasLogo]);
  return (
    <span style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-md)] bg-[var(--color-ivory-100)] font-medium text-[var(--color-navy-800)]">
      {url ? <img src={url} alt="" className="h-full w-full object-contain" /> : initials(offer.organizationName)}
    </span>
  );
}

function Meta({ icon: Icon, children }: { icon: typeof MapPin; children: ReactNode }) {
  return <p className="flex items-start gap-2 text-[length:var(--text-small)] text-[var(--color-text-secondary)]"><Icon size={16} aria-hidden className="mt-0.5 shrink-0 text-[var(--color-navy-700)]" /><span>{children}</span></p>;
}

// ------------------------------------------------------------------------------------------------ 1 · lista
/** /profesional/ofertas — «Ofertas de trabajo». */
export function NetworkOffersPage() {
  const [municipality, setMunicipality] = useState("");
  const [careSetting, setCareSetting] = useState<CareSetting | "">("");
  const [compatibleOnly, setCompatibleOnly] = useState(false);
  const { load, reload } = useLoad((t) => listOffers(t, { municipality: municipality || null, careSetting: careSetting || null, compatibleOnly }), `${municipality}|${careSetting}|${compatibleOnly}`);
  const filtered = Boolean(municipality || careSetting || compatibleOnly);

  return (
    <RequireProfile>
      <PageTitle title="Ofertas de trabajo" description="Turnos publicados por organizaciones de cuidado en Puerto Rico." />
      {load.state === "off" ? <SoonState /> : (
        <>
          <Segmented active="offers" />
          <section aria-label="Filtros" className="grid grid-cols-2 gap-2">
            <Select label="Municipio" value={municipality} onChange={(e) => setMunicipality(e.target.value)} data-testid="filter-municipality">
              <option value="">Todos</option>
              {PUERTO_RICO_MUNICIPALITIES.map((m) => <option key={m} value={m}>{m}</option>)}
            </Select>
            <Select label="Lugar de trabajo" value={careSetting} onChange={(e) => setCareSetting(e.target.value as CareSetting | "")} data-testid="filter-setting">
              <option value="">Todos</option>
              {(Object.keys(CARE_SETTING_LABELS) as CareSetting[]).map((k) => <option key={k} value={k}>{CARE_SETTING_LABELS[k]}</option>)}
            </Select>
            <label className="col-span-2 flex min-h-11 cursor-pointer items-center gap-3 text-[length:var(--text-small)] text-[var(--color-text-primary)]">
              <input type="checkbox" checked={compatibleOnly} onChange={(e) => setCompatibleOnly(e.target.checked)} className="h-5 w-5 accent-[var(--color-navy-800)]" data-testid="filter-compatible" />
              Solo las de mis municipios y horario
            </label>
          </section>
          {load.state === "loading" ? <Spinner /> : load.state === "error" ? <ErrorState offline={load.offline} message={load.message} onRetry={() => void reload()} /> : load.data.length === 0 ? (
            <StateCard kind="empty" title={filtered ? "No hay ofertas con estos filtros" : "No hay ofertas por ahora"}
              text={filtered ? "Prueba con otro municipio o quita los filtros." : "Cuando una organización publique un turno, aparecerá aquí."} />
          ) : (
            <ul className="flex flex-col gap-3" data-testid="offer-list">
              {load.data.map((o) => (
                <li key={o.id}>
                  <Link to={`/profesional/ofertas/${o.id}`} className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4" data-testid="offer-card">
                    <div className="flex items-start gap-3">
                      <OfferLogo offer={o} />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium leading-snug text-[var(--color-text-primary)]">{o.title}</p>
                        <p className="truncate text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{o.organizationName}</p>
                      </div>
                      <ChevronRight size={18} aria-hidden className="mt-1 text-[var(--color-text-secondary)]" />
                    </div>
                    <PayBlock offer={o} />
                    <div className="flex flex-col gap-1.5">
                      <Meta icon={MapPin}>{o.municipality}</Meta>
                      <Meta icon={CalendarClock}>{formatShift(o.startsAt, o.endsAt)}</Meta>
                      <Meta icon={Users}>{o.seatsLeft === 1 ? "Queda 1 plaza" : `Quedan ${o.seatsLeft} plazas`}</Meta>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <IdentityChip verified={o.identityVerified} />
                      {o.myApplicationStatus && <StatusChip status={o.myApplicationStatus} />}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">{REMUNERATION_NOTICE}</p>
        </>
      )}
    </RequireProfile>
  );
}

// ------------------------------------------------------------------------------------------------ 2 · detalle
/** /profesional/ofertas/:offerId — detalle de la oferta. */
export function NetworkOfferPage() {
  const { offerId = "" } = useParams();
  const { load, reload } = useLoad((t) => getOffer(t, offerId), offerId);
  return (
    <RequireProfile>
      <BackLink to="/profesional/ofertas" label="Ofertas de trabajo" />
      {load.state === "loading" ? <Spinner /> : load.state === "off" ? <SoonState /> : load.state === "error" ? (
        load.notFound
          ? <GoneState />
          : <ErrorState offline={load.offline} message={load.message} onRetry={() => void reload()} />
      ) : <OfferDetail offer={load.data} />}
    </RequireProfile>
  );
}

function OfferDetail({ offer: o }: { offer: NetworkOffer }) {
  return (
    <>
      <section className="flex items-start gap-3">
        <OfferLogo offer={o} size={56} />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[length:var(--text-h2)] leading-tight text-[var(--color-text-primary)]">{o.title}</h1>
          <p className="mt-0.5 flex items-center gap-1.5 text-[var(--color-text-secondary)]"><Building2 size={16} aria-hidden /> {o.organizationName}</p>
        </div>
      </section>
      <IdentityChip verified={o.identityVerified} withDetail />
      {o.compatible && <p className="text-[length:var(--text-small)] text-[var(--color-success-700)]" data-testid="compatible-note">En uno de tus municipios y dentro de tu horario.</p>}
      <ProfessionalCard>
        <p className="mb-1 flex items-center gap-1.5 text-[length:var(--text-caption)] font-medium uppercase tracking-wide text-[var(--color-text-secondary)]"><HandCoins size={14} aria-hidden /> Remuneración</p>
        <PayBlock offer={o} large />
        <p className="mt-3 rounded-[var(--radius-md)] bg-[var(--color-ivory-100)] px-3 py-2.5 text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="pay-notice">{REMUNERATION_NOTICE}</p>
      </ProfessionalCard>
      <ProfessionalCard title="El turno">
        <div className="flex flex-col gap-2">
          <Meta icon={CalendarClock}>{formatShift(o.startsAt, o.endsAt)}</Meta>
          <Meta icon={MapPin}>{o.municipality} · {CARE_SETTING_LABELS[o.careSetting] ?? o.careSetting}</Meta>
          <Meta icon={Briefcase}>{o.role}</Meta>
          <Meta icon={Users}>{o.seatsLeft === 1 ? "Queda 1 plaza" : `Quedan ${o.seatsLeft} plazas`} · recibe solicitudes hasta {formatMoment(o.expiresAt)}</Meta>
        </div>
        <p className="mt-3 text-[length:var(--text-caption)] text-[var(--color-text-secondary)]" data-testid="address-notice">Solo se muestra el municipio. ETNARA no comparte direcciones en las ofertas.</p>
        {o.description && <p className="mt-3 whitespace-pre-line text-[var(--color-text-primary)]">{o.description}</p>}
        {o.requiredCredentialCodes.length > 0 && (
          <div className="mt-3" data-testid="requirements">
            <p className="text-[length:var(--text-small)] font-medium text-[var(--color-text-primary)]">La organización pide</p>
            <ul className="mt-1 flex flex-col gap-1">
              {o.requiredCredentialCodes.map((code) => (
                <li key={code} data-code={code} className="flex items-start gap-2 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">
                  <BadgeCheck size={15} aria-hidden className="mt-0.5 shrink-0 text-[var(--color-navy-700)]" /> {requirementLabel(code)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </ProfessionalCard>
      {o.myApplicationId ? (
        <ProfessionalCard title="Ya solicitaste esta oferta">
          <div className="flex items-center justify-between gap-3">
            {o.myApplicationStatus && <StatusChip status={o.myApplicationStatus} />}
            <Link to={`/profesional/ofertas/solicitudes?solicitud=${o.myApplicationId}`} className="inline-flex min-h-11 items-center text-[length:var(--text-small)] font-medium text-[var(--color-navy-800)] underline underline-offset-2">Ver mi solicitud</Link>
          </div>
        </ProfessionalCard>
      ) : (
        <Link to={`/profesional/ofertas/${o.id}/solicitar`} className="block"><Button size="lg" fullWidth icon={<Send size={18} />} data-testid="apply-button">Solicitar esta oferta</Button></Link>
      )}
      <Link to={`/profesional/ofertas/${o.id}/reportar`} className="inline-flex min-h-11 items-center justify-center gap-1.5 text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="report-link">
        <Flag size={15} aria-hidden /> Reportar esta oferta
      </Link>
    </>
  );
}

// ------------------------------------------------------------------------------------------------ 3 · solicitar
/** /profesional/ofertas/:offerId/solicitar — enviar la solicitud; incluir credenciales es opcional y nada viene marcado. */
export function NetworkApplyPage() {
  const { offerId = "" } = useParams();
  const { load, reload } = useLoad(async (t) => {
    const offer = await getOffer(t, offerId);
    // La cartera y el consentimiento son opcionales: si no están, se solicita sin credenciales.
    const [creds, consent] = await Promise.all([
      getWallet(t).then((w) => shareableCredentials(w.credentials)).catch((): WalletCredential[] => []),
      getNetworkConsent(t).catch(() => null),
    ]);
    return { offer, creds, consent };
  }, offerId);
  return (
    <RequireProfile>
      <BackLink to={`/profesional/ofertas/${offerId}`} label="Volver a la oferta" />
      {load.state === "loading" ? <Spinner /> : load.state === "off" ? <SoonState /> : load.state === "error"
        ? (load.notFound ? <GoneState /> : <ErrorState offline={load.offline} message={load.message} onRetry={() => void reload()} />)
        : <ApplyForm offer={load.data.offer} creds={load.data.creds} consent={load.data.consent} />}
    </RequireProfile>
  );
}

function ApplyForm({ offer, creds, consent }: { offer: NetworkOffer; creds: WalletCredential[]; consent: NetworkConsent | null }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [consentChecked, setConsentChecked] = useState(false);
  // 219: la foto de perfil se comparte solo si se marca, solicitud por solicitud (empieza desmarcada).
  const photo = useMyPhotoStatus();
  const [sharePhoto, setSharePhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const consentUrl = safeHttpsUrl(consent?.url);
  const consentReady = Boolean(consent?.available && consent.version && consentUrl);
  const toggle = (id: string) => { setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 10 ? s : [...s, id])); setConsentChecked(false); };

  if (offer.myApplicationId) {
    return <StateCard kind="success" title="Ya solicitaste esta oferta" action={<Link to="/profesional/ofertas/solicitudes" className="block"><Button fullWidth variant="secondary">Ver mis solicitudes</Button></Link>} />;
  }
  if (sent) {
    return (
      <StateCard kind="success" title="Solicitud enviada" text={`${offer.organizationName} la revisará. Te avisaremos si te seleccionan; tendrás 48 horas para responder.`}
        action={<Link to="/profesional/ofertas/solicitudes" className="block"><Button fullWidth>Ver mis solicitudes</Button></Link>} />
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving || !applyReady(selected, consent, consentChecked)) return;
    setSaving(true); setProblem(null);
    try {
      await applyToOffer(tokenOrThrow(), offer.id, { credentialIds: selected, consentVersion: selected.length > 0 ? consent?.version ?? null : null,
        sharePhoto: sharePhoto && photo.status?.hasPhoto === true });
      setSent(true);
    } catch (err) { setProblem(networkErrorMessage(err)); }
    finally { setSaving(false); }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <PageTitle title="Solicitar oferta" description={<>{offer.title} · {offer.organizationName}</>} />
      <ProfessionalCard><PayBlock offer={offer} /><p className="mt-1 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{offer.municipality} · {formatShift(offer.startsAt, offer.endsAt)}</p></ProfessionalCard>
      <ProfessionalCard title="Qué verá la organización" description="Tu nombre, tu perfil profesional y lo que marques abajo. Nunca tu dirección.">
        {creds.length === 0 ? (
          <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="no-credentials">No tienes credenciales para incluir. Puedes solicitar igualmente.</p>
        ) : !consentReady ? (
          <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="consent-unavailable">Incluir credenciales aún no está disponible. Puedes solicitar sin ellas.</p>
        ) : (
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-[length:var(--text-small)] font-medium text-[var(--color-text-primary)]">Credenciales para incluir (opcional)</legend>
            {creds.map((c) => (
              <label key={c.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-[var(--color-text-primary)]">
                <input type="checkbox" checked={selected.includes(c.id)} onChange={() => toggle(c.id)} className="h-5 w-5 shrink-0 accent-[var(--color-navy-800)]" data-testid="credential-checkbox" />
                <span className="flex-1">{c.type.name}{c.status === "expired" && <span className="text-[length:var(--text-caption)] text-[var(--color-danger-700)]"> · vencida</span>}</span>
              </label>
            ))}
          </fieldset>
        )}
        {selected.length > 0 && consentReady && (
          <label className="mt-3 flex min-h-11 cursor-pointer items-start gap-3 text-[var(--color-text-primary)]">
            <input type="checkbox" checked={consentChecked} onChange={(e) => setConsentChecked(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-navy-800)]" data-testid="apply-consent" />
            <span>Doy mi consentimiento para que {offer.organizationName} vea las credenciales marcadas según el <a href={consentUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-[var(--color-navy-800)] underline underline-offset-2">Consentimiento de solicitudes de ETNARA Network</a> (versión {consent?.version}). Puedo retirarlo cuando quiera.</span>
          </label>
        )}
      </ProfessionalCard>
      {!photo.off && photo.status && (
        <ProfessionalCard title="Foto de perfil (opcional)" description="No es necesaria para solicitar y no cambia tus oportunidades.">
          {photo.status.hasPhoto ? (
            <label className="flex min-h-11 cursor-pointer items-start gap-3 text-[var(--color-text-primary)]">
              <input type="checkbox" checked={sharePhoto} onChange={(e) => setSharePhoto(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-navy-800)]" data-testid="apply-share-photo" />
              <span>Compartir mi foto de perfil con {offer.organizationName} mientras esta solicitud esté activa. Puedo dejar de compartirla cuando quiera desde «Mis solicitudes».</span>
            </label>
          ) : (
            <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="apply-no-photo">No tienes foto de perfil. Si quieres, puedes añadirla en tu Perfil; no hace falta para solicitar.</p>
          )}
        </ProfessionalCard>
      )}
      <InlineError>{problem}</InlineError>
      <Button type="submit" size="lg" fullWidth icon={<Send size={18} />} loading={saving} disabled={!applyReady(selected, consent, consentChecked)} data-testid="apply-submit">Enviar solicitud</Button>
      <p className="text-center text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">Puedes retirar tu solicitud en cualquier momento desde «Mis solicitudes».</p>
    </form>
  );
}

// ------------------------------------------------------------------------------------------------ 6 · reportar
/** /profesional/ofertas/:offerId/reportar — la organización nunca sabe quién reportó. */
export function NetworkReportPage() {
  const { offerId = "" } = useParams();
  const navigate = useNavigate();
  // Desde «Mis solicitudes» se puede reportar también una oferta en pausa o vencida (el servidor lo permite).
  const fromApplications = useSearchParams()[0].get("desde") === "solicitudes";
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!reason || saving) return;
    setSaving(true); setProblem(null);
    try { await reportOffer(tokenOrThrow(), offerId, { reason, note }); setDone(true); }
    catch (err) { setProblem(networkErrorMessage(err)); }
    finally { setSaving(false); }
  }

  return (
    <RequireProfile>
      {fromApplications ? <BackLink to="/profesional/ofertas/solicitudes" label="Mis solicitudes" /> : <BackLink to={`/profesional/ofertas/${offerId}`} label="Volver a la oferta" />}
      {done ? (
        <StateCard kind="success" title="Gracias por avisar" text="ETNARA revisará la oferta. La organización no sabrá quién la reportó."
          action={<Button fullWidth variant="secondary" onClick={() => navigate(fromApplications ? "/profesional/ofertas/solicitudes" : "/profesional/ofertas")}>{fromApplications ? "Volver a mis solicitudes" : "Volver a las ofertas"}</Button>} />
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <PageTitle title="Reportar oferta" description="Tu reporte es confidencial: la organización no sabrá quién lo envió." />
          <fieldset className="flex flex-col gap-1 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <legend className="sr-only">Motivo</legend>
            <p className="mb-1 text-[length:var(--text-small)] font-medium text-[var(--color-text-primary)]">¿Qué pasa con esta oferta?</p>
            {REPORT_REASONS.map((r) => (
              <label key={r.value} className="flex min-h-11 cursor-pointer items-center gap-3 text-[var(--color-text-primary)]">
                <input type="radio" name="reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} className="h-5 w-5 accent-[var(--color-navy-800)]" data-testid="report-reason" />
                {r.label}
              </label>
            ))}
          </fieldset>
          <div>
            <Textarea label="Nota (opcional)" value={note} maxLength={300} rows={3} onChange={(e) => setNote(e.target.value)} placeholder="Cuéntanos qué viste. Sin teléfonos, correos ni datos de salud." data-testid="report-note" />
            <p className="mt-1 text-right text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">{note.length}/300</p>
          </div>
          <InlineError>{problem}</InlineError>
          <Button type="submit" size="lg" fullWidth icon={<Flag size={18} />} loading={saving} disabled={!reason} data-testid="report-submit">Enviar reporte</Button>
        </form>
      )}
    </RequireProfile>
  );
}

// ------------------------------------------------------------------------------------------------ 4 · mis solicitudes
/** Tiempo restante solo para MOSTRARLO; el botón nunca se habilita ni se bloquea con la hora del teléfono. */
function remainingHint(deadline: string | null): string | null {
  if (!deadline) return null;
  const ms = Date.parse(deadline) - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const h = Math.floor(ms / 3_600_000), m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `quedan unas ${h} h ${m} min` : `quedan unos ${m} min`;
}

/** /profesional/ofertas/solicitudes — «Mis solicitudes». */
export function NetworkApplicationsPage() {
  const [params] = useSearchParams();
  const focus = params.get("solicitud");
  const { load, reload } = useLoad(listMyApplications, "mine");
  const [, tick] = useState(0);
  // 219: qué solicitudes tienen la foto compartida ahora (si la función está apagada o falla, no se muestra nada).
  const photo = useMyPhotoStatus();
  const [shares, setShares] = useState<string[] | null>(null);
  const reloadShares = useCallback(async () => {
    const t = getToken(); if (!t) return;
    try { setShares(await listPhotoShares(t)); } catch { setShares(null); }
  }, []);
  useEffect(() => { void reloadShares(); }, [reloadShares, load.state]);
  const photoInfo = !photo.off && photo.status && shares ? { hasPhoto: photo.status.hasPhoto, shares, onChanged: reloadShares } : null;
  useEffect(() => { const id = window.setInterval(() => tick((n) => n + 1), 60_000); return () => window.clearInterval(id); }, []);
  const groups = useMemo(() => {
    if (load.state !== "ready") return null;
    return { open: load.data.filter((a) => isOpen(a.status) || a.status === "HIRED"), past: load.data.filter((a) => !isOpen(a.status) && a.status !== "HIRED") };
  }, [load]);

  return (
    <RequireProfile>
      <PageTitle title="Ofertas de trabajo" />
      {load.state === "off" ? <SoonState /> : (
        <>
          <Segmented active="mine" />
          {load.state === "loading" ? <Spinner /> : load.state === "error" ? <ErrorState offline={load.offline} message={load.message} onRetry={() => void reload()} /> : groups && load.data.length === 0 ? (
            <StateCard kind="empty" title="Aún no has enviado solicitudes" text="Cuando solicites una oferta, la verás aquí con su estado."
              action={<Link to="/profesional/ofertas" className="block"><Button fullWidth variant="secondary">Ver ofertas de trabajo</Button></Link>} />
          ) : groups && (
            <>
              {groups.open.length > 0 && (
                <section className="flex flex-col gap-3" aria-label="Solicitudes activas">
                  {groups.open.map((a) => <ApplicationCard key={a.id} a={a} focused={focus === a.id} onChanged={async () => { await reload(true); await reloadShares(); }} photo={photoInfo} />)}
                </section>
              )}
              {groups.past.length > 0 && (
                <section className="flex flex-col gap-3" aria-label="Solicitudes anteriores">
                  <h2 className="text-[length:var(--text-small)] font-medium text-[var(--color-text-secondary)]">Anteriores</h2>
                  {groups.past.map((a) => <ApplicationCard key={a.id} a={a} focused={focus === a.id} onChanged={() => reload(true)} photo={null} />)}
                </section>
              )}
            </>
          )}
        </>
      )}
    </RequireProfile>
  );
}

type Dialog = null | "withdraw" | "accept" | "decline" | "revoke";

type PhotoInfo = { hasPhoto: boolean; shares: string[]; onChanged: () => Promise<void> } | null;
const PHOTO_ACTIVE = ["SUBMITTED", "SHORTLISTED", "SELECTED", "ACCEPTED"];

/** 219: compartir o dejar de compartir la foto de perfil con la organización de esta solicitud. */
function PhotoShareRow({ a, photo }: { a: NetworkApplication; photo: NonNullable<PhotoInfo> }) {
  const shared = photo.shares.includes(a.id);
  const [busy, setBusy] = useState(false);
  const { show } = useToast();
  if (!PHOTO_ACTIVE.includes(a.status) || (!shared && !photo.hasPhoto)) return null;
  async function toggle() {
    setBusy(true);
    try {
      await setApplicationPhotoShare(tokenOrThrow(), a.id, !shared);
      show(shared ? `${a.organizationName} ya no puede ver tu foto.` : `${a.organizationName} puede ver tu foto mientras la solicitud esté activa.`, "success");
      await photo.onChanged();
    } catch (err) { show(photoErrorMessage(err), "danger"); }
    finally { setBusy(false); }
  }
  return (
    <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] bg-[var(--color-ivory-100)] px-3 py-2 text-[length:var(--text-small)]" data-testid="photo-share-row" data-shared={shared}>
      <span className="text-[var(--color-text-primary)]">{shared ? "Tu foto de perfil está compartida" : "Tu foto de perfil no está compartida"}</span>
      <Button size="sm" variant={shared ? "secondary" : "ghost"} loading={busy} onClick={() => void toggle()} data-testid="photo-share-toggle">{shared ? "Dejar de compartir" : "Compartir"}</Button>
    </div>
  );
}

function ApplicationCard({ a, focused, onChanged, photo }: { a: NetworkApplication; focused: boolean; onChanged: () => Promise<void>; photo: PhotoInfo }) {
  const actions = applicationActions(a);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [modeChanged, setModeChanged] = useState(false);
  // Cambio de Care/Network: mientras llega la lista nueva no se puede volver a aceptar; al llegar, el diálogo se monta de
  // cero (todo desmarcado), aunque el modo haya vuelto a ser el mismo.
  const [refreshing, setRefreshing] = useState(false);
  const [mount, setMount] = useState(0);
  async function modeChangedByServer() {
    setModeChanged(true); setRefreshing(true);
    try { await onChanged(); } finally { setMount((n) => n + 1); setRefreshing(false); }
  }
  const hint = a.status === "SELECTED" ? remainingHint(a.acceptanceDeadline) : null;
  return (
    <article id={`solicitud-${a.id}`} data-testid="application-card" data-status={a.status}
      className={`flex flex-col gap-3 rounded-[var(--radius-lg)] border bg-[var(--color-surface)] p-4 ${focused ? "border-[var(--color-navy-700)] ring-2 ring-[var(--color-navy-700)]/20" : "border-[var(--color-border)]"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium leading-snug text-[var(--color-text-primary)]">{a.title}</p>
          <p className="truncate text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{a.organizationName}</p>
        </div>
        <StatusChip status={a.status} released={!!a.release} />
      </div>
      <PayBlock offer={a} />
      <div className="flex flex-col gap-1.5">
        <Meta icon={MapPin}>{a.municipality}</Meta>
        <Meta icon={CalendarClock}>{formatShift(a.startsAt, a.endsAt)}</Meta>
      </div>
      {a.release && (
        <p className="rounded-[var(--radius-md)] bg-[var(--color-ivory-100)] px-3 py-2.5 text-[length:var(--text-small)] text-[var(--color-text-primary)]" data-testid="release-notice">
          La organización liberó esta solicitud el {formatMoment(a.release.releasedAt)}. Motivo: <strong>{a.release.reasonLabel}</strong>. Ya no tiene acceso a las credenciales que compartiste; tus documentos siguen en tu Wallet.
        </p>
      )}
      {a.offerPaused && isOpen(a.status) && (
        <p className="flex items-start gap-2 rounded-[var(--radius-md)] bg-[var(--color-warning-100)] px-3 py-2.5 text-[length:var(--text-small)] text-[var(--color-text-primary)]" data-testid="paused-notice">
          <PauseCircle size={16} aria-hidden className="mt-0.5 shrink-0 text-[var(--color-warning-700)]" /> {a.status === "SELECTED" ? "La oferta está en pausa. No puedes aceptarla por ahora; sí puedes rechazar la selección o retirar tu solicitud." : "La oferta está en pausa. Puedes retirar tu solicitud."}
        </p>
      )}
      {a.status === "SELECTED" && (
        <div className="rounded-[var(--radius-md)] bg-[var(--color-ivory-100)] px-3 py-2.5 text-[length:var(--text-small)] text-[var(--color-text-primary)]" data-testid="deadline">
          <p className="font-medium">Responde antes del {formatMoment(a.acceptanceDeadline)} (hora de Puerto Rico)</p>
          {hint && <p className="text-[var(--color-text-secondary)]">Según la hora de tu teléfono, {hint}. El plazo lo controla ETNARA.</p>}
        </div>
      )}
      {a.status === "ACCEPTED" && (
        <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">
          {fixedMode(a) === "IN_ETNARA" ? "Aceptaste unirte. La organización debe confirmar la contratación."
            : `Compartiste: ${[a.sharePhone && "teléfono", a.shareEmail && "correo"].filter(Boolean).join(" y ") || "nada de contacto"}. La organización debe confirmar la contratación.`}
        </p>
      )}
      {a.status === "HIRED" && (
        <p className="flex items-start gap-2 text-[length:var(--text-small)] text-[var(--color-success-700)]"><CheckCircle2 size={16} aria-hidden className="mt-0.5 shrink-0" />
          {fixedMode(a) === "IN_ETNARA" ? "Ya eres parte del equipo en ETNARA Care. Encontrarás el turno en tu portal de cuidador." : "La organización te contactará con lo que compartiste para coordinar el turno."}
        </p>
      )}
      {photo && <PhotoShareRow a={a} photo={photo} />}
      {(actions.accept || actions.decline || actions.withdraw || actions.revokeConsent) && (
        <div className="flex flex-col gap-2">
          {actions.accept && <Button fullWidth onClick={() => setDialog("accept")} data-testid="accept-button">Aceptar la selección</Button>}
          {actions.decline && <Button fullWidth variant="secondary" onClick={() => setDialog("decline")} data-testid="decline-button">Rechazar la selección</Button>}
          {actions.revokeConsent && <Button fullWidth variant="secondary" onClick={() => setDialog("revoke")} data-testid="revoke-button">Retirar mi consentimiento</Button>}
          {actions.withdraw && <Button fullWidth variant="ghost" onClick={() => setDialog("withdraw")} data-testid="withdraw-button">Retirar solicitud</Button>}
        </div>
      )}
      {/* cg_report (198) solo acepta ofertas publicadas, en pausa o vencidas: en las demás no se ofrece. */}
      {canReportOffer(a.offerStatus) && <Link to={`/profesional/ofertas/${a.offerId}/reportar?desde=solicitudes`} className="inline-flex min-h-11 items-center gap-1.5 self-start text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="report-from-application">
        <Flag size={15} aria-hidden /> Reportar esta oferta
      </Link>}
      <p className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">Enviada el {formatMoment(a.createdAt)}{a.credentialsIncluded > 0 ? ` · ${a.credentialsIncluded} ${a.credentialsIncluded === 1 ? "credencial incluida" : "credenciales incluidas"}` : ""}</p>
      {/* Si el servidor dice que cambió Care/Network, se recarga la lista y el diálogo se vuelve a montar con todo desmarcado. */}
      {dialog === "accept" && actions.accept && <AcceptDialog key={`${a.careAndNetwork}-${mount}`} a={a} modeChanged={modeChanged} refreshing={refreshing}
        onModeChanged={() => void modeChangedByServer()} onClose={() => { setDialog(null); setModeChanged(false); }} onDone={() => void onChanged()} />}
      {(dialog === "withdraw" || dialog === "decline" || dialog === "revoke") && <ConfirmDialog kind={dialog} a={a} onClose={() => setDialog(null)} onDone={() => void onChanged()} />}
    </article>
  );
}

function AcceptDialog({ a, modeChanged, refreshing, onModeChanged, onClose, onDone }: { a: NetworkApplication; modeChanged: boolean; refreshing: boolean; onModeChanged: () => void; onClose: () => void; onDone: () => void }) {
  const { profile } = useProfessional();
  const { show } = useToast();
  const [join, setJoin] = useState(false);
  const [phone, setPhone] = useState(false);
  const [email, setEmail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const hasPhone = Boolean(profile?.contactPhone);

  async function confirm() {
    if (saving || refreshing || !canSubmitAccept(a, { join })) return;
    setSaving(true); setProblem(null);
    try {
      await respondToSelection(tokenOrThrow(), a.id, acceptPayload(a, { join, phone, email }));
      show("Aceptaste la selección", "success");
      onClose(); onDone();
    } catch (err) {
      if (isModeChanged(err)) { setSaving(false); onModeChanged(); return; }
      setProblem(networkErrorMessage(err));
    }
    finally { setSaving(false); }
  }

  return (
    <Modal open onClose={onClose} sheetOnMobile title="Aceptar la selección"
      footer={<Button fullWidth loading={saving || refreshing} disabled={refreshing || !canSubmitAccept(a, { join })} onClick={() => void confirm()} data-testid="accept-confirm">Aceptar</Button>}>
      <div className="flex flex-col gap-3 text-[var(--color-text-primary)]">
        {modeChanged && <p role="status" className="rounded-[var(--radius-md)] bg-[var(--color-warning-100)] px-3 py-2.5 text-[length:var(--text-small)] text-[var(--color-text-primary)]" data-testid="mode-changed">{MODE_CHANGED_MESSAGE}</p>}
        <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{a.title} · {a.organizationName} · {payLabel(a)}</p>
        {a.careAndNetwork ? (
          <>
            <p className="text-[length:var(--text-small)]">{a.organizationName} trabaja con ETNARA Care. Si te confirma, te unirás a su equipo y verás el turno en tu portal de cuidador.</p>
            <label className="flex min-h-11 cursor-pointer items-start gap-3">
              <input type="checkbox" checked={join} onChange={(e) => setJoin(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-navy-800)]" data-testid="join-checkbox" />
              <span>Acepto unirme a {a.organizationName} en ETNARA Care cuando confirme la contratación.</span>
            </label>
          </>
        ) : (
          <>
            <p className="text-[length:var(--text-small)]">{a.organizationName} no usa ETNARA Care. Elige qué datos de contacto quieres compartir para coordinar (opcional).</p>
            <label className={`flex min-h-11 items-start gap-3 ${hasPhone ? "cursor-pointer" : "opacity-60"}`}>
              <input type="checkbox" checked={phone} disabled={!hasPhone} onChange={(e) => setPhone(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-navy-800)]" data-testid="share-phone" />
              <span>Compartir mi teléfono de contacto{!hasPhone && <> — <Link to="/profesional/perfil/datos" className="font-medium text-[var(--color-navy-800)] underline underline-offset-2">añádelo en tu perfil</Link></>}</span>
            </label>
            <label className="flex min-h-11 cursor-pointer items-start gap-3">
              <input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-navy-800)]" data-testid="share-email" />
              <span>Compartir mi correo electrónico</span>
            </label>
          </>
        )}
        <p className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">Puedes retirar este consentimiento después de aceptar. ETNARA no es tu empleador.</p>
        <InlineError>{problem}</InlineError>
      </div>
    </Modal>
  );
}

const CONFIRM: Record<"withdraw" | "decline" | "revoke", { title: string; text: (a: NetworkApplication) => string; button: string; done: string }> = {
  withdraw: { title: "Retirar solicitud", text: (a) => `${a.organizationName} dejará de ver tu solicitud. No podrás volver a solicitar esta misma oferta.`, button: "Retirar solicitud", done: "Solicitud retirada" },
  decline: { title: "Rechazar la selección", text: (a) => `Le diremos a ${a.organizationName} que no aceptas este turno. No podrás deshacerlo.`, button: "Rechazar", done: "Rechazaste la selección" },
  revoke: { title: "Retirar mi consentimiento", text: (a) => fixedMode(a) === "IN_ETNARA"
    ? `Retirarás tu aceptación para unirte a ${a.organizationName}. La solicitud quedará retirada y, si compartiste tu foto, dejará de verla.`
    : `${a.organizationName} dejará de ver el contacto y la foto que compartiste.`, button: "Retirar consentimiento", done: "Consentimiento retirado" },
};

function ConfirmDialog({ kind, a, onClose, onDone }: { kind: "withdraw" | "decline" | "revoke"; a: NetworkApplication; onClose: () => void; onDone: () => void }) {
  const { show } = useToast();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const c = CONFIRM[kind];
  async function confirm() {
    if (saving) return;
    setSaving(true); setProblem(null);
    try {
      const t = tokenOrThrow();
      if (kind === "withdraw") await withdrawApplication(t, a.id);
      else if (kind === "decline") await respondToSelection(t, a.id, { accept: false });
      else await revokeApplicationConsent(t, a.id);
      show(c.done, "success");
      onClose(); onDone();
    } catch (err) { setProblem(networkErrorMessage(err)); }
    finally { setSaving(false); }
  }
  return (
    <Modal open onClose={onClose} sheetOnMobile title={c.title}
      footer={<div className="flex w-full flex-col gap-2"><Button fullWidth variant="danger" loading={saving} onClick={() => void confirm()} data-testid="confirm-action">{c.button}</Button><Button fullWidth variant="ghost" onClick={onClose}>Cancelar</Button></div>}>
      <div className="flex flex-col gap-3">
        <p className="flex items-start gap-2 text-[var(--color-text-primary)]"><AlertTriangle size={18} aria-hidden className="mt-0.5 shrink-0 text-[var(--color-warning-700)]" /> {c.text(a)}</p>
        <InlineError>{problem}</InlineError>
      </div>
    </Modal>
  );
}
