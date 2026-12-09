import type { ReactNode } from "react";

/**
 * Encabezado compacto de las páginas del portal (8-dic): tarjeta sobre el azul de la marca,
 * hermana menor de la franja del inicio (`HomeHero`).
 */
export function PageBanner({ eyebrow, title, description }: { eyebrow?: ReactNode; title: ReactNode; description?: ReactNode }) {
  return (
    <header data-page-banner className="etnara-hero-card etnara-page-banner px-5 py-[1.125rem]">
      {eyebrow && <p className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-[#B9CDB3]">{eyebrow}</p>}
      <h1 className={`${eyebrow ? "mt-1.5 " : ""}font-[var(--font-display)] text-[1.75rem] leading-[1.12] text-white`}>{title}</h1>
      {description && <p className="mt-1.5 text-sm leading-snug text-white/75">{description}</p>}
    </header>
  );
}
