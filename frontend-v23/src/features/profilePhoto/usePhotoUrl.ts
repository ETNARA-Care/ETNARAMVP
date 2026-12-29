import { useEffect, useState } from "react";
import { getToken } from "@/auth/token";

/**
 * 219 · Carga una foto protegida (Blob) y la convierte en una URL local (blob:) que se libera al cambiar o desmontar.
 * Cualquier error (sin foto, sin permiso, función apagada, sin conexión) deja `null`: el Avatar muestra las iniciales.
 * `key` cambia para volver a pedirla (por ejemplo, la versión tras subir una foto nueva).
 */
export function usePhotoUrl(load: ((token: string) => Promise<Blob>) | null, key: string | number | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let created: string | null = null;
    const token = getToken();
    if (!load || !token || key === null) { setUrl(null); return; }
    load(token)
      .then((blob) => {
        if (!alive || !blob.type.startsWith("image/")) return;
        created = URL.createObjectURL(blob);
        setUrl(created);
      })
      .catch(() => { if (alive) setUrl(null); });
    // Se deja de mostrar la imagen ANTES de liberar su URL (evita un instante de imagen rota; revisión independiente, 9).
    return () => { alive = false; if (created) { setUrl((current) => (current === created ? null : current)); URL.revokeObjectURL(created); } };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` decide cuándo volver a pedirla
  }, [key]);
  return url;
}
