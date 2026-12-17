import { useCallback, useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { X, type LucideIcon } from "lucide-react";
import { useSheetFocus } from "./useSheetFocus";

/**
 * Barra inferior única para los tres portales (Administrativo, Cuidador y
 * Familiar), con las medidas del portal Administrativo: iconos de 21 px,
 * texto de 11 px, línea salvia arriba de la pestaña activa, fondo translúcido
 * y el área segura inferior de Safari (env(safe-area-inset-bottom)).
 *
 * `hideFrom="lg"` la oculta en escritorio cuando hay barra lateral (Administrativo).
 */
export interface PortalTab {
  to: string;
  icon: LucideIcon;
  label: string;
  end?: boolean;
}
export interface PortalTabButton {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  active: boolean;
  expanded?: boolean;
}

const itemClass = (active: boolean) =>
  `relative mx-auto flex w-full max-w-[5.25rem] flex-col items-center gap-1 rounded-[18px] pb-1.5 pt-2 text-[0.6875rem] transition-colors duration-200 ${active ? "bg-[var(--color-navy-900)]/[0.07] font-medium text-[var(--color-navy-900)]" : "text-[var(--color-text-muted)]"}`;

function ActiveMark({ on }: { on: boolean }) {
  return on ? <span data-active-mark className="absolute top-[3px] h-[3px] w-5 rounded-full bg-[var(--color-success-700)]" aria-hidden /> : null;
}

const MAX_TABS = 5;
const onPath = (pathname: string, to: string) => pathname === to || pathname.startsWith(`${to}/`);

/**
 * `moreSheet` (4-dic): con más de cinco pestañas las etiquetas se cortan en el teléfono. Las
 * rutas de `moreSheet.secondary` pasan a una hoja que abre la última pestaña («Más»); el destino de esa
 * pestaña queda como último enlace de la hoja, con la etiqueta `moreSheet.lastLabel`.
 */
export function PortalBottomNav({ tabs: allTabs, button: ownButton, hideFrom, moreSheet }: { tabs: PortalTab[]; button?: PortalTabButton; hideFrom?: "lg"; moreSheet?: { lastLabel: string; secondary: string[] } }) {
  const { t } = useTranslation("shell");
  const { pathname } = useLocation();
  const [sheet, setSheet] = useState(false);
  const closeSheet = useCallback(() => setSheet(false), []);
  const isSecondary = (tab: PortalTab) => !!moreSheet?.secondary.includes(tab.to);
  const collapse = !!moreSheet && !ownButton && allTabs.length > MAX_TABS && allTabs.some(isSecondary);
  const more = allTabs[allTabs.length - 1];
  const hidden = collapse ? [...allTabs.slice(0, -1).filter(isSecondary), { ...more, label: moreSheet!.lastLabel }] : [];
  const tabs = collapse ? allTabs.slice(0, -1).filter((tab) => !isSecondary(tab)) : allTabs;
  const button: PortalTabButton | undefined = collapse
    ? { icon: more.icon, label: more.label, onClick: () => setSheet(true), active: hidden.some((tab) => onPath(pathname, tab.to)), expanded: sheet }
    : ownButton;
  const count = tabs.length + (button ? 1 : 0);
  useEffect(() => { if (!sheet) return; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = ""; }; }, [sheet]);
  // N5D: foco de la hoja «Más» (ver useSheetFocus).
  const { sheet: sheetRef, navigated } = useSheetFocus(sheet, closeSheet);
  return (<>
    {collapse && sheet && (
      <div ref={sheetRef} className="fixed inset-0 z-[var(--z-modal)]" role="dialog" aria-modal="true" aria-label={t("nav.allSections")} data-more-sheet>
        <button type="button" tabIndex={-1} aria-hidden className="absolute inset-0 bg-[var(--color-navy-950)]/50" onClick={closeSheet} />
        <div className="absolute inset-x-0 bottom-0 rounded-t-[24px] bg-[var(--color-surface)] px-4 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] pt-3">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--color-text-primary)]/15" aria-hidden />
          <div className="mb-3 flex items-center justify-between px-1">
            <p className="font-display text-xl text-[var(--color-text-primary)]">{more.label}</p>
            <button type="button" data-sheet-close onClick={closeSheet} aria-label={t("actions.close", { ns: "common" })} className="grid h-11 w-11 place-items-center rounded-full bg-[var(--color-text-primary)]/5 text-[var(--color-text-secondary)]"><X size={17} aria-hidden /></button>
          </div>
          <ul className="mx-auto grid max-w-[32rem] grid-cols-2 gap-2">
            {hidden.map((tab) => (
              <li key={tab.to} className="min-w-0">
                <NavLink to={tab.to} onClick={() => { navigated(); closeSheet(); }} className={({ isActive }) => `flex min-h-14 min-w-0 items-center gap-3 rounded-[14px] border px-3.5 py-3 text-sm ${isActive ? "border-[var(--color-navy-900)]/30 bg-[var(--color-navy-900)]/5 font-medium text-[var(--color-navy-900)]" : "border-[var(--color-border)] text-[var(--color-text-primary)]"}`}>
                  <tab.icon size={19} strokeWidth={1.75} className="shrink-0" aria-hidden />
                  <span className="min-w-0 leading-tight">{tab.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      </div>
    )}
    {/* Menú flotante (8-dic): la franja exterior reserva el área segura de Safari y no intercepta toques. */}
    {/* N5E (detalle de N5D): en teléfonos de 360 px o menos se reducen los márgenes laterales (12 px más para las
        pestañas), para que las etiquetas en inglés no queden al límite con el espaciado de texto aumentado. */}
    <div className={`pointer-events-none fixed inset-x-0 bottom-0 z-[var(--z-nav)] px-2 min-[361px]:px-3 pb-[env(safe-area-inset-bottom,0px)] ${hideFrom === "lg" ? "lg:hidden" : ""}`}>
    <nav
      aria-label={t("nav.main")}
      data-portal-nav
      className="pointer-events-auto mx-auto mb-2.5 w-full max-w-[32rem] rounded-[26px] border border-[var(--color-border)] bg-[var(--color-surface)]/92 p-1 min-[361px]:p-1.5 shadow-[0_14px_38px_rgba(15,24,48,.20),0_2px_6px_rgba(15,24,48,.08)] backdrop-blur-xl"
    >
      {/* N5D: cada pestaña mide al menos 44 px de ancho (antes, «Más» quedaba en 36 px en 320) sin recortar las etiquetas
          largas: columnas según su contenido con un mínimo de 2.75rem. */}
      <ul className="grid w-full" style={{ gridTemplateColumns: `repeat(${count}, minmax(2.75rem, auto))` }}>
        {tabs.map((t) => (
          <li key={t.to} className="min-w-0">
            <NavLink to={t.to} end={t.end} className={({ isActive }) => itemClass(isActive)}>
              {({ isActive }) => (<>
                <ActiveMark on={isActive} />
                <t.icon size={21} strokeWidth={isActive ? 2 : 1.6} aria-hidden />
                <span className="max-w-full truncate px-0.5">{t.label}</span>
              </>)}
            </NavLink>
          </li>
        ))}
        {button && (
          <li className="min-w-0">
            <button type="button" onClick={button.onClick} aria-expanded={button.expanded} className={itemClass(button.active)}>
              <ActiveMark on={button.active} />
              <button.icon size={21} strokeWidth={button.active ? 2 : 1.6} aria-hidden />
              <span className="max-w-full truncate px-0.5">{button.label}</span>
            </button>
          </li>
        )}
      </ul>
    </nav>
    </div>
  </>);
}
