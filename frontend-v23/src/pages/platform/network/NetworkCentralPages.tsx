/**
 * N4 · ETNARA Network en ETNARA Central (C1–C3, C6–C8). Solo administradores de plataforma (PlatformGuard en la ruta y
 * 403 PLATFORM_ADMIN_REQUIRED en el servidor). Decisiones siempre individuales, con su efecto y confirmación explícita.
 * Las rutas de Central no dependen de SHIFT_BOARD: el interruptor no protege nada de lo que se hace aquí.
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, BadgeCheck, Briefcase, CalendarClock, ChevronLeft, ChevronRight, Info, Flag, Gauge, History, MapPin, RefreshCw, ShieldCheck, Users, Wallet } from "lucide-react";
import { Button, Card, Input, Select, useToast } from "@/components/ui";
import { getToken } from "@/auth/token";
import { listPlatformOrganizations } from "@/api/platformOrganizations";
import {
  CENTRAL_OFFER_STATUSES, NO_SESSION, NOTE_WARNING, STORED_STATE_NOTICE, validUuid, OFFER_REASON_NOT_STORED, SETTINGS_RANGES, SWITCH_NOTICE, SWITCH_NOTICE_SHORT, REPORT_STATUS_LABELS,
  centralIndicators, centralOfferAction, centralOfferActions, centralPayLabel, dismissedEffect, formatInstant, formatReportDay,
  getCentralSettings, groupReports, CENTRAL_MESSAGES, isTruncated, listCentralOffers, listCentralReports, offerStatusLabel, pausedLabel,
  OFFER_TONE, putCentralSettings, redactReporterNote, reportReasonLabel, reportStatusLabel, reviewCentralReport, settingsPayload, settingsProblems,
  upheldEffect, centralErrorMessage, getCentralSettingsFull, getCentralOffer, listCentralAudit, REASON_STORED, reasonContactProblem, NO_CAPABILITIES,
  auditTitle, auditReasonText, settingsChangeText, closedByLabel, AUDIT_SOURCES, formatDay, listCentralOffersPage, listCentralReportsPage, listIdentityExpiring,
  REASON_CODES_NOTE, IDENTITY_ALERT_LABELS, AUDIT_SOURCE_ORGANIZATION, auditResultLabel, daysLeftText, daysLeftTone, AUDIT_LATE_ROWS, type ReasonChoice, type ReasonDecision, type AuditItem, type CentralOffer, type CentralReport, type CentralSettings, type Indicator, type OfferActionOption, type ReportStatus, type SettingsKey,
} from "@/api/networkCentral";
import { formatMoment } from "@/api/networkRules";
import { CentralConfirm, Chip, InlineError, LoadError, Loading, Notice, TruncatedNotice } from "@/features/platform/network/centralUi";
import { CentralCapabilitiesContext, CentralCapabilitiesReloadContext, useCentralCapabilities, useReloadCentralCapabilities } from "@/features/platform/network/centralCapabilities";
import { useCentralLoad } from "@/features/platform/network/useCentralLoad";
import { usePagedCentral } from "@/features/platform/network/usePagedCentral";

const BASE = "/platform/network";
const TABS = [
  { to: BASE, end: true, label: "Resumen", icon: Gauge },
  { to: `${BASE}/ofertas`, end: false, label: "Ofertas", icon: Briefcase },
  { to: `${BASE}/reportes`, end: false, label: "Reportes", icon: Flag },
  { to: `${BASE}/limites`, end: false, label: "Límites", icon: ShieldCheck },
  { to: `${BASE}/auditoria`, end: false, label: "Auditoría", icon: History },
  // 214 (A5): solo si el backend lo admite.
  { to: `${BASE}/identidades`, end: false, label: "Identidades", icon: BadgeCheck, needs: "identityExpiring" },
] as const;

// ------------------------------------------------------------------------------------------------ marco de la sección
export function NetworkCentralLayout() {
  // N5A: capacidades del backend. Solo una respuesta correcta SIN `capabilities` significa «backend anterior» (N4);
  // si la lectura falla, no se adivina: se muestra el error con reintento (nunca se cae en silencio al modo N4).
  const caps = useCentralLoad(async (t) => (await getCentralSettingsFull(t)).capabilities, []);
  return (
    <CentralCapabilitiesReloadContext.Provider value={() => void caps.reload()}>
    <CentralCapabilitiesContext.Provider value={caps.data ?? NO_CAPABILITIES}>
    <div className="min-w-0 space-y-4 md:space-y-5" data-portal-section="central-network" data-audit-v2={caps.data?.auditV2 ? "true" : "false"}>
      <section className="rounded-[var(--radius-xl)] bg-[var(--color-navy-950)] px-5 py-5 text-white md:px-8 md:py-6">
        <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-[var(--color-sage-300)]">ETNARA Central</p>
        <h1 className="mt-1.5 font-display text-[length:1.875rem] leading-none md:mt-2 md:text-[length:clamp(2rem,5vw,3.25rem)]">ETNARA Network</h1>
        <p className="mt-2 hidden max-w-[46rem] text-[length:var(--text-small)] leading-5 text-white/70 sm:block md:mt-3 md:text-sm md:leading-6">Supervisión de ofertas de trabajo, reportes y límites. La verificación de identidad y los productos de cada organización están en su ficha, en Organizaciones.</p>
      </section>
      <SectionTabs tabs={TABS.filter((t) => !("needs" in t) || caps.data?.[t.needs])} />
      <SwitchNotice />
      {caps.error ? <LoadError error={caps.error} onRetry={() => void caps.reload()} /> : caps.data ? <Outlet /> : <Loading />}
    </div>
    </CentralCapabilitiesContext.Provider>
    </CentralCapabilitiesReloadContext.Provider>
  );
}

/**
 * N5D (observación móvil 1): las pestañas siguen siendo una fila desplazable, pero se ve que hay más (degradado y flecha en
 * el borde que tiene contenido oculto) y la pestaña activa se lleva a la vista al cambiar de sección.
 */
function SectionTabs({ tabs }: { tabs: readonly { to: string; end?: boolean; label: string; icon: typeof Gauge }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const [edges, setEdges] = useState({ left: false, right: false });
  const measure = () => {
    const el = ref.current; if (!el) return;
    setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };
  useEffect(() => {
    const el = ref.current; if (!el) return;
    el.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
    measure();
    const ro = new ResizeObserver(measure); ro.observe(el);
    return () => ro.disconnect();
  }, [pathname, tabs.length]);
  const fade = "pointer-events-none absolute inset-y-0 flex w-10 items-center text-[var(--color-text-secondary)]";
  return (
    <div className="relative -mx-4 sm:mx-0" data-testid="central-tabs">
      <nav ref={ref} onScroll={measure} aria-label="Secciones de ETNARA Network" className="flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] sm:px-0 [&::-webkit-scrollbar]:hidden">
        {tabs.map(({ to, end, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `inline-flex min-h-11 shrink-0 items-center gap-2 rounded-[var(--radius-pill)] border px-4 text-[length:var(--text-small)] font-semibold ${isActive ? "border-[var(--color-navy-950)] bg-[var(--color-navy-950)] text-white" : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)]"}`}>
            <Icon size={16} aria-hidden />{label}
          </NavLink>
        ))}
      </nav>
      {edges.left && <span aria-hidden data-testid="tabs-more-left" className={`${fade} left-0 justify-start bg-gradient-to-r from-[var(--color-bg)] to-transparent pl-1`}><ChevronLeft size={18} /></span>}
      {edges.right && <span aria-hidden data-testid="tabs-more-right" className={`${fade} right-0 justify-end bg-gradient-to-l from-[var(--color-bg)] to-transparent pr-1`}><ChevronRight size={18} /></span>}
    </div>
  );
}

/**
 * N5D (observación móvil 2): el recordatorio del interruptor completo en el Resumen; en las demás secciones, una línea con
 * lo esencial y el texto completo al desplegarla (en el teléfono ocupaba unas cinco líneas antes de cada lista).
 */
function SwitchNotice() {
  const onSummary = /\/platform\/network\/?$/.test(useLocation().pathname);
  if (onSummary) return <Notice testId="switch-notice">{SWITCH_NOTICE}</Notice>;
  return (
    <details data-testid="switch-notice" className="group rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-ivory-50)] text-[length:var(--text-small)] leading-5 text-[var(--color-text-secondary)]">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 [&::-webkit-details-marker]:hidden">
        <Info size={16} aria-hidden className="shrink-0" />
        <span className="min-w-0 flex-1">{SWITCH_NOTICE_SHORT}</span>
        <ChevronRight size={16} aria-hidden className="shrink-0 transition-transform group-open:rotate-90" />
      </summary>
      <p className="px-3 pb-2.5 pl-9">{SWITCH_NOTICE}</p>
    </details>
  );
}

function SectionTitle({ title, action, children }: { title: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div className="min-w-0"><h2 className="font-display text-[var(--text-h3)] text-[var(--color-text-primary)]">{title}</h2>{children && <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{children}</p>}</div>
      {action}
    </div>
  );
}
/** Motivo de una decisión: 10–300; con auditV2 además sin datos de contacto (lo comprueba también el servidor). */
// La advertencia sobre datos personales va en la nota del diálogo; la pista muestra el contador.
const reasonField = (auditV2: boolean) => ({ label: "Motivo (10 a 300 caracteres)", check: auditV2 ? reasonContactProblem : undefined });
/** Props de motivo del diálogo: categorías (214) si el backend las admite; si no, el texto libre de N5A/N4. */
const reasonProps = (caps: { auditV2: boolean; reasonCodes: boolean }, decision: ReasonDecision, withReason = true) =>
  caps.reasonCodes ? { reasonCodes: { decision } } : withReason ? { reason: reasonField(caps.auditV2) } : {};
const LoadMore = ({ cursor, loading, error, announce, onClick, testId }: { cursor: string | null; loading: boolean; error: string | null; announce: string; onClick: () => void; testId: string }) => (
  <div className="space-y-2">
    <p className="sr-only" aria-live="polite" data-testid={`${testId}-announce`}>{announce}</p>
    {error && <InlineError>{error}</InlineError>}
    {cursor && <Button variant="secondary" data-testid={testId} loading={loading} onClick={onClick}>Cargar más</Button>}
  </div>
);
/** Lleva el foco al primer elemento nuevo, buscado por su id (no por posición: los reportes se agrupan por oferta). */
const focusNew = (list: HTMLElement | null, selector: string | null, fallback?: HTMLElement | null) => {
  requestAnimationFrame(() => {
    const visible = selector ? [...(list?.querySelectorAll<HTMLElement>(selector) ?? [])].find((e) => e.offsetParent !== null) : undefined;
    (visible ?? fallback ?? undefined)?.focus();
  });
};
const RefreshButton = ({ onClick }: { onClick: () => void }) => <Button variant="secondary" icon={<RefreshCw size={16} />} onClick={onClick}>Actualizar</Button>;

// ------------------------------------------------------------------------------------------------ C1 · Resumen
function IndicatorTile({ i, to, testId }: { i: Indicator; to?: string; testId?: string }) {
  const body = (
    <>
      <span className="block text-[length:var(--text-caption)] font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">{i.label}</span>
      <strong data-testid={testId ? `${testId}-value` : undefined} className="mt-1.5 block font-display text-2xl leading-none text-[var(--color-text-primary)]">{i.text}</strong>
      {i.partial && <span className="mt-1.5 block text-[length:var(--text-caption)] font-semibold text-[var(--color-warning-700)]">Parcial: lista truncada</span>}
    </>
  );
  const cls = "block min-w-0 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 shadow-[var(--shadow-card)] md:p-4";
  return to ? <Link to={to} data-testid={testId} className={`${cls} hover:border-[var(--color-navy-700)]`}>{body}</Link> : <div data-testid={testId} className={cls}>{body}</div>;
}

export function NetworkCentralSummaryPage() {
  const caps = useCentralCapabilities();
  const { data, error, reload } = useCentralLoad(async (t) => {
    const [offers, pending, expiring] = await Promise.all([listCentralOffers({}, t), listCentralReports("PENDING", t),
      caps.identityExpiring ? listIdentityExpiring(30, t) : Promise.resolve(null)]);
    return { offers, pending, expiring };
  }, [caps.identityExpiring]);
  if (error) return <LoadError error={error} onRetry={() => void reload()} />;
  if (!data) return <Loading />;
  const ind = centralIndicators(data.offers, data.pending);
  return (
    <div className="space-y-4">
      <SectionTitle title="Resumen" action={<RefreshButton onClick={() => void reload()} />}>Calculado en esta pantalla con las listas que ya da el servidor (sin endpoint de indicadores; ampliación A7).</SectionTitle>
      <Notice testId="stored-state">{STORED_STATE_NOTICE}</Notice>
      {ind.offersCut && <TruncatedNotice what="ofertas" />}
      {ind.reportsCut && <TruncatedNotice what="reportes pendientes" />}
      {/* N5D (observación móvil 5): con un número impar de casillas, la última ocupa la fila entera en el teléfono. */}
      <div className={`grid grid-cols-2 gap-2 md:gap-3 [&>*:last-child:nth-child(odd)]:col-span-2 md:[&>*:last-child:nth-child(odd)]:col-span-1 ${data.expiring ? "md:grid-cols-5" : "md:grid-cols-4"}`}>
        <IndicatorTile i={ind.pendingReports} to={`${BASE}/reportes`} testId="ind-pending" />
        <IndicatorTile i={ind.offersWithReports} to={`${BASE}/reportes`} testId="ind-offers-reported" />
        <IndicatorTile i={ind.countingReports} testId="ind-counting" />
        <IndicatorTile i={ind.totalOffers} to={`${BASE}/ofertas`} testId="ind-offers" />
        {data.expiring && <IndicatorTile i={{ label: "Identidades por vencer o vencidas", value: data.expiring.length, text: String(data.expiring.length), partial: data.expiring.length >= 200 }} to={`${BASE}/identidades`} testId="ind-identity-expiring" />}
      </div>
      <Card className="space-y-3">
        <h3 className="font-sans text-[length:0.9375rem] font-semibold">Ofertas por estado</h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 [&>*:last-child:nth-child(odd)]:col-span-2 sm:[&>*:last-child:nth-child(odd)]:col-span-1">
          {ind.byStatus.map((i, n) => <IndicatorTile key={i.label} i={i} to={`${BASE}/ofertas?estado=${CENTRAL_OFFER_STATUSES[n]}`} testId={`ind-status-${CENTRAL_OFFER_STATUSES[n]}`} />)}
        </div>
        {ind.pausedBy.length > 0 && (
          <div>
            <p className="mb-1.5 text-[length:var(--text-small)] font-medium">En pausa, por motivo</p>
            <ul className="divide-y divide-[var(--color-border)] rounded-[var(--radius-md)] border border-[var(--color-border)]">
              {ind.pausedBy.map((i) => <li key={i.label} className="flex items-center justify-between gap-3 px-3 py-2 text-[length:var(--text-small)]"><span>{i.label}</span><strong>{i.text}</strong></li>)}
            </ul>
          </div>
        )}
      </Card>
      <div className="grid gap-3 md:grid-cols-2">
        <Card className="space-y-2">
          <h3 className="font-sans text-[length:0.9375rem] font-semibold">Reportes pendientes por motivo</h3>
          {ind.reasons.length === 0 ? <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">No hay reportes pendientes.</p> : (
            <ul className="divide-y divide-[var(--color-border)]">{ind.reasons.map((i) => <li key={i.label} className="flex items-center justify-between gap-3 py-2 text-[length:var(--text-small)]"><span>{i.label}</span><strong>{i.text}</strong></li>)}</ul>
          )}
        </Card>
        <Card className="space-y-2">
          <h3 className="font-sans text-[length:0.9375rem] font-semibold">Actividad visible</h3>
          <ul className="divide-y divide-[var(--color-border)]">
            {[ind.organizations, ind.applications].map((i) => <li key={i.label} className="flex items-center justify-between gap-3 py-2 text-[length:var(--text-small)]"><span>{i.label}</span><strong>{i.text}</strong></li>)}
          </ul>
          <p className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">{data.expiring
            ? "No se muestran organizaciones con Network: exigiría consultar cada organización (ampliación A4). Las identidades por vencer están en «Identidades»."
            : "No se muestran organizaciones con Network ni identidades por vencer: exigiría consultar cada organización (ampliaciones A4 y A5). Se consultan en la ficha de cada una."}</p>
        </Card>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ C2 · Ofertas
function OfferRowMeta({ o }: { o: CentralOffer }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">
      <span className="inline-flex items-center gap-1"><MapPin size={14} aria-hidden />{o.municipality}</span>
      <span className="inline-flex items-center gap-1"><CalendarClock size={14} aria-hidden />{formatMoment(o.startsAt)}</span>
      <span className="inline-flex items-center gap-1"><Wallet size={14} aria-hidden />{centralPayLabel(o)}</span>
      <span className="inline-flex items-center gap-1"><Users size={14} aria-hidden />{o.applications} {o.applications === 1 ? "solicitud" : "solicitudes"} · {o.seats} {o.seats === 1 ? "plaza" : "plazas"}</span>
    </div>
  );
}
const ReportsChip = ({ n }: { n: number }) => n > 0 ? <Chip tone="danger" testId="offer-reports">{n} {n === 1 ? "reporte pendiente" : "reportes pendientes"}</Chip> : null;
const detailHref = (o: Pick<CentralOffer, "id" | "organizationId">) => `${BASE}/ofertas/${encodeURIComponent(o.id)}?organizacion=${encodeURIComponent(o.organizationId)}`;

export function NetworkCentralOffersPage() {
  const [params, setParams] = useSearchParams();
  const status = CENTRAL_OFFER_STATUSES.includes(params.get("estado") as never) ? params.get("estado") : null;
  const organizationId = validUuid(params.get("organizacion"));
  const caps = useCentralCapabilities();
  // A6 (214): con pagedLists, páginas de 50 con «Cargar más» (todas las ofertas, también las antiguas); si no, la lista de 200.
  const legacy = useCentralLoad(async (t) => (caps.pagedLists ? null : listCentralOffers({ status, organizationId }, t)), [status, organizationId, caps.pagedLists]);
  const paged = usePagedCentral((c, t) => listCentralOffersPage({ status, organizationId }, c, t), [status, organizationId], caps.pagedLists);
  const data = caps.pagedLists ? paged.items : legacy.data;
  const error = caps.pagedLists ? paged.error : legacy.error;
  const reload = caps.pagedLists ? paged.reload : legacy.reload;
  const listRef = useRef<HTMLDivElement>(null);
  const orgs = useCentralLoad((t) => listPlatformOrganizations(t), []);
  const set = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }); };
  return (
    <div className="space-y-4">
      <SectionTitle title="Ofertas publicadas" action={<RefreshButton onClick={() => void reload()} />}>Todas las ofertas que no son borradores, de la más reciente a la más antigua{caps.pagedLists ? ", de 50 en 50" : ""}. Abre una para ver sus acciones.</SectionTitle>
      <Notice testId="stored-state">{STORED_STATE_NOTICE}</Notice>
      <Card className="grid gap-3 sm:grid-cols-2">
        <Select data-testid="filter-status" label="Estado" value={status ?? ""} onChange={(e) => set("estado", e.target.value)}>
          <option value="">Todos los estados</option>
          {CENTRAL_OFFER_STATUSES.map((s) => <option key={s} value={s}>{offerStatusLabel(s)}</option>)}
        </Select>
        <Select data-testid="filter-org" label="Organización" value={organizationId ?? ""} onChange={(e) => set("organizacion", e.target.value)}
          error={orgs.error ? "No pudimos cargar la lista de organizaciones. Actualiza para intentarlo de nuevo." : undefined}>
          <option value="">Todas las organizaciones</option>
          {(orgs.data ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </Select>
      </Card>
      {error ? <LoadError error={error} onRetry={() => void reload()} /> : !data ? <Loading /> : (
        <>
          {!caps.pagedLists && isTruncated(data) && <TruncatedNotice what="ofertas" />}
          {data.length === 0 ? <Card className="py-8 text-center text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="offers-empty">No hay ofertas con estos filtros.</Card> : (
            <div ref={listRef} className="space-y-3">
              <ul className="grid gap-3 lg:hidden" data-testid="offer-cards">
                {data.map((o) => (
                  <li key={o.id}>
                    <Link to={detailHref(o)} data-testid="offer-card" data-offer-id={o.id} className="block rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]">
                      <div className="flex flex-wrap items-center gap-2"><Chip tone={OFFER_TONE[o.status] ?? "muted"}>{offerStatusLabel(o.status)}</Chip><ReportsChip n={o.pendingReports} /></div>
                      <p className="mt-2 font-semibold text-[var(--color-text-primary)]">{o.title}</p>
                      <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{o.organizationName}</p>
                      {o.pausedReason && <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-warning-700)]">{pausedLabel(o.pausedReason)}</p>}
                      <div className="mt-2"><OfferRowMeta o={o} /></div>
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)] lg:block">
                <table className="w-full text-left text-[length:var(--text-small)]" data-testid="offer-table" data-rows={data.length}>
                  <thead className="bg-[var(--color-ivory-50)] text-[var(--color-text-secondary)]"><tr>{["Oferta", "Organización", "Estado", "Inicio", "Paga", "Solicitudes", "Reportes"].map((h) => <th key={h} scope="col" className="px-3 py-2.5 font-semibold">{h}</th>)}</tr></thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {data.map((o) => (
                      <tr key={o.id} className={o.pendingReports > 0 ? "bg-[var(--color-danger-100)]/30" : ""}>
                        <td className="px-3 py-2.5"><Link to={detailHref(o)} data-offer-id={o.id} className="inline-flex min-h-11 items-center font-semibold text-[var(--color-navy-800)] underline-offset-2 hover:underline">{o.title}</Link><span className="block text-[var(--color-text-secondary)]">{o.municipality}</span></td>
                        <td className="px-3 py-2.5">{o.organizationName}</td>
                        <td className="px-3 py-2.5"><Chip tone={OFFER_TONE[o.status] ?? "muted"}>{offerStatusLabel(o.status)}</Chip>{o.pausedReason && <span className="mt-1 block text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">{pausedLabel(o.pausedReason)}</span>}</td>
                        <td className="px-3 py-2.5 whitespace-nowrap">{formatMoment(o.startsAt)}</td>
                        <td className="px-3 py-2.5 whitespace-nowrap">{centralPayLabel(o)}</td>
                        <td className="px-3 py-2.5">{o.applications} · {o.seats} {o.seats === 1 ? "plaza" : "plazas"}</td>
                        <td className="px-3 py-2.5">{o.pendingReports > 0 ? <ReportsChip n={o.pendingReports} /> : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {caps.pagedLists && <LoadMore testId="offers-more" cursor={paged.cursor} loading={paged.loadingMore} error={paged.moreError} announce={paged.announce}
                onClick={() => void paged.loadMore().then((o) => focusNew(listRef.current, o ? `[data-offer-id="${o.id}"]` : null))} />}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function NetworkCentralOfferPage() {
  const { offerId = "" } = useParams();
  const [params] = useSearchParams();
  const organizationId = validUuid(params.get("organizacion"));
  const toast = useToast();
  const [acting, setActing] = useState<OfferActionOption | null>(null);
  // Cada decisión vuelve a cargar el historial de la oferta (la nueva entrada aparece al momento).
  const [historyVersion, setHistoryVersion] = useState(0);
  const caps = useCentralCapabilities();
  // A10: con offerById se pide la oferta por id (también las antiguas fuera de las 200 más recientes); si no, se busca en la lista.
  const validOfferId = validUuid(offerId);
  const { data, error, reload } = useCentralLoad(async (t) => {
    if (!validOfferId) return [] as CentralOffer[];
    if (caps.offerById) {
      try { return [await getCentralOffer(offerId, t)]; }
      catch (e) { if ((e as { status?: number })?.status === 404 && (e as { code?: string })?.code === "NETWORK_OFFER_NOT_FOUND") return [] as CentralOffer[]; throw e; }
    }
    return listCentralOffers({ organizationId }, t);
  }, [organizationId, offerId, caps.offerById]);
  const offer = data?.find((o) => o.id === offerId) ?? null;
  const back = <Link to={`${BASE}/ofertas`} className="inline-flex min-h-11 items-center gap-1.5 text-[length:var(--text-small)] text-[var(--color-text-secondary)]"><ArrowLeft size={16} aria-hidden /> Ofertas</Link>;
  if (error) return <div className="space-y-3">{back}<LoadError error={error} onRetry={() => void reload()} /></div>;
  if (!data) return <Loading />;
  if (!offer) return (
    <div className="space-y-3">{back}
      <Card className="space-y-2 py-6 text-center" data-testid="offer-not-found">
        <p className="font-medium">No encontramos esta oferta</p>
        <p className="mx-auto max-w-[52ch] text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{caps.offerById ? "No existe o es un borrador (Central no ve borradores)." : isTruncated(data)
          ? `El servidor solo devuelve las 200 ofertas más recientes${organizationId ? " de esta organización" : ""} y esta no está entre ellas (ampliación A6, paginación).${organizationId ? "" : " Búscala filtrando por su organización."}`
          : "Puede ser un borrador (Central no ve borradores) o un enlace que ya no es válido."}</p>
      </Card>
    </div>
  );
  const actions = centralOfferActions(offer);
  async function act(reason: string, choice?: ReasonChoice) {
    const token = getToken();
    if (!token) throw NO_SESSION;
    if (!acting) return;
    await centralOfferAction(offer!.id, acting.action, choice ?? reason, token);
    const fresh = caps.offerById ? await getCentralOffer(offer!.id, token).then((o) => [o]).catch(() => null)
      : await listCentralOffers({ organizationId: offer!.organizationId }, token).catch(() => null);
    const now = fresh?.find((o) => o.id === offer!.id);
    await reload();
    setHistoryVersion((v) => v + 1);
    toast.show(now ? `Hecho. Estado actual según el servidor: ${offerStatusLabel(now.status)}${now.pausedReason ? ` (${pausedLabel(now.pausedReason)})` : ""}.` : "Hecho.", "success");
  }
  return (
    <div className="space-y-4">
      {back}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center gap-2"><Chip tone={OFFER_TONE[offer.status] ?? "muted"} testId="offer-status">{offerStatusLabel(offer.status)}</Chip><ReportsChip n={offer.pendingReports} /></div>
        <div><h2 className="font-display text-[var(--text-h3)]">{offer.title}</h2><p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{offer.organizationName}</p></div>
        {offer.pausedReason && <Notice tone="warning" testId="offer-paused-reason">{pausedLabel(offer.pausedReason)}</Notice>}
        {offer.status === "CLOSED" && closedByLabel(offer.closedReason) && <p data-testid="offer-closed-by" className="text-[length:var(--text-small)] font-medium">{closedByLabel(offer.closedReason)}</p>}
        {typeof offer.acceptedApplications === "number" && <p data-testid="offer-accepted" className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{offer.acceptedApplications} {offer.acceptedApplications === 1 ? "solicitud aceptada por la cuidadora" : "solicitudes aceptadas por la cuidadora"}</p>}
        <OfferRowMeta o={offer} />
        <dl className="grid gap-x-4 gap-y-1 text-[length:var(--text-small)] sm:grid-cols-2">
          <div><dt className="inline text-[var(--color-text-secondary)]">Publicada: </dt><dd className="inline">{formatInstant(offer.publishedAt)}</dd></div>
          <div><dt className="inline text-[var(--color-text-secondary)]">Deja de recibir solicitudes: </dt><dd className="inline">{formatInstant(offer.expiresAt)}</dd></div>
        </dl>
        {offer.pendingReports > 0 && <Link data-testid="offer-reports-link" to={`${BASE}/reportes?oferta=${encodeURIComponent(offer.id)}`} className="inline-flex min-h-11 items-center gap-1 font-semibold text-[var(--color-navy-800)]">Ver sus reportes pendientes <ChevronRight size={16} aria-hidden /></Link>}
      </Card>
      <Card className="space-y-3">
        <h3 className="font-sans text-[length:0.9375rem] font-semibold">Decisiones de ETNARA Central</h3>
        {actions.length === 0 ? <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="no-actions">No hay acciones disponibles para una oferta en este estado.</p> : (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {actions.map((a) => <Button key={a.action} data-testid={`action-${a.action}`} variant={a.danger ? "danger" : "secondary"} onClick={() => setActing(a)}>{a.label}</Button>)}
          </div>
        )}
        <p className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">Una decisión cada vez, con motivo y confirmación. Si el estado cambió desde que cargaste la página, el servidor la rechaza y se muestra el estado real.</p>
      </Card>
      {acting && (
        <CentralConfirm title={`${acting.label}: «${offer.title}»`} effect={acting.effect} conditional={acting.conditional} danger={acting.danger}
          confirmLabel={acting.label} {...reasonProps(caps, acting.action)} reasonNote={caps.reasonCodes ? REASON_CODES_NOTE : caps.auditV2 ? REASON_STORED : OFFER_REASON_NOT_STORED}
          onConfirm={act} onError={(e) => { if ((e as { code?: string })?.code === "NETWORK_ACTION_INVALID") void reload(); }} onClose={() => setActing(null)} />
      )}
      {caps.auditV2 && (
        <Card className="space-y-3" data-testid="offer-history">
          <h3 className="font-sans text-[length:0.9375rem] font-semibold">Historial de decisiones y eventos de esta oferta</h3>
          <AuditList key={historyVersion} filters={{ offerId: offer.id }} compact />
        </Card>
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ C3 · Reportes
const REPORT_TABS: ReadonlyArray<{ id: ReportStatus; label: string }> = [
  { id: "PENDING", label: "Pendientes" }, { id: "UPHELD", label: "Mantenidos" }, { id: "DISMISSED", label: "Descartados" },
];
function ReportItem({ r, onDecide }: { r: CentralReport; onDecide?: (r: CentralReport, d: "UPHELD" | "DISMISSED") => void }) {
  const note = redactReporterNote(r.note);
  return (
    <li className="space-y-2 py-3 outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-navy-700)]" tabIndex={-1} data-testid="report-item" data-report-id={r.id}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{reportReasonLabel(r.reason)}</span>
        <Chip tone={r.status === "PENDING" ? "action" : r.status === "UPHELD" ? "danger" : "muted"}>{reportStatusLabel(r.status)}</Chip>
        <Chip tone={r.countsForPause ? "info" : "muted"} testId="counts-for-pause">{r.countsForPause ? "Cuenta para retener" : "No cuenta para retener"}</Chip>
        <span className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">{formatReportDay(r.createdAt)}</span>
      </div>
      {!r.countsForPause && <p className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">Llega a Central igual, pero no suma para la retención automática (la cuenta tenía menos de 48 h al reportar).</p>}
      {note.text && (
        <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-ivory-50)] p-3" data-testid="report-note">
          <p className="mb-1 text-[length:var(--text-caption)] font-semibold text-[var(--color-text-secondary)]">Nota de quien reportó{note.redacted ? " (con datos ocultos)" : ""}</p>
          <p className="whitespace-pre-line break-words text-[length:var(--text-small)]">{note.text}</p>
        </div>
      )}
      {r.status !== "PENDING" && r.reviewedAt !== undefined && (
        <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-3 text-[length:var(--text-small)]" data-testid="report-review">
          <p className="text-[var(--color-text-secondary)]">{reportStatusLabel(r.status)} el {formatInstant(r.reviewedAt)} por {r.reviewerEmail ?? "—"}{r.reviewBatchOf ? " · en bloque con otro reporte de la misma oferta" : ""}</p>
          <p className="mt-1 break-words">{r.reviewReason ? `Motivo: ${redactReporterNote(r.reviewReason).text}` : "Sin motivo registrado (revisado antes de que el motivo fuera obligatorio)."}</p>
        </div>
      )}
      {onDecide && r.status === "PENDING" && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="danger" data-testid="uphold" onClick={() => onDecide(r, "UPHELD")}>{r.offerStatus === "CLOSED" ? "Mantener" : "Mantener (cierra la oferta)"}</Button>
          <Button variant="secondary" data-testid="dismiss" onClick={() => onDecide(r, "DISMISSED")}>Descartar</Button>
        </div>
      )}
    </li>
  );
}

/**
 * N5D (observación móvil 6): un grupo con muchos reportes muestra los dos primeros y un botón para ver el resto, para que
 * «Cargar más» no quede lejos. Tras «Cargar más» todo se muestra (el foco va al primer reporte nuevo).
 */
function GroupReports<T extends { id: string }>({ reports, render, expanded }: { reports: T[]; render: (r: T) => ReactNode; expanded: boolean }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const collapsible = reports.length > 3 && !expanded;
  const shown = collapsible && !open ? reports.slice(0, 2) : reports;
  return (
    <>
      <ul id={listId} className="divide-y divide-[var(--color-border)]">{shown.map(render)}</ul>
      {collapsible && (
        <button type="button" aria-expanded={open} aria-controls={listId} data-testid="report-group-toggle" onClick={() => setOpen(!open)}
          className="inline-flex min-h-11 items-center gap-1 text-[length:var(--text-small)] font-semibold text-[var(--color-navy-800)]">
          {open ? "Mostrar menos" : `Ver ${reports.length - 2} reportes más de esta oferta`}<ChevronRight size={16} aria-hidden className={open ? "-rotate-90" : "rotate-90"} />
        </button>
      )}
    </>
  );
}

export function NetworkCentralReportsPage() {
  const [params, setParams] = useSearchParams();
  const status = (REPORT_TABS.find((t) => t.id === params.get("estado"))?.id ?? "PENDING") as ReportStatus;
  const offerId = validUuid(params.get("oferta"));
  const toast = useToast();
  const reloadCaps = useReloadCentralCapabilities();
  const [expandAll, setExpandAll] = useState(false);
  const [deciding, setDeciding] = useState<{ r: CentralReport; d: "UPHELD" | "DISMISSED" } | null>(null);
  const caps = useCentralCapabilities();
  // Con auditV2 el filtro por oferta lo hace el servidor (también ofertas antiguas); si no, se filtra la lista.
  // A6 (214): con pagedLists, páginas de 50 con «Cargar más».
  const legacy = useCentralLoad(async (t) => (caps.pagedLists ? null : listCentralReports(status, t, caps.auditV2 ? offerId : null)), [status, caps.auditV2, caps.pagedLists, offerId]);
  const paged = usePagedCentral((c, t) => listCentralReportsPage({ status, offerId }, c, t), [status, offerId], caps.pagedLists);
  const data = caps.pagedLists ? paged.items : legacy.data;
  const error = caps.pagedLists ? paged.error : legacy.error;
  const reload = caps.pagedLists ? paged.reload : legacy.reload;
  const listRef = useRef<HTMLDivElement>(null);
  const settings = useCentralLoad((t) => getCentralSettings(t), []);
  const shown = useMemo(() => (data ?? []).filter((r) => !offerId || r.offerId === offerId), [data, offerId]);
  const groups = useMemo(() => groupReports(shown), [shown]);
  const setTab = (id: string) => { const p = new URLSearchParams(params); p.set("estado", id); setParams(p, { replace: true }); };
  const clearOffer = () => { const p = new URLSearchParams(params); p.delete("oferta"); setParams(p, { replace: true }); };
  async function decide(reason: string, choice?: ReasonChoice) {
    const token = getToken();
    if (!token) throw NO_SESSION;
    if (!deciding) return;
    await reviewCentralReport(deciding.r.id, deciding.d, token, choice ?? (caps.auditV2 ? reason : undefined));
    await reload();
    toast.show(`${deciding.d === "UPHELD" ? "Reporte mantenido. Revisa el estado de la oferta en «Ofertas»." : "Reporte descartado."}${caps.pagedLists && (paged.items?.length ?? 0) > 50 ? " La lista se actualizó desde el principio." : ""}`, "success");
  }
  return (
    <div className="space-y-4">
      <SectionTitle title="Reportes" action={<RefreshButton onClick={() => void reload()} />}>Agrupados por oferta. Quien reportó nunca aparece: el servidor no lo envía y esta pantalla no lo pide. Para proteger a quien reporta, cada reporte lleva solo su fecha (no la hora) y, dentro del mismo día, el orden no indica cuál llegó antes.</SectionTitle>
      <div role="group" aria-label="Estado de los reportes" className="flex gap-1 overflow-x-auto">
        {REPORT_TABS.map((t) => (
          <button key={t.id} type="button" aria-pressed={t.id === status} data-testid={`tab-${t.id}`} onClick={() => setTab(t.id)}
            className={`min-h-11 shrink-0 rounded-[var(--radius-pill)] border px-4 text-[length:var(--text-small)] font-semibold ${t.id === status ? "border-[var(--color-navy-950)] bg-[var(--color-navy-950)] text-white" : "border-[var(--color-border)] bg-[var(--color-surface)]"}`}>{t.label}</button>
        ))}
      </div>
      {offerId && <Notice testId="offer-filter">Solo los reportes de una oferta. <button type="button" className="min-h-11 font-semibold text-[var(--color-navy-800)] underline" onClick={clearOffer}>Ver todos</button></Notice>}
      <Notice tone="warning" testId="note-warning">{NOTE_WARNING}</Notice>
      {error ? <LoadError error={error} onRetry={() => void reload()} /> : !data ? <Loading /> : (
        <>
          {!caps.pagedLists && isTruncated(data) && <TruncatedNotice what={`reportes ${REPORT_STATUS_LABELS[status].toLowerCase()}s`} />}
          <div ref={listRef} className="space-y-4">
          {groups.length === 0 ? <Card className="py-8 text-center text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="reports-empty">{offerId && !caps.pagedLists && isTruncated(data) ? "Esta oferta no aparece entre los 200 reportes más recientes." : "No hay reportes aquí."}</Card> : groups.map((g) => (
            <Card key={g.offerId} className="space-y-1" data-testid="report-group">
              <div className="flex flex-wrap items-center gap-2"><Chip tone={OFFER_TONE[g.offerStatus] ?? "muted"}>{offerStatusLabel(g.offerStatus)}</Chip>{status === "PENDING" && <span className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">{g.reports[0].pendingForOffer} {g.reports[0].pendingForOffer === 1 ? "pendiente" : "pendientes"} · {g.countsForPause} {g.countsForPause === 1 ? "cuenta" : "cuentan"} para retener{settings.data ? ` (umbral: ${settings.data.reportPauseThreshold} personas)` : ""}{(caps.pagedLists ? paged.cursor : isTruncated(data)) ? " en lo cargado" : ""}</span>}</div>
              <h3 className="font-semibold text-[var(--color-text-primary)]">{g.offerTitle}</h3>
              <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{g.organizationName}</p>
              {caps.offerById && <Link data-testid="report-offer-link" to={`${BASE}/ofertas/${encodeURIComponent(g.offerId)}`} className="inline-flex min-h-11 items-center gap-1 text-[length:var(--text-small)] font-semibold text-[var(--color-navy-800)]">Abrir la oferta <ChevronRight size={16} aria-hidden /></Link>}
              <GroupReports reports={g.reports} expanded={expandAll} render={(r) => <ReportItem key={r.id} r={r} onDecide={status === "PENDING" ? (rr, d) => setDeciding({ r: rr, d }) : undefined} />} />
            </Card>
          ))}
          </div>
          {caps.pagedLists && <LoadMore testId="reports-more" cursor={paged.cursor} loading={paged.loadingMore} error={paged.moreError} announce={paged.announce}
            onClick={() => { setExpandAll(true); void paged.loadMore().then((r) => focusNew(listRef.current, r ? `[data-report-id="${r.id}"]` : null)); }} />}
          {status !== "PENDING" && !caps.auditV2 && <p className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">El servidor no devuelve cuándo ni quién decidió cada reporte, ni un motivo (ampliaciones A2 y A3).</p>}
        </>
      )}
      {deciding && (
        <CentralConfirm title={deciding.d === "UPHELD" ? "Mantener el reporte" : "Descartar el reporte"} danger={deciding.d === "UPHELD"}
          confirmLabel={deciding.d === "DISMISSED" ? "Descartar" : deciding.r.offerStatus === "CLOSED" ? "Mantener" : "Mantener y cerrar la oferta"}
          effect={deciding.d === "UPHELD" ? upheldEffect(deciding.r) : dismissedEffect(deciding.r, settings.data?.reportPauseThreshold ?? null)}
          {...reasonProps(caps, deciding.d, caps.auditV2)}
          reasonNote={caps.reasonCodes ? REASON_CODES_NOTE : caps.auditV2 ? REASON_STORED : "El servidor registra quién decidió, pero hoy no admite un motivo ni deja consultar la decisión (ampliaciones A2 y A3)."}
          onConfirm={decide} onError={(e) => { const c = (e as { code?: string })?.code; if (c === "NETWORK_REPORT_ALREADY_REVIEWED") void reload(); if (c === "REASON_REQUIRED") reloadCaps(); }} onClose={() => setDeciding(null)}>
          <p className="text-[length:var(--text-small)]"><strong>{deciding.r.offerTitle}</strong> · {deciding.r.organizationName}<br />Motivo del reporte: {reportReasonLabel(deciding.r.reason)}</p>
        </CentralConfirm>
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ C6 · Límites
const KEYS = Object.keys(SETTINGS_RANGES) as SettingsKey[];
const asForm = (s: CentralSettings) => Object.fromEntries(KEYS.map((k) => [k, String(s[k])])) as Record<SettingsKey, string>;

export function NetworkCentralSettingsPage() {
  const toast = useToast();
  const caps = useCentralCapabilities();
  const reloadCaps = useReloadCentralCapabilities();
  const { data, error, reload } = useCentralLoad((t) => getCentralSettings(t), []);
  const [form, setForm] = useState<Record<SettingsKey, string> | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  if (error) return <LoadError error={error} onRetry={() => void reload()} />;
  if (!data) return <Loading />;
  const values = form ?? asForm(data);
  const changed = KEYS.filter((k) => values[k].trim() !== String(data[k]));
  const mergeFresh = (fresh: CentralSettings) => Object.fromEntries(KEYS.map((k) => [k, changed.includes(k) ? values[k] : String(fresh[k])])) as Record<SettingsKey, string>;
  const changedSince = (fresh: CentralSettings) => fresh.updatedAt !== data.updatedAt || KEYS.some((k) => fresh[k] !== data[k]);
  async function review() {
    const p = settingsProblems(values);
    setProblems(p);
    if (p.length > 0 || changed.length === 0 || !data) return;
    // El PUT envía los tres valores: si otra persona los cambió desde que se cargaron, no se pisan en silencio.
    const token = getToken();
    if (!token) { setProblems(["Tu sesión terminó. Vuelve a entrar."]); return; }
    try {
      const fresh = await getCentralSettings(token);
      if (changedSince(fresh)) {
        // Se conserva solo lo que esta persona cambió; el resto toma el valor actual del servidor.
        setForm(mergeFresh(fresh));
        setProblems([`Otra persona de Central cambió los límites mientras editabas. Valores actuales: ${KEYS.map((k) => `${SETTINGS_RANGES[k].label} ${fresh[k]}`).join(" · ")}. Revisa los tuyos y vuelve a guardar.`]);
        await reload();
        return;
      }
    } catch (e) { setProblems([centralErrorMessage(e)]); return; }
    setConfirming(true);
  }
  async function save(reason: string, choice?: ReasonChoice) {
    const token = getToken();
    if (!token) throw NO_SESSION;
    // Segunda comprobación justo antes de guardar: el diálogo pudo quedar abierto mientras otra persona guardaba.
    const fresh = await getCentralSettings(token);
    if (changedSince(fresh)) {
      // Igual que al revisar: se conserva solo lo que esta persona cambió; el resto, el valor actual del servidor.
      setForm(mergeFresh(fresh));
      void reload();
      throw { status: 409, code: "NETWORK_SETTINGS_CHANGED" };
    }
    // Con auditV2 el servidor también comprueba la versión (expectedUpdatedAt) y guarda antes, después y motivo.
    await putCentralSettings(settingsPayload(values), token, caps.auditV2 ? { reason: choice ?? reason, expectedUpdatedAt: data!.updatedAt } : undefined);
    setForm(null);
    await reload();
    toast.show("Límites actualizados.", "success");
  }
  return (
    <div className="space-y-4">
      <SectionTitle title="Límites operativos">Se aplican a todas las organizaciones y cuidadoras de Network.</SectionTitle>
      <Card className="space-y-4">
        {KEYS.map((k) => (
          <Input key={k} data-testid={`limit-${k}`} label={`${SETTINGS_RANGES[k].label} (${SETTINGS_RANGES[k].min}–${SETTINGS_RANGES[k].max})`} inputMode="numeric"
            value={values[k]} onChange={(e) => setForm({ ...values, [k]: e.target.value })} hint={SETTINGS_RANGES[k].help} />
        ))}
        {problems.length > 0 && <InlineError>{problems.join(" ")}</InlineError>}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button data-testid="limits-save" disabled={changed.length === 0} onClick={() => void review()}>Revisar y guardar</Button>
          {form && <Button variant="ghost" onClick={() => { setForm(null); setProblems([]); }}>Deshacer cambios</Button>}
        </div>
        <p className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]" data-testid="limits-updated">Último cambio: {formatInstant(data.updatedAt)}. {caps.auditV2
          ? <>Cada cambio queda registrado con sus valores anteriores y nuevos, quién lo hizo y el motivo: <Link className="font-semibold text-[var(--color-navy-800)] underline" to={`${BASE}/auditoria?fuente=DECISION`}>ver en Auditoría</Link>.</>
          : "El servidor guarda quién lo hizo, pero no lo muestra ni conserva los valores anteriores (ampliación A8)."}</p>
      </Card>
      {confirming && (
        <CentralConfirm title="Cambiar límites operativos" confirmLabel="Guardar límites" onConfirm={save} onClose={() => setConfirming(false)}
          onError={(e) => { if ((e as { code?: string })?.code === "REASON_REQUIRED") reloadCaps(); }}
          {...reasonProps(caps, "SET", caps.auditV2)}
          effect={<ul className="list-disc space-y-2 pl-5">{changed.map((k) => <li key={k}><strong>{SETTINGS_RANGES[k].label}:</strong> {data[k]} → {values[k].trim()}. {SETTINGS_RANGES[k].help}</li>)}</ul>}
          reasonNote={caps.reasonCodes ? REASON_CODES_NOTE : caps.auditV2 ? REASON_STORED : "Este cambio no admite motivo y no queda historial de valores: solo el último valor, la fecha y quién lo hizo (ampliación A8)."} />
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ C7 · Auditoría disponible
const GAPS: ReadonlyArray<{ id: string; title: string; text: string }> = [
  { id: "A1", title: "Motivo de pausar, reanudar o cerrar ofertas", text: "El servidor lo exige pero no lo guarda. Solo queda que la acción ocurrió y quién la hizo, en un registro que hoy no se puede leer." },
  { id: "A2", title: "Motivo de la moderación de reportes", text: "Mantener o descartar un reporte no admite motivo." },
  { id: "A3", title: "Registro de eventos de Network", text: "La tabla de eventos existe (publicaciones, pausas, cierres, decisiones de Central), pero no hay forma de consultarla." },
  { id: "A8", title: "Historial de límites operativos", text: "Solo se conserva el último valor; no los anteriores ni el motivo del cambio." },
];
export function NetworkCentralAuditPage() {
  const caps = useCentralCapabilities();
  return caps.auditV2 ? <NetworkCentralAuditLog /> : <NetworkCentralAuditGaps />;
}

/** A3 (212): el registro de auditoría con filtros y paginación por cursor. */
function NetworkCentralAuditLog() {
  const [params, setParams] = useSearchParams();
  const caps = useCentralCapabilities();
  const fuente = AUDIT_SOURCES.some((x) => x.value === params.get("fuente")) || (caps.orgDecisions && params.get("fuente") === "ORGANIZATION") ? params.get("fuente") : null;
  const organizationId = validUuid(params.get("organizacion"));
  const desde = /^\d{4}-\d{2}-\d{2}$/.test(params.get("desde") ?? "") ? params.get("desde") : null;
  const hasta = /^\d{4}-\d{2}-\d{2}$/.test(params.get("hasta") ?? "") ? params.get("hasta") : null;
  const orgs = useCentralLoad((t) => listPlatformOrganizations(t), []);
  const set = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }); };
  // Días en hora de Puerto Rico (UTC−4, sin horario de verano): el servidor filtra por instante.
  const prDay = (d: string, end = false) => new Date(`${d}T00:00:00-04:00`).getTime() + (end ? 86400000 : 0);
  const filters = { organizationId, sources: fuente ? [fuente] : null, from: desde ? new Date(prDay(desde)).toISOString() : null, to: hasta ? new Date(prDay(hasta, true)).toISOString() : null };
  return (
    <div className="space-y-4">
      <SectionTitle title="Auditoría">Decisiones de Central con su motivo, eventos de las organizaciones y del sistema, identidad y productos. Nunca muestra quién reportó ni las acciones de las cuidadoras.</SectionTitle>
      <Card className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select data-testid="audit-source" label="Fuente" value={fuente ?? ""} onChange={(e) => set("fuente", e.target.value)}>
          <option value="">Todas</option>
          {AUDIT_SOURCES.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
          {caps.orgDecisions && <option value={AUDIT_SOURCE_ORGANIZATION.value}>{AUDIT_SOURCE_ORGANIZATION.label}</option>}
        </Select>
        <Select data-testid="audit-org" label="Organización" value={organizationId ?? ""} onChange={(e) => set("organizacion", e.target.value)}
          error={orgs.error ? "No pudimos cargar la lista de organizaciones." : undefined}>
          <option value="">Todas</option>
          {organizationId && !(orgs.data ?? []).some((o) => o.id === organizationId) && <option value={organizationId}>Organización seleccionada</option>}
          {(orgs.data ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </Select>
        <Input data-testid="audit-from" type="date" label="Desde" value={desde ?? ""} onChange={(e) => set("desde", e.target.value)} />
        <Input data-testid="audit-to" type="date" label="Hasta (incluido)" value={hasta ?? ""} onChange={(e) => set("hasta", e.target.value)} />
      </Card>
      {desde && hasta && desde > hasta
        ? <Notice tone="warning" testId="audit-range">La fecha «Desde» es posterior a «Hasta»: corrige el rango.</Notice>
        : <AuditList filters={filters} />}
    </div>
  );
}

function AuditRow({ i }: { i: AuditItem }) {
  const reason = auditReasonText(i);
  const change = settingsChangeText(i.beforeValues, i.afterValues);
  return (
    <li className="space-y-1 py-3 outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-navy-700)]" tabIndex={-1} data-testid="audit-item" data-source={i.source}>
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone={i.source === "DECISION" ? "action" : i.source === "IDENTITY" || i.source === "ORGANIZATION" ? "info" : "muted"}>{i.source === "ORGANIZATION" ? AUDIT_SOURCE_ORGANIZATION.label : AUDIT_SOURCES.find((x) => x.value === i.source)?.label ?? i.source}</Chip>
        <span className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]" data-testid="audit-when">{i.dayOnly ? formatDay(new Date(new Date(i.occurredAt).getTime() - 4 * 3600000).toISOString().slice(0, 10)) : formatInstant(i.occurredAt)}</span>
      </div>
      <p className="font-medium text-[var(--color-text-primary)]">{auditTitle(i)}{auditResultLabel(i) ? ` → ${auditResultLabel(i)}` : ""}{i.batchOfReportId ? " (en bloque)" : ""}</p>
      <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">
        {[i.organizationName, i.offerTitle].filter(Boolean).join(" · ")}{i.actorEmail ? `${i.organizationName || i.offerTitle ? " · " : ""}${i.actorEmail}` : ""}
      </p>
      {change && <p className="text-[length:var(--text-small)]" data-testid="audit-change">{change}</p>}
      {reason && <p className="break-words text-[length:var(--text-small)]" data-testid="audit-reason">{i.reason ? `Motivo: ${reason}` : reason}</p>}
      {i.offerId && i.source !== "IDENTITY" && <Link to={`${BASE}/ofertas/${encodeURIComponent(i.offerId)}`} className="inline-flex min-h-11 items-center text-[length:var(--text-small)] font-semibold text-[var(--color-navy-800)]">Abrir la oferta</Link>}
    </li>
  );
}

function AuditList({ filters, compact = false }: { filters: { organizationId?: string | null; offerId?: string | null; sources?: string[] | null; from?: string | null; to?: string | null }; compact?: boolean }) {
  const key = JSON.stringify(filters);
  const first = useCentralLoad((t) => listCentralAudit({ ...filters, limit: compact ? 20 : 50 }, t), [key]);
  // Las páginas siguientes van unidas a la respuesta EXACTA de la primera: si la primera se vuelve a pedir (otro filtro,
  // volver al anterior o recargar), se descartan, para no pegar un cursor viejo a una lista nueva (omitiría registros).
  const [more, setMore] = useState<{ base: unknown; items: AuditItem[]; cursor: string | null; late: boolean } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  // 214: explicación visible de por qué la lista volvió al principio (cursor caducado); se quita en la siguiente acción.
  const [restartNotice, setRestartNotice] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  if (first.error) return <LoadError compact error={first.error} onRetry={() => void first.reload()} />;
  if (!first.data) return <Loading className="h-24" />;
  const base = first.data;
  const extra = more && more.base === base ? more : null;
  const items = [...base.items, ...(extra?.items ?? [])];
  const cursor = extra ? extra.cursor : base.nextCursor;
  // 214 (auditAsOf): si el servidor cuenta más filas hasta la última vista que las cargadas, llegó alguna tarde.
  const late = extra ? extra.late : typeof base.countThroughLast === "number" && base.countThroughLast !== base.items.length;
  async function loadMore() {
    const token = getToken();
    if (!token) { setMoreError(centralErrorMessage(NO_SESSION)); return; }
    if (!cursor) return;
    setLoadingMore(true); setMoreError(null); setRestartNotice(null);
    const before = items.length;
    try {
      const r = await listCentralAudit({ ...filters, cursor, limit: compact ? 20 : 50 }, token);
      const total = before + r.items.length;
      const nowLate = late || (typeof r.countThroughLast === "number" && r.countThroughLast !== total);
      setMore({ base, items: [...(extra?.items ?? []), ...r.items], cursor: r.nextCursor, late: nowLate });
      setAnnounce(`Se cargaron ${r.items.length} registros más${r.nextCursor ? "" : "; no hay más"}.${nowLate && !late ? ` ${AUDIT_LATE_ROWS}` : ""}`);
      // El foco pasa a la primera fila nueva (el botón puede desaparecer en la última página).
      requestAnimationFrame(() => (listRef.current?.children[before] as HTMLElement | undefined)?.focus());
    } catch (e) {
      // 214: el «hasta» solo vale 30 minutos: se vuelve a la primera página y se dice por qué.
      if ((e as { code?: string })?.code === "NETWORK_AUDIT_CURSOR_EXPIRED") { void restart(CENTRAL_MESSAGES.NETWORK_AUDIT_CURSOR_EXPIRED, true); return; }
      setMoreError(centralErrorMessage(e));
    } finally { setLoadingMore(false); }
  }
  /** Recarga desde el principio y lleva el foco a la primera fila (el botón pulsado desaparece). */
  async function restart(message = "Lista recargada desde el principio.", visible = false) {
    setMore(null); setMoreError(null); setRestartNotice(null);
    if (!(await first.reload())) return;
    setAnnounce(message);
    if (visible) setRestartNotice(message);
    requestAnimationFrame(() => (listRef.current?.children[0] as HTMLElement | undefined)?.focus());
  }
  return (
    <div className="space-y-2" data-testid="audit-list">
      {restartNotice && <Notice tone="warning" testId="audit-restarted">{restartNotice}</Notice>}
      {late && (
        <Notice tone="warning" testId="audit-late">{AUDIT_LATE_ROWS}{" "}
          <button type="button" data-testid="audit-late-reload" className="min-h-11 font-semibold text-[var(--color-navy-800)] underline" onClick={() => void restart()}>Recargar desde el principio</button>
        </Notice>
      )}
      {items.length === 0 ? <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="audit-empty">No hay registros con estos filtros.</p> : (
        <Card className={compact ? "border-0 p-0 shadow-none" : ""}><ul ref={listRef} className="divide-y divide-[var(--color-border)]">{items.map((i) => <AuditRow key={`${i.src}|${i.key}`} i={i} />)}</ul></Card>
      )}
      <p className="sr-only" aria-live="polite" data-testid="audit-announce">{announce}</p>
      {moreError && <InlineError>{moreError}</InlineError>}
      {/* Repetido junto al botón: quien acaba de cargar más está aquí abajo, no arriba. */}
      {late && extra && (
        <Notice tone="warning" testId="audit-late-bottom">Llegaron registros a lo que ya viste.{" "}
          <button type="button" className="min-h-11 font-semibold text-[var(--color-navy-800)] underline" onClick={() => void restart()}>Recargar desde el principio</button>
        </Notice>
      )}
      {cursor && <Button variant="secondary" data-testid="audit-more" loading={loadingMore} onClick={() => void loadMore()}>Cargar más</Button>}
      <p className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">Lo más reciente primero. Lo registrado mientras navegas aparece al actualizar la página{base.asOf ? ` (esta lista llega hasta ${formatInstant(base.asOf)})` : ""}.</p>
    </div>
  );
}

/** Sin auditV2 (backend anterior): lo que se puede consultar y los huecos, como en N4. */
function NetworkCentralAuditGaps() {
  const settings = useCentralLoad((t) => getCentralSettings(t), []);
  const reports = useCentralLoad((t) => listCentralReports(null, t), []);
  const navigate = useNavigate();
  const counts = reports.data ? (["PENDING", "UPHELD", "DISMISSED"] as const).map((s) => ({ s, n: reports.data!.filter((r) => r.status === s).length })) : null;
  return (
    <div className="space-y-4">
      <SectionTitle title="Auditoría disponible">Solo lo que hoy se puede leer. Nada de esta pantalla se reconstruye ni se completa por su cuenta.</SectionTitle>
      <Card className="space-y-3" data-testid="audit-available">
        <h3 className="font-sans text-[length:0.9375rem] font-semibold">Se puede consultar</h3>
        <ul className="space-y-3 text-[length:var(--text-small)]">
          <li><strong>Identidad de cada organización:</strong> quién verificó, quién revocó y con qué motivo (hasta 20 verificaciones). Está en la ficha de cada organización.
            <div className="mt-1"><Button variant="secondary" onClick={() => navigate("/platform/organizations")}>Ir a Organizaciones</Button></div></li>
          <li><strong>Productos de cada organización:</strong> cada cambio de Care y Network con quién lo hizo y su motivo (últimos 50). También en la ficha.</li>
          <li><strong>Límites operativos:</strong> {settings.error ? "no se pudo cargar." : settings.data ? `último cambio el ${formatInstant(settings.data.updatedAt)}.` : "cargando…"}</li>
          <li data-testid="audit-reports"><strong>Estado de los reportes:</strong> {reports.error ? "no se pudo cargar." : !counts ? "cargando…" : counts.map((c) => `${c.n}${isTruncated(reports.data) ? "+" : ""} ${REPORT_STATUS_LABELS[c.s].toLowerCase()}${c.n === 1 ? "" : "s"}`).join(" · ")}{isTruncated(reports.data) && " (parcial: la lista llegó a 200)"}. Sin fecha ni autor de cada decisión.</li>
        </ul>
      </Card>
      <Card className="space-y-3" data-testid="audit-gaps">
        <h3 className="font-sans text-[length:0.9375rem] font-semibold">No se puede consultar todavía</h3>
        <ul className="space-y-3">
          {GAPS.map((g) => <li key={g.id} className="text-[length:var(--text-small)]"><Chip tone="action">{g.id}</Chip> <strong>{g.title}.</strong> {g.text}</li>)}
        </ul>
        <p className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">Son requisitos obligatorios antes de la apertura comercial de Network. Ninguno se simula en esta pantalla.</p>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ 214 · A5 Identidades por vencer
const EXPIRY_WINDOWS = [7, 30, 60, 90] as const;
export function NetworkCentralIdentitiesPage() {
  const caps = useCentralCapabilities();
  const [params, setParams] = useSearchParams();
  const days = EXPIRY_WINDOWS.find((d) => String(d) === params.get("dias")) ?? 30;
  const { data, error, reload } = useCentralLoad(async (t) => (caps.identityExpiring ? listIdentityExpiring(days, t) : null), [days, caps.identityExpiring]);
  if (!caps.identityExpiring) return <Card className="py-8 text-center text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="identities-unavailable">Este servidor todavía no tiene la lista de identidades por vencer (ampliación A5). Se consultan en la ficha de cada organización.</Card>;
  const set = (v: string) => { const p = new URLSearchParams(params); p.set("dias", v); setParams(p, { replace: true }); };
  return (
    <div className="space-y-4">
      {/* N5D (observación móvil 3): en el teléfono la primera identidad quedaba bajo el pliegue. El selector va junto al
          título, sin tarjeta, y el aviso de cómo funcionan los avisos pasa debajo de la lista. */}
      <SectionTitle title="Identidades por vencer" action={<RefreshButton onClick={() => void reload()} />}>Vencen pronto o vencieron en los últimos 30 días (fecha de Puerto Rico). Al vencer, las ofertas de la organización se pausan.</SectionTitle>
      <div className="max-w-[20rem]">
        <Select data-testid="identity-window" label="Vencen en los próximos" value={String(days)} onChange={(e) => set(e.target.value)}>
          {EXPIRY_WINDOWS.map((d) => <option key={d} value={d}>{d} días</option>)}
        </Select>
      </div>
      {error ? <LoadError error={error} onRetry={() => void reload()} /> : !data ? <Loading /> : data.length === 0
        ? <Card className="py-8 text-center text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="identities-empty">Ninguna identidad vence en los próximos {days} días ni venció en los últimos 30.</Card> : (
        <Card>
          {data.length >= 200 && <TruncatedNotice what="identidades" />}
          <ul className="divide-y divide-[var(--color-border)]" data-testid="identity-list">
            {data.map((i) => (
              <li key={i.verificationId} className="space-y-1.5 py-3" data-testid="identity-item">
                <div className="flex flex-wrap items-center gap-2">
                  <Chip tone={daysLeftTone(i.daysLeft)} testId="identity-days">{daysLeftText(i.daysLeft)}</Chip>
                  <span className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">Vigente hasta el {formatDay(i.expiresOn)}</span>
                </div>
                <p className="font-semibold text-[var(--color-text-primary)]">{i.organizationName}</p>
                <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="identity-alerts">{i.alerts.length ? `Central: ${i.alerts.map((a) => IDENTITY_ALERT_LABELS[a] ?? a).join(" · ")}` : "Central: todavía sin avisos (se envían con la tarea periódica)."}{i.orgAlerts ? ` · Organización: ${i.orgAlerts.length ? i.orgAlerts.map((a) => IDENTITY_ALERT_LABELS[a] ?? a).join(" · ") : "todavía sin avisos"}` : ""}{i.offersPausedIdentity > 0 ? ` · ${i.offersPausedIdentity} ${i.offersPausedIdentity === 1 ? "oferta pausada" : "ofertas pausadas"} por identidad` : ""}</p>
                <div className="flex flex-wrap gap-x-4">
                  <Link to={`/platform/organizations?organizacion=${encodeURIComponent(i.organizationId)}`} aria-label={`Renovar la verificación de ${i.organizationName} en Organizaciones`} className="inline-flex min-h-11 items-center gap-1 text-[length:var(--text-small)] font-semibold text-[var(--color-navy-800)]">Renovar en Organizaciones <ChevronRight size={16} aria-hidden /></Link>
                  <Link to={`${BASE}/ofertas?organizacion=${encodeURIComponent(i.organizationId)}`} aria-label={`Ver las ofertas de ${i.organizationName}`} className="inline-flex min-h-11 items-center gap-1 text-[length:var(--text-small)] font-semibold text-[var(--color-navy-800)]">Ver sus ofertas <ChevronRight size={16} aria-hidden /></Link>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Notice testId="identity-alerts-notice">ETNARA Central recibe un aviso a los 30 días, a los 7 días y al vencer; la organización, a los 30 y a los 7. Cada aviso se envía una sola vez por verificación. Para renovar, verifica de nuevo en la ficha de la organización.</Notice>
    </div>
  );
}
