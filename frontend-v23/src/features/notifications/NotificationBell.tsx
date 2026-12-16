import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { Bell, Check } from "lucide-react";
import { IconButton, Badge } from "@/components/ui";
import { useNotifications } from "./useNotifications";
import { notificationTime } from "./notificationTime";
import { isNetworkCaregiverNotice } from "@/api/networkRules";
import { isNetworkAdminNotice, networkAdminNoticeTarget } from "@/api/networkAdminRules";
import { isNetworkCentralNotice, networkCentralNoticeTarget } from "@/api/networkCentralRules";
import { AGENCY_NETWORK_BASE, canAdministerNetwork, isNetworkOnly, NETWORK_ONLY_BASE } from "@/auth/products";
import { useAuth } from "@/auth/AuthProvider";

/** Campana conectada a la bandeja real del usuario autenticado. `onDark`: cabecera oscura (ETNARA central). */
export function NotificationBell({ onDark = false }: { onDark?: boolean } = {}) {
  const [open, setOpen] = useState(false);
  // N5D (WCAG 2.4.3, 2.1.2): al abrir, el foco entra en el panel; con Esc se cierra y vuelve a la campana.
  const bellRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); bellRef.current?.focus({ preventScroll: true }); } };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open]);
  const navigate = useNavigate();
  const location = useLocation();
  const { items, unread, error, reload, markRead, markAllRead } = useNotifications();
  const { activeOrganization, organizations, roles } = useAuth();
  const { t, i18n } = useTranslation("common");
  const language = i18n.resolvedLanguage === "en" ? "en" : "es";

  async function openNotification(notification: NonNullable<typeof items>[number]) {
    await markRead(notification.id);
    setOpen(false);
    const { type, relatedEntityType: entityType, relatedEntityId: entityId, shiftId, careRecipientId, workerMembershipId } = notification;
    const portal = location.pathname.startsWith("/family")
      ? "family"
      : location.pathname.startsWith("/caregiver") ? "caregiver" : location.pathname.startsWith("/platform") ? "platform" : "agency";

    // 145 (§4): agencia sin administración activa. Central abre Organizaciones; la supervisión solo lo lee
    // (no puede restablecerla: lo hace ETNARA). Nunca menciona fotos ni retenciones.
    if (type === "PLATFORM_AGENCY_NO_ACTIVE_ADMIN") { navigate("/platform/organizations"); return; }
    if (type === "AGENCY_NO_ACTIVE_ADMIN") return;
    // N4 · nuevo reporte de una oferta de Network: Central abre los reportes pendientes de esa oferta.
    if (isNetworkCentralNotice(type)) { navigate(networkCentralNoticeTarget(entityType, entityId, type)); return; }

    // PR 5 · Wallet. La cuidadora abre su cartera (nunca un documento); la organización, su sección de credenciales.
    if (type === "WALLET_CREDENTIAL_EXPIRING" || type === "WALLET_CREDENTIAL_EXPIRED") {
      navigate(entityType === "caregiver_wallet_credential" && entityId ? `/profesional/cartera/credencial/${entityId}` : "/profesional/cartera");
      return;
    }
    if (type === "WALLET_VERIFICATION_APPROVED" || type === "WALLET_VERIFICATION_REJECTED" || type === "WALLET_VERIFICATION_ANNULLED") {
      navigate("/profesional/cartera/avisos");
      return;
    }

    // N2 · ETNARA Network (198): la cuidadora abre «Mis solicitudes», con la solicitud indicada si viene.
    // Solo los avisos de la cuidadora: los de administración de Network (N3) siguen su camino actual.
    // N3 · avisos de Network para la administración: abren la oferta o la solicitud en su portal (solo Network o agencias).
    if (isNetworkAdminNotice(type)) {
      navigate(networkAdminNoticeTarget({
        base: isNetworkOnly(activeOrganization) ? NETWORK_ONLY_BASE : AGENCY_NETWORK_BASE, activeOrganizationId: activeOrganization?.id ?? null,
        canAdminister: canAdministerNetwork(activeOrganization, roles), multipleOrganizations: organizations.length > 1,
      }, entityType, entityId));
      return;
    }
    if (type === "NETWORK_OFFER_MATCH") {
      navigate(entityType === "network_offer" && entityId ? `/profesional/ofertas/${encodeURIComponent(entityId)}` : "/profesional/ofertas");
      return;
    }
    if (isNetworkCaregiverNotice(type)) {
      navigate(entityType === "network_application" && entityId ? `/profesional/ofertas/solicitudes?solicitud=${encodeURIComponent(entityId)}` : "/profesional/ofertas/solicitudes");
      return;
    }

    // Backend 155: a newly published opportunity opens the caregiver's «Disponibles».
    if (type === "SMARTMATCH_OPPORTUNITY_PUBLISHED") { navigate("/caregiver/smartmatch"); return; }
    // SmartMatch: open the exact application (agency review) or the caregiver's own list.
    if (entityType === "smartmatch_application" && entityId) {
      if (type === "SMARTMATCH_APPLICATION_SUBMITTED") navigate(`/agency/smartmatch?application=${entityId}`);
      else navigate(`/caregiver/smartmatch?tab=mine&application=${entityId}`);
      return;
    }

    // Gate 6: arrivals, address changes and family correction requests (never carry the address).
    if ((type === "SHIFT_LATE_ARRIVAL" || type === "SHIFT_ARRIVAL_NEEDS_REVIEW" || type === "TIMESHEET_NEEDS_REVIEW") && shiftId) {
      navigate(`/agency/shifts/${shiftId}`);
      return;
    }
    // Informe de Turno F2 (128): the caregiver opens her own report.
    if ((type === "SHIFT_REPORT_READY" || type === "SHIFT_REPORT_RETURNED") && entityId) { navigate(`/caregiver/shift-reports/${entityId}`); return; }
    // Migration 113: cancellation / reassignment. A removed caregiver no longer has the shift: open her list.
    if (type === "SHIFT_CANCELLED" && shiftId) { navigate(`/caregiver/shifts/${shiftId}`); return; }
    if (type === "SHIFT_UNASSIGNED") { navigate("/caregiver/shifts"); return; }
    if (type === "FAMILY_VISIT_CANCELLED" || type === "FAMILY_CAREGIVER_CHANGED") { navigate("/family"); return; }
    // Gate 7: journey notices.
    if (type === "FAMILY_CAREGIVER_EN_ROUTE" || type === "FAMILY_CAREGIVER_DELAYED" || type === "FAMILY_CAREGIVER_ARRIVED") {
      navigate("/family");
      return;
    }
    if ((type === "SHIFT_NOT_EN_ROUTE" || type === "SHIFT_DELAY_REPORTED") && shiftId) {
      navigate(`/agency/shifts/${shiftId}`);
      return;
    }
    if (type === "SHIFT_LOCATION_CHANGED" && shiftId) {
      navigate(`/caregiver/shifts/${shiftId}`);
      return;
    }
    if (type === "LOCATION_CHANGE_REQUESTED" && careRecipientId) {
      navigate(`/agency/residents/${careRecipientId}`);
      return;
    }
    if (type === "LOCATION_CHANGE_APPROVED" || type === "LOCATION_CHANGE_REJECTED") {
      navigate("/family/profile");
      return;
    }

    if (entityType === "incident" && entityId) {
      if (portal === "family") navigate(`/family/incidents/${entityId}`);
      if (portal === "agency") navigate(`/agency/incidents/${entityId}`);
      return;
    }
    if (type.startsWith("SHIFT_ASSIGNMENT_") && shiftId) {
      navigate(portal === "caregiver" ? `/caregiver/shifts/${shiftId}` : `/agency/shifts/${shiftId}`);
      return;
    }
    if (type.startsWith("OPEN_SHIFT_")) {
      navigate(portal === "caregiver" ? "/caregiver/shifts" : "/agency/shifts");
      return;
    }
    if ((type === "SHIFT_STARTED" || type === "SHIFT_COMPLETED") && shiftId) {
      navigate(portal === "family" ? "/family" : `/agency/shifts/${shiftId}`);
      return;
    }
    if (entityType === "message_thread" && entityId) {
      navigate(`/${portal}/messages?thread=${entityId}`);
      return;
    }
    if (type === "CREDENTIAL_REVIEW_PENDING" && portal === "agency") {
      navigate("/agency/compliance#credential-review-queue");
      return;
    }
    if ((type === "CREDENTIAL_REVIEW_APPROVED" || type === "CREDENTIAL_REVIEW_REJECTED") && portal === "caregiver") {
      navigate("/caregiver/profile#my-credentials");
      return;
    }
    if (entityType === "credential" && portal === "agency" && workerMembershipId) {
      navigate(`/agency/workers/${workerMembershipId}`);
      return;
    }
    // 144 (D2): revisiones de retención legal vencidas → solo esas fotos, en la pantalla administrativa.
    if (type === "PHOTO_LEGAL_HOLD_REVIEW_OVERDUE" && portal === "agency") {
      navigate("/agency/photos?legal=overdue");
      return;
    }
    if (entityType === "operational_alert" && portal === "agency") {
      navigate("/agency/operations");
      return;
    }
    if (type === "NEW_CARE_EVENT") {
      if (portal === "family") navigate("/family/activity");
      if (portal === "agency" && careRecipientId) navigate(`/agency/residents/${careRecipientId}`);
    }
  }

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) void reload();
  }

  return (
    // N5D (WCAG 2.4.11): si el foco sale del panel con el tabulador, se cierra (no tapa lo que se enfoca después).
    <div className="relative" onBlur={(e) => { if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <div className="relative">
        <IconButton
          ref={bellRef}
          aria-expanded={open}
          icon={<Bell size={20} />}
          label={unread > 0 ? t("notifications.bellUnread", { count: unread }) : t("notifications.bell")}
          onClick={toggle}
          {...(onDark ? { className: "text-white hover:bg-white/10" } : {})}
        />
        {unread > 0 && (
          <span
            aria-hidden
            data-testid="notification-count"
            className="pointer-events-none absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full
              bg-[var(--color-danger-700)] px-1 text-[11px] font-semibold leading-none text-white ring-2 ring-[var(--color-surface)]"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </div>

      {open && (
        <>
          <div className="fixed inset-0 z-[var(--z-overlay)]" onClick={() => setOpen(false)} aria-hidden />
          <div
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-label={t("notifications.title")}
            // Phones: pinned to the screen with 12 px gutters, whatever sits right of the bell in each
            // portal's header. From 640 px: the usual drop-down under the bell.
            // N2: the panel sets its own text colour. Under a dark header (Perfil Profesional, onDark) it inherited
            // white, and `text-[var(--text-small)]` on the rows is read by Tailwind as a colour, not a size.
            className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+4.25rem)] z-[var(--z-modal)]
              sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[320px]
              bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)] rounded-[var(--radius-md)]
              shadow-[var(--shadow-raised)] overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 px-3.5 py-3 border-b border-[var(--color-border)]">
              <p className="min-w-0 truncate font-medium text-[var(--text-body)] text-[var(--color-text-primary)]">{t("notifications.title")}</p>
              {unread > 0 && (
                <span className="flex shrink-0 items-center gap-2 whitespace-nowrap">
                  {/* The bell already shows the count; on phones the title and «Marcar todas» need the room. */}
                  <span className="hidden sm:inline-flex"><Badge tone="accent">{t("notifications.unread", { count: unread })}</Badge></span>
                  <button type="button" onClick={() => { void markAllRead(); panelRef.current?.focus({ preventScroll: true }); }}
                    className="min-h-11 rounded-md px-2 text-[var(--text-caption)] font-medium text-[var(--color-accent-700)] hover:underline">
                    {t("notifications.markAll")}
                  </button>
                </span>
              )}
            </div>
            {/* El margen negativo del encabezado fijo (tokens.css) impide que el navegador desplace esta lista al
                recibir el foco; se ajusta a mano solo la lista, nunca la página (WCAG 2.4.11, revisión N5D). */}
            <div
              data-ui="notification-list"
              className="max-h-[min(360px,calc(100dvh-8rem))] overflow-y-auto overscroll-contain"
              onFocus={(e) => {
                const list = e.currentTarget;
                const item = e.target as HTMLElement;
                if (item === list) return;
                const r = item.getBoundingClientRect();
                const c = list.getBoundingClientRect();
                if (r.top < c.top) list.scrollTop -= c.top - r.top;
                else if (r.bottom > c.bottom) list.scrollTop += r.bottom - c.bottom;
              }}
            >
              {error ? (
                <button
                  type="button"
                  onClick={() => void reload()}
                  className="w-full text-[var(--text-small)] text-[var(--color-danger-700)] text-center py-6 px-3"
                >
                  {t("notifications.error")}
                </button>
              ) : items === null ? (
                <p className="text-[var(--text-small)] text-[var(--color-text-muted)] text-center py-6 px-3">
                  {t("notifications.loading")}
                </p>
              ) : items.length === 0 ? (
                <p className="text-[var(--text-small)] text-[var(--color-text-muted)] text-center py-6 px-3">
                  {t("notifications.empty")}
                </p>
              ) : (
                items.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => void openNotification(n)}
                    className={`w-full text-left flex items-start gap-2 px-3.5 py-3 border-b border-[var(--color-border)] last:border-b-0
                      transition-colors hover:bg-[var(--color-ivory-100)]
                      ${n.readAt ? "" : "bg-[var(--color-accent-100)]/40"}`}
                  >
                    <span
                      aria-hidden
                      className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${n.readAt ? "bg-transparent" : "bg-[var(--color-accent-700)]"}`}
                    />
                    <span className="flex-1">
                      <span className="block text-[var(--text-small)] text-[var(--color-text-primary)]">{!n.readAt && <span className="sr-only">{t("notifications.unreadPrefix")}</span>}{n.summary}</span>
                      <span className="block text-[var(--text-caption)] text-[var(--color-text-muted)] mt-0.5">{notificationTime(n.createdAt, new Date(), language)}</span>
                    </span>
                    {!n.readAt && <Check size={14} className="text-[var(--color-text-muted)] mt-1.5" aria-hidden />}
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
