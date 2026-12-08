import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { usePhotoMode } from "@/features/activityPhotos/usePhotoMode";
import { useTranslation } from "react-i18next";
import { BedDouble, Camera, HeartHandshake, Home, LayoutDashboard, Users, UserCog, CalendarRange, AlertTriangle, BadgeCheck, Bot, MessageCircle, ShieldCheck, Settings, TrendingUp, DollarSign, Siren, ClipboardCheck, ClipboardList, FileBarChart, BookOpen, BriefcaseBusiness, Landmark, FileSignature } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { RoleTermsGate } from "@/features/contracts/RoleTermsGate";
import { hasOrgFeature } from "@/auth/orgFeatures";
import { contractOnlyRedirect, useContractsAvailable } from "@/features/contracts/useContractsAvailable";
import { isHiddenForIndependent, isIndependentOrganization } from "@/features/practice/modality";
import { isHiddenForResidential, isResidentialOrganization, RESIDENTIAL_ASSIGNMENTS_PATH, RESIDENTIAL_ATTENDANCE_PATH, RESIDENTIAL_REPORTS_PATH, RESIDENTIAL_ADMIN_GUIDE_PATH, RESIDENTIAL_ESTABLISHMENTS_PATH, RESIDENTIAL_SCHEDULE_PATH, RESIDENTIAL_PANEL_PATH } from "@/features/residential/modality";
import { DemoEnvironmentBanner } from "@/components/DemoEnvironmentBanner";
import { AdminSidebar, AdminSideLink } from "@/layouts/admin/AdminSidebar";
import { AdminTopbar } from "@/layouts/admin/AdminTopbar";
import { AdminMobileNav } from "@/layouts/admin/AdminMobileNav";
import type { AdminNavGroup, AdminNavItem } from "@/layouts/admin/adminNav";
/* Navegación del Portal Administrativo. Solo rutas que ya existen en App.tsx. */
// Labels are catalog keys (shell:agency.items.*); translated when rendered.
type NavKey = Omit<AdminNavItem, "label"> & { k: "overview" | "home" | "practiceHome" | "clients" | "documents" | "compliance" | "workers" | "shifts" | "smartmatch" | "planning" | "timesheets" | "finance" | "operations" | "residents" | "quality" | "incidents" | "photos" | "messages" | "agents" | "settings" | "contracts" | "residentialPanel" | "residentialEstablishments" | "residentialSchedule" | "residentialAttendance" | "residentialAssignments" | "residentialReports" | "residentialGuide" | "staffHours" | "walletCredentials" };
const OPERATION: NavKey[] = [
 { to: "/agency", end: true, icon: LayoutDashboard, k: "overview" },
 { to: "/agency/compliance", icon: ShieldCheck, k: "compliance" },
 // PR 5 (193): credenciales compartidas desde la Wallet. Solo con CARTERA_VERIFICACION y rol de gestión; nunca independientes.
 { to: "/agency/credenciales", icon: BadgeCheck, k: "walletCredentials" },
 { to: "/agency/workers", icon: UserCog, k: "workers" },
 { to: "/agency/shifts", icon: CalendarRange, k: "shifts" },
 { to: "/agency/smartmatch", icon: BriefcaseBusiness, k: "smartmatch" },
 { to: "/agency/planning", icon: TrendingUp, k: "planning" },
 { to: "/agency/timesheets", icon: DollarSign, k: "timesheets" },
 { to: "/agency/finance", icon: Landmark, k: "finance" },
 { to: "/agency/operations", icon: Siren, k: "operations" },
];
const CARE: NavKey[] = [
 { to: "/agency/residents", icon: Users, k: "residents" },
 { to: "/agency/quality", icon: ClipboardCheck, k: "quality" },
 { to: "/agency/incidents", icon: AlertTriangle, k: "incidents" },
 { to: "/agency/photos", icon: Camera, k: "photos" },
 { to: "/agency/messages", icon: MessageCircle, k: "messages" },
];
const ADMINISTRATION: NavKey[] = [
 { to: "/agency/agents", icon: Bot, k: "agents" },
 { to: "/agency/settings", icon: Settings, k: "settings" },
 // Módulo contractual (Etapa 2): solo administración y solo con el módulo encendido en el servidor.
 { to: "/agency/contracts", icon: FileSignature, k: "contracts" },
];
const GROUPS: Array<{ k: "operation" | "care" | "administration"; items: NavKey[] }> = [
 { k: "operation", items: OPERATION },
 { k: "care", items: CARE },
 { k: "administration", items: ADMINISTRATION },
];
/* 160 (PR B): «Mi práctica» del cuidador independiente. Mismas pantallas; sin secciones de agencia. */
const PRACTICE: NavKey[] = [
 { to: "/agency", end: true, icon: LayoutDashboard, k: "practiceHome" },
 { to: "/agency/shifts", icon: CalendarRange, k: "shifts" },
 { to: "/agency/residents", icon: Users, k: "clients" },
 { to: "/agency/documents", icon: ShieldCheck, k: "documents" },
 { to: "/agency/incidents", icon: AlertTriangle, k: "incidents" },
 { to: "/agency/messages", icon: MessageCircle, k: "messages" },
];
const PRACTICE_ADMINISTRATION: NavKey[] = [
 { to: "/agency/settings", icon: Settings, k: "settings" },
 { to: "/agency/contracts", icon: FileSignature, k: "contracts" },
];
const PRACTICE_GROUPS: Array<{ k: "practice" | "administration"; items: NavKey[] }> = [
 { k: "practice", items: PRACTICE },
 { k: "administration", items: PRACTICE_ADMINISTRATION },
];
const PRACTICE_MOBILE_TABS: NavKey[] = [
 { to: "/agency", end: true, icon: LayoutDashboard, k: "home" },
 { to: "/agency/shifts", icon: CalendarRange, k: "shifts" },
 { to: "/agency/residents", icon: Users, k: "clients" },
 { to: "/agency/messages", icon: MessageCircle, k: "messages" },
];
/* 170 (hogares F0): mismo portal de agencia con un grupo «Hogar» al inicio. Los módulos denegados se filtran abajo. */
const RESIDENTIAL: NavKey[] = [
 { to: RESIDENTIAL_PANEL_PATH, end: true, icon: Home, k: "residentialPanel" },
 { to: RESIDENTIAL_ESTABLISHMENTS_PATH, icon: BedDouble, k: "residentialEstablishments" },
 { to: RESIDENTIAL_SCHEDULE_PATH, icon: CalendarRange, k: "residentialSchedule" },
 { to: RESIDENTIAL_ATTENDANCE_PATH, icon: ClipboardCheck, k: "residentialAttendance" },
 { to: RESIDENTIAL_ASSIGNMENTS_PATH, icon: ClipboardList, k: "residentialAssignments" },
 // 177 (F5): informes del hogar (cada pestaña aparece solo con su interruptor; la ocupación siempre).
 { to: RESIDENTIAL_REPORTS_PATH, icon: FileBarChart, k: "residentialReports" },
 // F6: guía de uso imprimible de la administración del hogar.
 { to: RESIDENTIAL_ADMIN_GUIDE_PATH, icon: BookOpen, k: "residentialGuide" },
];
const RESIDENTIAL_GROUPS: Array<{ k: "residential" | "operation" | "care" | "administration"; items: NavKey[] }> = [
 { k: "residential", items: RESIDENTIAL },
 // F0.1 (25-nov): en un hogar la misma ruta de horas se llama «Horas del personal» (sin facturación).
 ...GROUPS.map((group) => ({ ...group, items: group.items.map((item): NavKey => item.k === "timesheets" ? { ...item, k: "staffHours" } : item) })),
];
/** Pestañas fijas en móvil; el resto vive en la hoja “Más”. */
const MOBILE_TABS: NavKey[] = [
 { to: "/agency", end: true, icon: LayoutDashboard, k: "home" },
 { to: "/agency/compliance", icon: ShieldCheck, k: "compliance" },
 { to: "/agency/shifts", icon: CalendarRange, k: "shifts" },
 { to: "/agency/residents", icon: Users, k: "residents" },
];

export function AgencyLayout() {
 const { activeOrganization, organizations, user, isPlatformAdmin, logout, roles } = useAuth();
 const { t } = useTranslation("shell");
 const toNav = ({ k, ...rest }: NavKey): AdminNavItem => ({ ...rest, label: t(`agency.items.${k}`) });
 // Horas y facturación y SmartMatch: solo administradores (backend 085/096). El supervisor no ve los enlaces.
 // SmartMatch además solo para la agencia piloto (backend 108).
 const smartMatch = hasOrgFeature(activeOrganization?.features, "SMARTMATCH");
 // Finanzas (119): solo administradores y solo con FINANZAS activado por ETNARA central.
 const finance = hasOrgFeature(activeOrganization?.features, "FINANZAS");
 // Fotos de actividades (E2): solo con ACTIVITY_PHOTOS y solo administración y supervisión (D5-B).
 // 145 (§5): con el módulo apagado, la administración conserva la entrada si hay retenciones legales que revisar.
 const photoMode = usePhotoMode();
 const photos = photoMode === "full" || photoMode === "legal-review";
 // 157: solo si ETNARA encendió «Contratos» para esta agencia (y el servidor tiene el módulo).
 const contractsOn = hasOrgFeature(activeOrganization?.features, "CONTRACTS");
 // 172 (F2): el calendario semanal solo aparece con HOGAR_CALENDARIO encendido por ETNARA central.
 const residentialSchedule = hasOrgFeature(activeOrganization?.features, "HOGAR_CALENDARIO");
 // 173–175 (F4): asistencia solo con HOGAR_PONCHES encendido por ETNARA central.
 const residentialAttendance = hasOrgFeature(activeOrganization?.features, "HOGAR_PONCHES");
 // 176 (F3): asignaciones y sustituciones solo con HOGAR_ASIGNACIONES encendido por ETNARA central.
 const residentialAssignments = hasOrgFeature(activeOrganization?.features, "HOGAR_ASIGNACIONES");
 // PR 5: la verificación organizacional de la Wallet (CARTERA_VERIFICACION) solo para administración y supervisión.
 const walletCredentials = hasOrgFeature(activeOrganization?.features, "CARTERA_VERIFICACION") && (roles.includes("ORGANIZATION_ADMIN") || roles.includes("SUPERVISOR"));
 const contracts = useContractsAvailable(activeOrganization?.id, roles.includes("ORGANIZATION_ADMIN"), contractsOn);
 const location = useLocation();
 const independent = isIndependentOrganization(activeOrganization);
 const residential = isResidentialOrganization(activeOrganization);
 const groups: AdminNavGroup[] = (residential ? RESIDENTIAL_GROUPS : (independent ? PRACTICE_GROUPS : GROUPS)).map((group) => ({ label: t(`agency.groups.${group.k}`), items: group.items.filter((item) =>
   (!residential || !isHiddenForResidential(item.to)) &&
   (roles.includes("ORGANIZATION_ADMIN") || (item.to !== "/agency/timesheets" && item.to !== "/agency/smartmatch" && item.to !== "/agency/finance"))
   && (smartMatch || item.to !== "/agency/smartmatch")
   && (finance || item.to !== "/agency/finance")
   && (photos || item.to !== "/agency/photos")
   && (residentialSchedule || item.to !== RESIDENTIAL_SCHEDULE_PATH)
   && (residentialAttendance || item.to !== RESIDENTIAL_ATTENDANCE_PATH)
   && (residentialAssignments || item.to !== RESIDENTIAL_ASSIGNMENTS_PATH)
   && (contracts.available || item.to !== "/agency/contracts")
   && (walletCredentials || item.to !== "/agency/credenciales")
   && (!independent || !isHiddenForIndependent(item.to))).map((item) => {
     const nav = toNav(item);
     return item.k === "contracts" && contracts.pending > 0 ? { ...nav, label: `${nav.label} (${contracts.pending})` } : nav;
   }) }));
 const organizationName = activeOrganization?.name ?? t("agency.organizationFallback");
 // Acceso a Plataforma ETNARA: solo administradores de plataforma, separado del administrador de la organización.
 const platformLink = isPlatformAdmin || roles.includes("WORKER")
   ? <>
       {isPlatformAdmin && <AdminSideLink to="/platform" icon={BadgeCheck} label={t("agency.platform")} />}
       {roles.includes("WORKER") && <AdminSideLink to="/caregiver/today" icon={HeartHandshake} label={t("agency.myCaregiverDay")} />}
     </>
   : null;

 return (
 <>
 <DemoEnvironmentBanner />
 <div data-portal="admin" className="flex min-h-dvh">
 <AdminSidebar groups={groups} platformLink={platformLink} organizationName={organizationName} />
 <div className="min-w-0 flex-1">
 <AdminTopbar organizationName={organizationName} canSwitchOrganization={organizations.length > 1}
 userLabel={user?.email ?? t("agency.adminFallback")} onLogout={logout} />
 <main className="mx-auto w-full max-w-[1440px] px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-16 lg:pt-10">
 {contracts.status?.notice && !location.pathname.startsWith("/agency/contracts") && (
   <Link to="/agency/contracts" data-testid="contracts-notice-banner" className="mb-4 block rounded-[var(--radius-sm)] border border-[var(--color-warning-700)]/40 bg-[var(--color-warning-100)] px-4 py-3 text-[var(--text-small)] font-medium text-[var(--color-warning-700)]">
     {t("agency.contractsPendingNotice")}
   </Link>
 )}
 <RoleTermsGate organizationId={activeOrganization?.id} />{contractOnlyRedirect(contracts.status, location.pathname) ? <Navigate to="/agency/contracts" replace /> : independent && isHiddenForIndependent(location.pathname) ? <Navigate to="/agency" replace /> : residential && isHiddenForResidential(location.pathname) ? <Navigate to="/agency" replace /> : <Outlet />}
 </main>
 </div>
 <AdminMobileNav tabs={(independent ? PRACTICE_MOBILE_TABS : MOBILE_TABS).map(toNav)} groups={groups} platformLink={platformLink} />
 </div>
 </>
 );
}
