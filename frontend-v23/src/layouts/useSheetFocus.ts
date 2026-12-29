import { useEffect, useRef } from "react";

/**
 * N5D (WCAG 2.4.3 orden del foco, 2.1.2 sin trampas, 2.4.11 foco no tapado): una hoja modal de la barra inferior
 * («Más», «Todas las secciones»).
 * - Al abrirse, el foco va a su botón de cerrar (`[data-sheet-close]`).
 * - El tabulador recorre solo la hoja mientras está abierta; Esc la cierra.
 * - Al cerrarse (por cualquier vía), el foco vuelve a lo que lo tenía al abrir (la pestaña «Más»), salvo que se haya
 *   elegido un destino (`returnFocus = false`): entonces lo maneja la navegación.
 */
export function useSheetFocus(open: boolean, close: () => void) {
  const sheet = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const restore = useRef(true);
  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    restore.current = true;
    sheet.current?.querySelector<HTMLElement>("[data-sheet-close]")?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key !== "Tab" || !sheet.current) return;
      const f = [...sheet.current.querySelectorAll<HTMLElement>("a[href], button:not([tabindex='-1'])")];
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      const back = opener.current;
      if (restore.current && back) requestAnimationFrame(() => back.isConnected && back.focus({ preventScroll: true }));
    };
  }, [open, close]);
  /** Llamar antes de cerrar al elegir un destino: no se devuelve el foco a la pestaña. */
  const navigated = () => { restore.current = false; };
  return { sheet, navigated };
}
