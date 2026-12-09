import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { BriefcaseBusiness, Building2, CalendarDays, CalendarRange, Fingerprint, Home, MessageCircle, MoreHorizontal, Users } from "lucide-react";
import { PortalBottomNav } from "./PortalBottomNav";
import { AccountMenu } from "./AccountMenu";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import { CareEventQueueBanner, CareEventQueueProvider } from "@/features/caregiver/CareEventQueueProvider";
import { useCareEventQueue } from "@/features/caregiver/careEventQueue";
import { AppLockGate } from "@/features/caregiver/AppLock";
import { useAuth } from "@/auth/AuthProvider";
import { isIndependentOrganization } from "@/features/practice/modality";
import { RoleTermsGate } from "@/features/contracts/RoleTermsGate";
import { hasOrgFeature } from "@/auth/orgFeatures";
import { getToken } from "@/auth/token";
import { listMyEstablishmentAdminAssignments, type MyEstablishmentAdminAssignment } from "@/api/establishments";
import { DemoEnvironmentBanner } from "@/components/DemoEnvironmentBanner";
import { CAREGIVER_PUNCH_PATH, CAREGIVER_RESIDENTS_PATH, isResidentialOrganization } from "@/features/residential/modality";

/**
 * Menú de la cuenta: si hay registros sin enviar, avisa antes de cerrar sesión. Por defecto
 * se conservan cifrados para esta cuenta (C3); descartarlos pide una segunda confirmación.
 */
function CaregiverAccountMenu({ userLabel }: { userLabel: string }) {
  const { logout, organizations } = useAuth();
  const { items, discardAll } = useCareEventQueue();
  const pending = items.length;
  const { t } = useTranslation("shell");
  return (
    <AccountMenu userLabel={userLabel} roleLabel={t("roles.caregiver")} settingsTo="/caregiver/profile" onLogout={logout}
      canSwitchOrganization={organizations.length > 1} showDetailsFrom="never"
      logoutWarning={pending > 0 ? t("caregiver.logoutWarning", { count: pending }) : null}
      onDiscardAndLogout={pending > 0 ? async () => { await discardAll(); await logout(); } : undefined} />
  );
}

export function CaregiverLayout() {
  const { activeOrganization, activeWorkerProfile, user, roles } = useAuth();
  const smartMatch = hasOrgFeature(activeOrganization?.features, "SMARTMATCH");
  // 27-nov: «Mi horario» solo en hogares con el calendario semanal encendido (HOGAR_CALENDARIO solo existe en hogares).
  const mySchedule = hasOrgFeature(activeOrganization?.features, "HOGAR_CALENDARIO");
  // 173–175 (F4): «Ponchar» solo en hogares con HOGAR_PONCHES encendido.
  const punches = isResidentialOrganization(activeOrganization) && hasOrgFeature(activeOrganization?.features, "HOGAR_PONCHES");
  // 176 (F3): «Mis residentes» solo en hogares con HOGAR_ASIGNACIONES encendido.
  const myResidents = isResidentialOrganization(activeOrganization) && hasOrgFeature(activeOrganization?.features, "HOGAR_ASIGNACIONES");
  const alsoStaff = roles.includes("ORGANIZATION_ADMIN") || roles.includes("SUPERVISOR");
  // 8-dic: en «Mi día» la barra superior y los avisos van sobre el azul de la marca, unidos al saludo.
  const home = useLocation().pathname === "/caregiver/today";
  const { t } = useTranslation("shell");
  const caregiverName = activeWorkerProfile?.displayName ?? user?.email ?? t("caregiver.nameFallback");
  const navigate = useNavigate();
  const [adminEstablishments, setAdminEstablishments] = useState<MyEstablishmentAdminAssignment[]>([]);

  useEffect(() => {
    const token = getToken();
    // 160 (PR B): un cuidador independiente no tiene establecimientos (ruta cerrada en el backend).
    if (!token || !activeOrganization || isIndependentOrganization(activeOrganization)) return;
    listMyEstablishmentAdminAssignments(activeOrganization.id, token)
      .then((result) => setAdminEstablishments(result.establishments))
      .catch(() => setAdminEstablishments([]));
  }, [activeOrganization]);

  return <CareEventQueueProvider><AppLockGate><div data-portal="caregiver" className="min-h-dvh bg-[var(--color-ivory-50)] text-[var(--color-text-primary)]"><DemoEnvironmentBanner />
    <header className="sticky top-[var(--demo-banner-offset)] z-30 border-b border-[var(--color-border)]/70 bg-[var(--color-ivory-50)]/95 backdrop-blur data-[home-dark]:border-transparent data-[home-dark]:bg-[var(--color-navy-950)]" data-home-dark={home || undefined}>
      <div className="mx-auto flex h-16 w-full max-w-[760px] items-center gap-3 px-4 sm:px-6">
        <img src="/etnara-mark.svg" alt="" className="h-9 w-9 rounded-lg" />
        <div className="min-w-0 flex-1">
          <p className={`truncate text-sm font-medium ${home ? "text-white" : "text-[var(--color-text-secondary)]"}`}>{activeOrganization?.name ?? "ETNARA Care"}</p>
          <p className={`truncate text-xs ${home ? "text-white/65" : "text-[var(--color-text-muted)]"}`}>{t("caregiver.portalOf", { name: caregiverName })}</p>
        </div>
        {home ? <NotificationBell onDark /> : <NotificationBell />}
        <CaregiverAccountMenu userLabel={user?.email ?? caregiverName} />
      </div>
    </header>

    <div className={home ? "bg-[var(--color-navy-950)] empty:hidden [&>*:last-child]:pb-4" : "contents"}>
    <CareEventQueueBanner />

    {alsoStaff && <div className="mx-auto w-full max-w-[760px] px-4 pt-4 sm:px-6">
      <button type="button" className="w-full rounded-2xl border border-[var(--color-border)] bg-white p-4 text-left shadow-sm" onClick={() => navigate("/agency")}>
        <div className="flex items-center gap-3"><Building2 size={22}/><div><div className="font-semibold">{t(isIndependentOrganization(activeOrganization) ? "caregiver.goToPractice" : "caregiver.goToAgency")}</div><div className="text-sm text-[var(--color-text-secondary)]">{t(isIndependentOrganization(activeOrganization) ? "caregiver.alsoPracticeAdmin" : roles.includes("ORGANIZATION_ADMIN") ? "caregiver.alsoAdmin" : "caregiver.alsoSupervisor", { organization: activeOrganization?.name ?? t("caregiver.theAgency") })}</div></div></div>
      </button>
    </div>}

    {adminEstablishments.length > 0 && <div className="mx-auto w-full max-w-[760px] px-4 pt-4 sm:px-6">
      <button type="button" className="w-full rounded-2xl border border-[var(--color-border)] bg-white p-4 text-left shadow-sm" onClick={() => navigate(`/caregiver/admin/establishments/${adminEstablishments[0].id}`)}>
        <div className="flex items-center gap-3"><Building2 size={22}/><div><div className="font-semibold">{t("caregiver.manageEstablishment", { name: adminEstablishments[0].name })}</div><div className="text-sm text-[var(--color-text-secondary)]">{t("caregiver.establishmentAccess")}</div></div></div>
      </button>
    </div>}

    </div>

    <main className="mx-auto w-full max-w-[760px] px-4 py-5 pb-28 sm:px-6"><RoleTermsGate organizationId={activeOrganization?.id} /><Outlet/></main>

    <PortalBottomNav moreSheet={{ lastLabel: t("account.settings"), secondary: [CAREGIVER_RESIDENTS_PATH, "/caregiver/horario", "/caregiver/smartmatch"] }} tabs={[
      { to: "/caregiver/today", icon: Home, label: t("caregiver.items.today") },
      ...(punches ? [{ to: CAREGIVER_PUNCH_PATH, icon: Fingerprint, label: t("caregiver.items.punch") }] : []),
      ...(myResidents ? [{ to: CAREGIVER_RESIDENTS_PATH, icon: Users, label: t("caregiver.items.residents") }] : []),
      { to: "/caregiver/shifts", icon: CalendarRange, label: t("caregiver.items.shifts") },
      ...(mySchedule ? [{ to: "/caregiver/horario", icon: CalendarDays, label: t("caregiver.items.mySchedule") }] : []),
      ...(smartMatch ? [{ to: "/caregiver/smartmatch", icon: BriefcaseBusiness, label: t("caregiver.items.offers") }] : []),
      { to: "/caregiver/messages", icon: MessageCircle, label: t("caregiver.items.messages") },
      { to: "/caregiver/profile", icon: MoreHorizontal, label: t("caregiver.items.more") },
    ]}/>
  </div></AppLockGate></CareEventQueueProvider>;
}
