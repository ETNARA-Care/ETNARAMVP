import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, useLocation } from "react-router-dom";
import { MoreHorizontal, X } from "lucide-react";
import type { AdminNavGroup, AdminNavItem } from "./adminNav";
import { PortalBottomNav } from "@/layouts/PortalBottomNav";
import { useSheetFocus } from "@/layouts/useSheetFocus";

const isActivePath = (pathname: string, item: AdminNavItem) =>
 item.end ? pathname === item.to || pathname === `${item.to}/` : pathname === item.to || pathname.startsWith(`${item.to}/`);

/** Barra inferior (Inicio, Cumplimiento, Turnos, Residentes, Más) + hoja con todas las secciones. */
export function AdminMobileNav({ tabs, groups, platformLink }: { tabs: AdminNavItem[]; groups: AdminNavGroup[]; platformLink: ReactNode }) {
 const [sheet, setSheet] = useState(false);
 const closeSheet = useCallback(() => setSheet(false), []);
 // N5D: foco de la hoja (ver useSheetFocus).
 const { sheet: sheetRef, navigated } = useSheetFocus(sheet, closeSheet);
 const { pathname } = useLocation();
 const { t } = useTranslation("shell");
 useEffect(() => { document.body.style.overflow = sheet ? "hidden" : ""; return () => { document.body.style.overflow = ""; }; }, [sheet]);
 const inMore = !tabs.some((t) => isActivePath(pathname, t));

 return (
 <>
 <PortalBottomNav tabs={tabs} hideFrom="lg" button={{ icon: MoreHorizontal, label: t("actions.more", { ns: "common" }), onClick: () => setSheet(true), active: inMore, expanded: sheet }} />

 {sheet && (
 <div ref={sheetRef} className="fixed inset-0 z-[var(--z-modal)] lg:hidden" role="dialog" aria-modal="true" aria-label={t("nav.allSections")}>
 <button type="button" tabIndex={-1} aria-hidden className="absolute inset-0 bg-[var(--color-navy-950)]/50" onClick={closeSheet} />
 <div className="admin-enter absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-[24px] bg-[var(--color-surface)] px-4 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] pt-3">
 <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--color-text-primary)]/15" aria-hidden />
 <div className="mb-2 flex items-center justify-between px-2">
 <p className="font-display text-xl text-[var(--color-text-primary)]">{t("nav.allSections")}</p>
 <button type="button" data-sheet-close onClick={closeSheet} aria-label={t("actions.close", { ns: "common" })} className="grid h-11 w-11 place-items-center rounded-full bg-[var(--color-text-primary)]/5 text-[var(--color-text-secondary)]"><X size={17} aria-hidden /></button>
 </div>
 {platformLink && <div className="mt-3 rounded-[12px] bg-[var(--color-navy-950)] p-1.5">{platformLink}</div>}
 {groups.map((g) => (
 <div key={g.label} className="mt-4">
 <p className="px-2 pb-1.5 text-xs text-[var(--color-text-muted)]">{g.label}</p>
 <div className="grid grid-cols-2 gap-2">
 {g.items.map((i) => (
 <NavLink key={i.to} to={i.to} end={i.end} onClick={() => { navigated(); closeSheet(); }} className={({ isActive }) => `flex min-h-12 min-w-0 items-center gap-3 rounded-[12px] border px-3.5 py-2.5 text-sm ${isActive ? "border-[var(--color-navy-900)]/30 bg-[var(--color-navy-900)]/[0.06] text-[var(--color-text-primary)]" : "border-[var(--color-border)] text-[var(--color-text-secondary)]"}`}>
 <i.icon size={18} strokeWidth={1.75} className="shrink-0" aria-hidden />
 <span className="min-w-0 leading-tight">{i.label}</span>
 </NavLink>
 ))}
 </div>
 </div>
 ))}
 </div>
 </div>
 )}
 </>
 );
}
