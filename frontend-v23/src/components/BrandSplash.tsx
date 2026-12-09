/**
 * Apertura de marca (8-dic): se muestra mientras se comprueba la sesión y al iniciar sesión.
 * Solo presentación; no decide nada sobre el acceso.
 */
export function BrandSplash({ label, busy = true }: { label: string; busy?: boolean }) {
  return (
    <div className="etnara-splash" role="status" aria-live="polite" aria-label={label} data-brand-splash>
      <div className={`etnara-splash-mark${busy ? " is-busy" : ""}`}>
        <img src={`${import.meta.env.BASE_URL}etnara-mark.svg`} alt="" width={72} height={72} />
      </div>
      <p className="etnara-splash-name" aria-hidden>ETNARA Care</p>
      <p className="etnara-splash-label" aria-hidden>{label}</p>
    </div>
  );
}
