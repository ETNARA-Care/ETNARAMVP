function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
}

/**
 * Círculo con la foto de perfil (219) o, si no hay foto o no se puede ver, las iniciales. `src` solo se usa si es una
 * URL local (blob:) creada a partir de la imagen que entrega el backend; nunca una dirección externa.
 */
export function Avatar({ name, size = 40, src = null }: { name: string; size?: number; src?: string | null }) {
  if (src && src.startsWith("blob:")) {
    return (
      <img
        src={src}
        alt={name}
        width={size}
        height={size}
        draggable={false}
        className="shrink-0 rounded-full bg-[var(--color-ivory-100)] object-cover"
        style={{ width: size, height: size }}
        data-testid="avatar-photo"
      />
    );
  }
  return (
    <div
      role="img"
      aria-label={name}
      className="flex items-center justify-center rounded-full bg-[var(--color-navy-800)] text-white font-medium shrink-0"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {initials(name)}
    </div>
  );
}
