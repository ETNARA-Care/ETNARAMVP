import { useState } from "react";
import { getToken } from "@/auth/token";
import { centralErrorMessage, NO_SESSION } from "@/api/networkCentralRules";
import { useCentralLoad } from "./useCentralLoad";

/**
 * N5B (A6): lista de Central paginada con cursor. Las páginas siguientes van unidas a la respuesta EXACTA de la primera
 * (como la auditoría de N5A): si la primera se vuelve a pedir (otro filtro, recargar), se descartan, para no pegar un
 * cursor viejo a una lista nueva. Con `enabled` en false no pide nada (el backend no admite paginación).
 */
export function usePagedCentral<T>(loadPage: (cursor: string | null, token: string) => Promise<{ items: T[]; nextCursor: string | null }>, deps: unknown[], enabled: boolean) {
  const first = useCentralLoad(async (t) => (enabled ? loadPage(null, t) : null), [...deps, enabled]);
  const [more, setMore] = useState<{ base: unknown; items: T[]; cursor: string | null } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const base = first.data;
  const extra = base && more && more.base === base ? more : null;
  const items = base ? [...base.items, ...(extra?.items ?? [])] : null;
  const cursor = base ? (extra ? extra.cursor : base.nextCursor) : null;
  /** Devuelve el primer elemento nuevo (para llevar el foco a él por su id), o null si no llegó ninguno. */
  async function loadMore(): Promise<T | null> {
    const token = getToken();
    if (!token) { setMoreError(centralErrorMessage(NO_SESSION)); return null; }
    if (!cursor || !base) return null;
    setLoadingMore(true); setMoreError(null);
    try {
      const r = await loadPage(cursor, token);
      setMore({ base, items: [...(extra?.items ?? []), ...r.items], cursor: r.nextCursor });
      setAnnounce(`Se cargaron ${r.items.length} más${r.nextCursor ? "" : "; no hay más"}.`);
      return r.items[0] ?? null;
    } catch (e) { setMoreError(centralErrorMessage(e)); return null; } finally { setLoadingMore(false); }
  }
  return { items, error: first.error, reload: first.reload, cursor, loadMore, loadingMore, moreError, announce };
}
