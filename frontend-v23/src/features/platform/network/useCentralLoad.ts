import { useCallback, useEffect, useRef, useState } from "react";
import { getToken } from "@/auth/token";

/** Lectura autenticada con recarga. Sin caché: siempre la respuesta del servidor. */
export function useCentralLoad<T>(load: (token: string) => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const seq = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);
  const reload = useCallback(async () => {
    const token = getToken();
    const mine = ++seq.current;
    setError(null);
    if (!token) { setError({ status: 403 }); return false; }
    // Devuelve si la recarga tuvo éxito (N5B: para no anunciar una recarga que falló).
    try { const r = await run(token); if (mine === seq.current) setData(r); return true; }
    catch (e) { if (mine === seq.current) { setError(e); setData(null); } return false; }
  }, [run]);
  useEffect(() => { setData(null); void reload(); }, [reload]);
  return { data, error, reload, setData };
}
