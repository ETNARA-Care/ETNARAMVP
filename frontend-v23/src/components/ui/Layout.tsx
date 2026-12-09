import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";

interface Crumb {
  label: string;
  href?: string;
}

interface PageHeaderProps {
  title: string;
  description?: string;
  breadcrumbs?: Crumb[];
  actions?: ReactNode;
  /** 8-dic: `brand` = encabezado sobre el azul de la marca (pestañas principales del portal). */
  tone?: "brand";
}

export function PageHeader({ title, description, breadcrumbs, actions, tone }: PageHeaderProps) {
  if (tone === "brand") return (
    <header data-page-banner className="etnara-hero-card etnara-page-banner mb-[var(--spacing-md)] flex flex-wrap items-end justify-between gap-x-6 gap-y-4 px-5 py-[1.125rem] sm:px-7 sm:py-6">
      <div className="min-w-0">
        <h1 data-ui="page-title" className="font-display text-[1.75rem] leading-[1.12] text-white sm:text-[2.1rem]">{title}</h1>
        {description && <p data-ui="page-description" className="mt-1.5 max-w-[60ch] text-sm leading-snug text-white/75 sm:text-base">{description}</p>}
      </div>
      {actions && <div className="etnara-banner-actions flex items-center gap-2">{actions}</div>}
    </header>
  );
  return (
    <div className="flex flex-col gap-2 pb-[var(--spacing-md)]">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[var(--text-small)] text-[var(--color-text-secondary)]">
          {breadcrumbs.map((c, i) => (
            <span key={c.label} className="flex items-center gap-1">
              {i > 0 && <ChevronRight size={14} aria-hidden />}
              {c.href ? <a href={c.href} className="hover:underline">{c.label}</a> : <span>{c.label}</span>}
            </span>
          ))}
        </nav>
      )}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
 <h1 data-ui="page-title" className="font-display text-[var(--text-h1)] text-[var(--color-text-primary)]">{title}</h1>
 {description && <p data-ui="page-description" className="text-[var(--text-body)] text-[var(--color-text-secondary)] mt-1">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function SectionHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <div className="flex items-center justify-between mb-[var(--spacing-xs)]">
      <h2 className="font-display text-[var(--text-h3)] text-[var(--color-text-primary)]">{title}</h2>
      {actions}
    </div>
  );
}
