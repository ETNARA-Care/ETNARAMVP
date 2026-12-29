import { Navigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Briefcase, Plus } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { resolveExperienceRoute } from "@/auth/roles";
import { isNetworkOnly, NETWORK_ONLY_BASE } from "@/auth/products";
import { DemoEnvironmentBanner } from "@/components/DemoEnvironmentBanner";
import { AdminSidebar } from "@/layouts/admin/AdminSidebar";
import { AdminTopbar } from "@/layouts/admin/AdminTopbar";
import { AdminMobileNav } from "@/layouts/admin/AdminMobileNav";
import type { AdminNavGroup, AdminNavItem } from "@/layouts/admin/adminNav";
import { NetworkAdminSection } from "@/pages/network/NetworkAdminPages";

/**
 * N3 · portal de una organización SOLO Network (sin ETNARA Care). Misma identidad, misma cuenta y misma organización
 * que el portal de agencias, con los mismos componentes (barra lateral, cabecera, navegación móvil), pero sin ninguna
 * pantalla de Care: el servidor las negaría (403 PRODUCT_NOT_AVAILABLE). Una organización con Care no entra aquí.
 */
export function NetworkOrgLayout() {
  const { activeOrganization, organizations, roles, user, logout, isPlatformAdmin } = useAuth();
  const { t } = useTranslation("shell");
  const ITEMS: AdminNavItem[] = [
    { to: NETWORK_ONLY_BASE, end: true, icon: Briefcase, label: t("agency.items.network") },
    { to: `${NETWORK_ONLY_BASE}/nueva`, icon: Plus, label: t("agency.items.networkNew") },
  ];
  // En el teléfono, etiquetas cortas para que quepan en la barra inferior.
  const MOBILE_TABS: AdminNavItem[] = [
    { to: NETWORK_ONLY_BASE, end: true, icon: Briefcase, label: t("agency.items.networkShort") },
    { to: `${NETWORK_ONLY_BASE}/nueva`, icon: Plus, label: t("agency.items.networkNewShort") },
  ];
  if (!activeOrganization && organizations.length > 1) return <Navigate to="/select-organization" replace />;
  if (!isNetworkOnly(activeOrganization)) return <Navigate to={resolveExperienceRoute(roles, isPlatformAdmin) ?? "/login"} replace />;
  const groups: AdminNavGroup[] = [{ label: "ETNARA Network", items: ITEMS }];
  const organizationName = activeOrganization?.name ?? "";
  return (
    <>
      <DemoEnvironmentBanner />
      <div data-portal="admin" data-product="network-only" className="flex min-h-dvh">
        <AdminSidebar groups={groups} platformLink={null} organizationName={organizationName} homeTo={NETWORK_ONLY_BASE} />
        <div className="min-w-0 flex-1">
          <AdminTopbar organizationName={organizationName} canSwitchOrganization={organizations.length > 1} userLabel={user?.email ?? ""}
            onLogout={logout} homeTo={NETWORK_ONLY_BASE} settingsTo={null} workspaceLabel="ETNARA Network" />
          <main className="mx-auto w-full max-w-[1440px] px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-16 lg:pt-10">
            <NetworkAdminSection base={NETWORK_ONLY_BASE} />
          </main>
        </div>
        <AdminMobileNav tabs={MOBILE_TABS} groups={groups} platformLink={null} />
      </div>
    </>
  );
}
