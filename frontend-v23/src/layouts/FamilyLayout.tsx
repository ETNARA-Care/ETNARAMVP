import { isResidentialOrganization } from "@/features/residential/modality";
import { Outlet, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Home, HeartPulse, CalendarDays, MessageCircle, MoreHorizontal } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { RoleTermsGate } from "@/features/contracts/RoleTermsGate";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import { PortalBottomNav } from "./PortalBottomNav";
import { AccountMenu } from "./AccountMenu";
import { FamilyRecipientProvider, FamilyRecipientSwitcher } from "@/features/family/FamilyRecipientContext";
import { DemoEnvironmentBanner } from "@/components/DemoEnvironmentBanner";

export function FamilyLayout() {
  const { user, organizations, logout, activeOrganization } = useAuth();
  const residential = isResidentialOrganization(activeOrganization);
  const { t } = useTranslation("shell");
  // 8-dic: en el inicio, la barra superior va sobre el azul de la marca, unida al saludo.
  const home = useLocation().pathname === "/family/today";
  return (
    <FamilyRecipientProvider>
    <div data-portal="family" className="min-h-dvh flex flex-col bg-[#f8f5ee] text-[#173154]"><DemoEnvironmentBanner />
      <header className="sticky top-[var(--demo-banner-offset)] z-[var(--z-header)] border-b border-[#173154]/10 bg-[#f8f5ee]/95 backdrop-blur data-[home-dark]:border-transparent data-[home-dark]:bg-[var(--color-navy-950)]" data-home-dark={home || undefined}>
        <div className="mx-auto flex h-16 w-full max-w-[760px] items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <img src={`${import.meta.env.BASE_URL}etnara-mark.svg`} alt="" className="h-9 w-9 rounded-[10px]" />
            {/* N5D: logotipo, exento de contraste (WCAG 1.4.3); se anuncia una vez como imagen. */}
            <span role="img" aria-label="ETNARA Care" className="whitespace-nowrap leading-none">
              <span aria-hidden className={`font-logo text-[1.2rem] font-semibold tracking-[0.04em] ${home ? "text-white" : "text-[#102b57]"}`}>ETNARA</span>
              <span aria-hidden className={`ml-1.5 font-logo font-normal text-[1.2rem] italic ${home ? "text-[#B9CDB3]" : "text-[#66845f]"}`}>Care</span>
            </span>
          </div>
          <div className="flex items-center gap-1">
            <NotificationBell />
            <AccountMenu userLabel={user?.email ?? t("family.nameFallback")} roleLabel={t("roles.family")} settingsTo="/family/profile" onLogout={logout}
              canSwitchOrganization={organizations.length > 1} showDetailsFrom="never" />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[760px] flex-1 px-4 py-5 pb-28 md:px-6 md:py-7">
        <div className={home ? "etnara-dark-strip -mx-4 -mt-5 flow-root bg-[var(--color-navy-950)] px-4 pt-3 empty:hidden md:-mx-6 md:-mt-7 md:px-6" : "contents"}><FamilyRecipientSwitcher /></div>
        <RoleTermsGate organizationId={activeOrganization?.id} />
        <Outlet />
      </main>
      <PortalBottomNav tabs={[
        { to: "/family/today", icon: Home, label: t("family.items.home") },
        { to: "/family/activity", icon: HeartPulse, label: t("family.items.care") },
        // 177 (hogares F5, D5): en un hogar la familia no tiene calendario de visitas (sin turnos ni horarios del personal).
        ...(residential ? [] : [{ to: "/family/history", icon: CalendarDays, label: t("family.items.calendar") }]),
        { to: "/family/messages", icon: MessageCircle, label: t("family.items.messages") },
        { to: "/family/profile", icon: MoreHorizontal, label: t("family.items.more") },
      ]} />
    </div>
    </FamilyRecipientProvider>
  );
}
