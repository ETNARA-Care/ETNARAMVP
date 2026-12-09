import type { ReactNode } from "react";

/**
 * Franja de saludo del inicio (8-dic): azul de la marca con la cuadrícula de la apertura.
 * Va a sangre dentro del `main` del portal; la primera tarjeta que le sigue sube sobre ella.
 */
export function HomeHero({ eyebrow, title, children, bleed }: { eyebrow: string; title: ReactNode; children?: ReactNode; bleed: string }) {
  return (
    <header data-home-hero className={`etnara-home-hero -mb-20 px-5 pb-28 pt-5 ${bleed}`}>
      <p className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-[#B9CDB3]">{eyebrow}</p>
      <h1 className="mt-2 font-[var(--font-display)] text-[2.375rem] leading-[1.08] text-white">{title}</h1>
      {children && <p data-home-summary className="mt-3 flex items-start gap-2 text-[0.9375rem] text-white/80"><span aria-hidden className="mt-[0.45rem] h-2 w-2 shrink-0 rounded-full bg-[#9CC0A2]" /><span className="min-w-0">{children}</span></p>}
    </header>
  );
}
