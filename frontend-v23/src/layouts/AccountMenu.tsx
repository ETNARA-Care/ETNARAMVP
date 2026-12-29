import { useEffect, useId, useRef, useState } from "react";
import { LanguageSwitcher } from "@/features/i18n/LanguageSwitcher";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { ArrowLeftRight, Languages, LogOut, Settings, ShieldCheck, TriangleAlert } from "lucide-react";
import { getMyMfa } from "@/api/auth";
import { getToken } from "@/auth/token";
import { Avatar } from "@/components/ui";

function useDismiss(open: boolean, close: () => void, trigger: { current: HTMLButtonElement | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent | TouchEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    // N5D (WCAG 2.4.3): con Esc el foco vuelve al botón que abrió el panel (no se pierde en la página).
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { close(); trigger.current?.focus({ preventScroll: true }); } };
    document.addEventListener("mousedown", down);
    document.addEventListener("touchstart", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("touchstart", down);
      document.removeEventListener("keydown", key);
    };
  }, [open, close, trigger]);
  return ref;
}

/**
 * N5D: es un panel que se despliega (patrón «disclosure» de WAI-ARIA), no un `role="menu"`: no ofrece la navegación con
 * flechas que ese rol promete y contiene textos y el selector de idioma (axe: aria-required-children). Todo mide 44 px.
 *
 * Menú de la cuenta desde el encabezado (avatar), igual en los tres portales:
 * Configuración y Cerrar sesión (y Cambiar organización si hay varias).
 * `logoutWarning`: si hay algo pendiente (p. ej. registros sin enviar), se pide
 * confirmación antes de cerrar la sesión. Con `onDiscardAndLogout` (C3) se ofrece
 * además descartarlo, con una segunda confirmación; por defecto se conserva.
 */
export function AccountMenu({ userLabel, roleLabel, settingsTo, onLogout, canSwitchOrganization = false, logoutWarning, onDiscardAndLogout, showDetailsFrom = "xl" }: {
  userLabel: string;
  roleLabel: string;
  /** N3: sin `settingsTo` no se muestra «Configuración» (portal solo Network, que no tiene esa pantalla). */
  settingsTo?: string;
  onLogout: () => Promise<void>;
  canSwitchOrganization?: boolean;
  logoutWarning?: string | null;
  onDiscardAndLogout?: () => Promise<void>;
  showDetailsFrom?: "xl" | "never";
}) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const close = () => { setOpen(false); setConfirming(false); setDiscarding(false); };
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const ref = useDismiss(open, close, trigger);
  const navigate = useNavigate();
  const { t } = useTranslation("shell");
  // 3B-P: "Security" (passkeys) appears only when the backend offers passkeys (GET /me/mfa carries `passkeys`).
  // Asked once, the first time the menu opens; with the current backend the field is absent and nothing changes.
  const [passkeysOffered, setPasskeysOffered] = useState<boolean | null>(null);
  useEffect(() => {
    if (!open || passkeysOffered !== null) return;
    const token = getToken();
    if (!token) return;
    getMyMfa(token).then((s) => setPasskeysOffered(Boolean(s.passkeys))).catch(() => setPasskeysOffered(false));
  }, [open, passkeysOffered]);
  const item = "flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left text-sm";

  function logout() {
    if (logoutWarning && !confirming) { setConfirming(true); return; }
    close();
    void onLogout();
  }

  function discardAndLogout() {
    if (!onDiscardAndLogout) return;
    if (!discarding) { setDiscarding(true); return; }
    close();
    void onDiscardAndLogout();
  }

  return (
    // N5D (WCAG 2.4.11): si el foco sale del panel con el tabulador, se cierra (no tapa lo que se enfoca después).
    <div ref={ref} className="relative" onBlur={(e) => { if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) close(); }}>
      <button ref={trigger} type="button" onClick={() => (open ? close() : setOpen(true))} aria-expanded={open} aria-controls={panelId} aria-label={t("account.menu")}
        className={`flex min-h-11 min-w-11 items-center justify-center gap-2.5 rounded-[10px] p-[5px] hover:bg-[var(--color-text-primary)]/5 ${showDetailsFrom === "xl" ? "xl:pr-2.5" : ""}`}>
        <Avatar name={userLabel} size={34} />
        {showDetailsFrom === "xl" && (
          <span className="hidden max-w-[180px] text-left leading-tight xl:block">
            <span className="block truncate text-sm font-medium text-[var(--color-text-primary)]">{userLabel}</span>
            <span className="block text-xs text-[var(--color-text-secondary)]">{roleLabel}</span>
          </span>
        )}
      </button>
      {open && (
        <div id={panelId} className="absolute right-0 top-full z-[var(--z-overlay)] mt-2 w-[min(280px,calc(100vw-2rem))] rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5 shadow-[var(--shadow-raised)]">
          <p className="truncate px-3 pb-2 pt-2 text-xs text-[var(--color-text-muted)]">{userLabel}</p>
          {canSwitchOrganization && (
            <button type="button" onClick={() => { close(); navigate("/select-organization"); }} className={`${item} hover:bg-[var(--color-ivory-100)] md:hidden`}>
              <ArrowLeftRight size={16} aria-hidden />{t("account.switchOrganization")}
            </button>
          )}
          {settingsTo && (
          <button type="button" onClick={() => { close(); navigate(settingsTo); }} className={`${item} hover:bg-[var(--color-ivory-100)]`}>
            <Settings size={16} aria-hidden />{t("account.settings")}
          </button>
          )}
          {passkeysOffered && (
            <button type="button" onClick={() => { close(); navigate("/seguridad"); }} className={`${item} hover:bg-[var(--color-ivory-100)]`} data-testid="account-security">
              <ShieldCheck size={16} aria-hidden />{t("account.security")}
            </button>
          )}
          {/* Language: changes at once, stays chosen on this device (also after signing out). */}
          <div className="flex min-h-11 items-center justify-between gap-3 px-3 text-sm text-[var(--color-text-secondary)]" data-testid="account-language">
            <span className="flex items-center gap-3"><Languages size={16} aria-hidden />{t("account.language")}</span>
            <LanguageSwitcher tone="light" />
          </div>
          {confirming && logoutWarning && (
            <p role="alert" className="mx-1 my-1 flex gap-2 rounded-[10px] bg-[var(--color-warning-100,#fdf3dc)] p-2.5 text-xs text-[var(--color-warning-700,#8a5a00)]">
              <TriangleAlert size={15} aria-hidden className="mt-0.5 shrink-0" />{logoutWarning}
            </p>
          )}
          <button type="button" onClick={logout} className={`${item} text-[var(--color-danger-700)] hover:bg-[var(--color-danger-100)]`}>
            <LogOut size={16} aria-hidden />{confirming ? (onDiscardAndLogout ? t("account.confirmLogoutKeep") : t("account.confirmLogout")) : t("account.logout")}
          </button>
          {confirming && logoutWarning && onDiscardAndLogout && (
            <>
              {discarding && <p role="alert" className="mx-1 my-1 rounded-[10px] bg-[var(--color-danger-100)] p-2.5 text-xs text-[var(--color-danger-700)]">{t("account.discardWarning")}</p>}
              <button type="button" data-testid="discard-and-logout" onClick={discardAndLogout} className={`${item} text-[var(--color-text-secondary)] hover:bg-[var(--color-ivory-100)]`}>
                <TriangleAlert size={16} aria-hidden />{discarding ? t("account.confirmDiscard") : t("account.discardAndLogout")}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
