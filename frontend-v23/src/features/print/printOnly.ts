import { useEffect } from "react";

/**
 * 29-nov (hogares): impresión limpia desde iPhone. Mientras el componente está montado, al imprimir solo sale lo marcado
 * con `data-print-only` (sin menú, encabezado fijo, franja ni avisos): ver «etnara-print-only» en styles/tokens.css.
 */
export function usePrintOnly(): void {
  useEffect(() => {
    document.body.classList.add("etnara-print-only");
    return () => document.body.classList.remove("etnara-print-only");
  }, []);
}

/**
 * Página horizontal al imprimir, solo mientras el componente está montado (el calendario semanal). Así la orientación
 * no es una regla global: agencias, independientes, guías y la hoja del QR imprimen como siempre.
 */
export function useLandscapePrint(): void {
  useEffect(() => {
    const style = document.createElement("style");
    style.setAttribute("data-etnara-landscape-print", "");
    style.textContent = "@media print { @page { size: landscape; margin: 8mm; } }";
    document.head.appendChild(style);
    return () => style.remove();
  }, []);
}

/** ¿Abierto como app de la pantalla de inicio? Ahí iOS no abre el diálogo de impresión con window.print(). */
export function isStandaloneApp(): boolean {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || (typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches);
}

/** Imprime; en la app de la pantalla de inicio explica que hay que abrirla en Safari (en lugar de no hacer nada). */
export function printOrExplain(explain: () => void): void {
  if (isStandaloneApp()) { explain(); return; }
  window.print();
}
