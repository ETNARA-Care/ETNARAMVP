import "./professional.css";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, Lock, Search, X } from "lucide-react";
import { PUERTO_RICO_MUNICIPALITIES } from "@/features/smartmatch/municipalities";
import type { AvailabilitySlot } from "@/api/professionalProfile";

/**
 * ETNARA Perfil Profesional · piezas de interfaz compartidas (mobile-first, identidad ETNARA: marfil, azul marino y
 * verde salvia; objetivos táctiles de 44 px o más; cada control con su etiqueta).
 */

export function ProfessionalCard({ title, description, children, className = "" }: { title?: string; description?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[0_1px_2px_rgba(15,24,48,0.04)] ${className}`}>
      {title && <h2 className="font-display text-[length:var(--text-h3)] leading-tight text-[var(--color-text-primary)]">{title}</h2>}
      {description && <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{description}</p>}
      <div className={title || description ? "mt-4" : ""}>{children}</div>
    </section>
  );
}

/** Aviso fijo: lo que aquí se guarda es privado. */
export function PrivacyNote({ children = "Privado: ninguna organización ve esto sin tu permiso." }: { children?: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-[var(--radius-md)] bg-[var(--color-ivory-100)] px-3 py-2.5 text-[length:var(--text-caption)] text-[var(--color-text-secondary)]" data-testid="privacy-note">
      <Lock size={14} aria-hidden className="mt-0.5 shrink-0 text-[var(--color-success-700)]" />
      <span>{children}</span>
    </p>
  );
}

/** Grupo de opciones de selección múltiple en forma de chips (cada chip es un checkbox real). */
export function ChipGroup({ legend, options, value, onChange, max }: {
  legend: string; options: ReadonlyArray<{ value: string; label: string }>; value: string[]; onChange: (next: string[]) => void; max?: number;
}) {
  const toggle = (v: string) => {
    if (value.includes(v)) onChange(value.filter((x) => x !== v));
    else if (!max || value.length < max) onChange([...value, v]);
  };
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-[length:var(--text-small)] font-medium text-[var(--color-text-primary)]">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value.includes(o.value);
          return (
            <label key={o.value} className={`inline-flex min-h-11 cursor-pointer select-none items-center gap-1.5 rounded-[var(--radius-pill)] border px-4 text-[length:var(--text-small)] transition-colors focus-within:ring-2 focus-within:ring-[var(--color-navy-700)] ${on ? "border-[var(--color-navy-800)] bg-[var(--color-navy-800)] text-white" : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-ivory-100)]"}`}>
              <input type="checkbox" className="sr-only" checked={on} onChange={() => toggle(o.value)} />
              {on && <Check size={14} aria-hidden />}
              {o.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Interruptor accesible (role="switch"). */
export function Switch({ label, description, checked, onChange }: { label: string; description?: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <div>
        <p id={id} className="text-[length:var(--text-body)] text-[var(--color-text-primary)]">{label}</p>
        {description && <p className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">{description}</p>}
      </div>
      <button type="button" role="switch" aria-checked={checked} aria-labelledby={id} onClick={() => onChange(!checked)}
        className={`relative h-8 w-14 shrink-0 rounded-[var(--radius-pill)] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-navy-700)] ${checked ? "bg-[var(--color-success-700)]" : "bg-[var(--color-slate-200)]"}`}>
        <span aria-hidden className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${checked ? "left-7" : "left-1"}`} />
      </button>
    </div>
  );
}

export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div>
      <div className="h-2.5 w-full overflow-hidden rounded-[var(--radius-pill)] bg-[var(--color-ivory-200)]" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className="h-full rounded-[var(--radius-pill)] bg-[var(--color-success-700)] transition-all" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-2 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{label}</p>
    </div>
  );
}

const normalize = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Buscador de municipios con chips: hasta `max`, sin repetidos, solo los 78 de Puerto Rico. */
export function MunicipalityPicker({ value, onChange, max }: { value: string[]; onChange: (next: string[]) => void; max: number }) {
  const [query, setQuery] = useState("");
  const inputId = useId();
  const matches = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return [];
    return PUERTO_RICO_MUNICIPALITIES.filter((m) => normalize(m).includes(q) && !value.includes(m)).slice(0, 8);
  }, [query, value]);
  const full = value.length >= max;
  const add = (m: string) => { if (!full && !value.includes(m)) onChange([...value, m]); setQuery(""); };
  return (
    <div className="flex flex-col gap-3">
      <label htmlFor={inputId} className="text-[length:var(--text-small)] font-medium text-[var(--color-text-primary)]">Buscar municipio</label>
      <div className="relative">
        <Search size={18} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
        <input id={inputId} type="search" value={query} disabled={full} onChange={(e) => setQuery(e.target.value)} autoComplete="off"
          placeholder={full ? `Llegaste a ${max}` : "Escribe un municipio"}
          className="h-11 w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] pl-10 pr-3 text-[var(--color-text-primary)] focus:border-[var(--color-navy-700)] disabled:bg-[var(--color-ivory-100)]" />
      </div>
      {matches.length > 0 && (
        <ul className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)]" aria-label="Resultados">
          {matches.map((m) => (
            <li key={m}><button type="button" onClick={() => add(m)} className="flex min-h-11 w-full items-center px-4 text-left text-[var(--color-text-primary)] hover:bg-[var(--color-ivory-100)]">{m}</button></li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2" aria-live="polite">
        {value.map((m) => (
          <button key={m} type="button" onClick={() => onChange(value.filter((x) => x !== m))} aria-label={`Quitar ${m}`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--color-navy-800)] bg-[var(--color-accent-100)] px-4 text-[length:var(--text-small)] text-[var(--color-text-primary)]">
            {m}<X size={14} aria-hidden />
          </button>
        ))}
      </div>
      <p className="text-[length:var(--text-small)] font-medium text-[var(--color-text-primary)]" data-testid="municipality-count">{value.length} de {max} seleccionados</p>
    </div>
  );
}

/** Franjas de la rejilla semanal (06–12, 12–18 y 18–06, esta última cruza la medianoche). */
export const AVAILABILITY_BANDS = [
  { key: "manana", label: "Mañana", start: "06:00", end: "12:00" },
  { key: "tarde", label: "Tarde", start: "12:00", end: "18:00" },
  { key: "noche", label: "Noche", start: "18:00", end: "06:00" },
] as const;
/** Lunes primero (0 = domingo en el servidor). */
export const WEEK = [
  { weekday: 1, short: "L", long: "lunes" }, { weekday: 2, short: "M", long: "martes" }, { weekday: 3, short: "X", long: "miércoles" },
  { weekday: 4, short: "J", long: "jueves" }, { weekday: 5, short: "V", long: "viernes" }, { weekday: 6, short: "S", long: "sábado" },
  { weekday: 0, short: "D", long: "domingo" },
] as const;

export function AvailabilityGrid({ value, onChange, max }: { value: AvailabilitySlot[]; onChange: (next: AvailabilitySlot[]) => void; max: number }) {
  const has = (weekday: number, start: string) => value.some((s) => s.weekday === weekday && s.start === start);
  const toggle = (weekday: number, start: string, end: string) => {
    if (has(weekday, start)) onChange(value.filter((s) => !(s.weekday === weekday && s.start === start)));
    else if (value.length < max) onChange([...value, { weekday, start, end }]);
  };
  return (
    <div>
      <table className="w-full table-fixed border-separate border-spacing-[3px] text-[length:var(--text-small)]">
        <caption className="sr-only">Disponibilidad semanal por franjas</caption>
        <thead>
          <tr><th scope="col" className="w-[3.75rem]" />{WEEK.map((d) => <th key={d.weekday} scope="col" className="font-medium text-[var(--color-text-secondary)]"><abbr title={d.long} className="no-underline">{d.short}</abbr></th>)}</tr>
        </thead>
        <tbody>
          {AVAILABILITY_BANDS.map((b) => (
            <tr key={b.key}>
              <th scope="row" className="pr-1 text-left text-[length:var(--text-caption)] font-normal text-[var(--color-text-primary)]">{b.label}</th>
              {WEEK.map((d) => {
                const on = has(d.weekday, b.start);
                return (
                  <td key={d.weekday}>
                    <button type="button" aria-pressed={on} aria-label={`${b.label} del ${d.long}`} onClick={() => toggle(d.weekday, b.start, b.end)}
                      className={`h-11 w-full min-w-0 rounded-[var(--radius-sm)] border transition-colors ${on ? "border-[var(--color-success-700)] bg-[var(--color-success-700)]" : "border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-ivory-100)]"}`}>
                      {on && <Check size={16} aria-hidden className="mx-auto text-white" />}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-[length:var(--text-small)] text-[var(--color-text-secondary)]" data-testid="slot-count">{value.length} franjas · máximo {max}</p>
    </div>
  );
}

/**
 * Verificación de seguridad (Cloudflare Turnstile). Solo se carga si la clave pública VITE_TURNSTILE_SITE_KEY está
 * configurada; sin ella el registro no se puede enviar (el servidor también la exige).
 */
declare global { interface Window { turnstile?: { render: (el: HTMLElement, opts: Record<string, unknown>) => string; remove: (id: string) => void } } }
export const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "";
export function TurnstileWidget({ onToken }: { onToken: (token: string | undefined) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !ref.current) return;
    let widgetId: string | null = null;
    const render = () => {
      if (!ref.current || !window.turnstile) return;
      widgetId = window.turnstile.render(ref.current, {
        sitekey: TURNSTILE_SITE_KEY, language: "es", appearance: "always",
        callback: (t: string) => onToken(t), "expired-callback": () => onToken(undefined), "error-callback": () => onToken(undefined),
      });
    };
    if (window.turnstile) render();
    else {
      const existing = document.querySelector<HTMLScriptElement>("script[data-turnstile]");
      const script = existing ?? Object.assign(document.createElement("script"), { src: "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit", async: true });
      script.dataset.turnstile = "1";
      script.addEventListener("load", render);
      if (!existing) document.head.appendChild(script);
    }
    return () => { if (widgetId && window.turnstile) window.turnstile.remove(widgetId); };
  }, [onToken]);
  if (!TURNSTILE_SITE_KEY) return null;
  return <div ref={ref} className="min-h-[65px]" aria-label="Verificación de seguridad" />;
}
