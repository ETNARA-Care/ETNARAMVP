import { useCallback, useEffect, useState } from "react";
import { Inbox } from "lucide-react";
import { getToken } from "@/auth/token";
import { connectTransfersApi, type ConnectDecision, type ConnectTransfer } from "@/api/connect";
import { Badge, Button, Card, Input, Skeleton, useToast } from "@/components/ui";

/**
 * 182 · C-4: «Servicios desde ETNARA Connect». Familias que autorizaron pasar a Care un servicio contratado en Connect.
 * Administración y supervisión aceptan (creando la persona atendida o usando la ya enlazada a esa familia) o rechazan
 * con un motivo. Sin duplicados: si ESA persona ya tiene una persona atendida enlazada, solo se ofrece esa; las otras
 * personas de la misma familia aparecen como sugerencia (una familia puede contratar para varias personas).
 * Con la integración apagada (404) o sin permiso (403) el panel no aparece.
 */
const money = (c?: number) => (typeof c === "number" ? (c / 100).toLocaleString("es-PR", { style: "currency", currency: "USD" }) : "");
const fecha = (iso?: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("es-PR", { day: "numeric", month: "short", year: "numeric" }) : "");

export function ConnectTransfersPanel({ organizationId }: { organizationId: string }) {
  const { show } = useToast();
  const [rows, setRows] = useState<ConnectTransfer[] | null | "hidden" | "error">(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [nombre, setNombre] = useState<Record<string, { firstName: string; lastName: string }>>({});
  const [motivo, setMotivo] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const token = getToken(); if (!token) return;
    try { setRows((await connectTransfersApi.list(organizationId, token)).transfers); }
    catch (e) { const s = (e as { status?: number } | null)?.status; setRows(s === 404 || s === 403 ? "hidden" : "error"); }
  }, [organizationId]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- load on mount, as the other panels
  useEffect(() => { void load(); }, [load]);
  if (rows === "hidden") return null;

  async function decide(t: ConnectTransfer, body: ConnectDecision, ok: string) {
    const token = getToken(); if (!token) return;
    setBusy(t.id);
    try { await connectTransfersApi.decide(organizationId, t.id, body, token); show(ok, "success"); }
    catch (e) { show((e as { code?: string } | null)?.code === "CONNECT_RECIPIENT_ALREADY_LINKED" ? "Esta familia ya tiene una persona atendida enlazada: usa esa." : "No se pudo guardar la decisión.", "danger"); }
    finally { setBusy(null); await load(); }
  }

  const pendientes = Array.isArray(rows) ? rows.filter((r) => r.status === "pending") : [];
  return (
    <Card aria-label="Servicios desde ETNARA Connect" data-testid="connect-transfers">
      <p className="flex items-center gap-2 font-medium text-[var(--color-text-primary)]"><Inbox size={20} aria-hidden /> Servicios desde ETNARA Connect</p>
      <p className="mt-1 text-[var(--text-small)] text-[var(--color-text-secondary)]">Familias que autorizaron pasar a Care un servicio contratado en Connect. Solo llega lo que la familia autorizó.</p>
      {rows === null ? <Skeleton className="mt-3 h-12" />
        : rows === "error" ? <p className="mt-2 text-[var(--text-small)] text-[var(--color-danger-700)]">No se pudo cargar la lista.</p>
        : pendientes.length === 0 ? <p className="mt-2 text-[var(--text-small)] text-[var(--color-text-muted)]">No hay servicios pendientes.</p>
        : <ul className="mt-3 flex flex-col gap-3">{pendientes.map((t) => {
            const p = t.payload; const n = nombre[t.id] ?? { firstName: "", lastName: "" };
            return <li key={t.id} className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-3">
              <div className="flex items-center justify-between gap-2"><p className="font-medium">{p?.familia.nombre}{p?.persona ? ` · para ${p.persona.etiqueta}` : ""}</p><Badge tone="warning">Pendiente</Badge></div>
              <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{p?.familia.correo}{p?.municipio ? ` · ${p.municipio}` : ""}</p>
              <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">Desde {fecha(p?.servicio.inicio)}{p?.servicio.precio ? ` · ${money(p.servicio.precio.centavos)} por ${p.servicio.precio.unidad}` : ""}</p>
              {t.linkedRecipient
                ? <Button className="mt-2" disabled={busy === t.id} onClick={() => void decide(t, { decision: "accept", recipientId: t.linkedRecipient!.id }, "Servicio aceptado.")}>Aceptar para {t.linkedRecipient.firstName} {t.linkedRecipient.lastName}</Button>
                : <>
                  {(t.familyRecipients ?? []).length > 0 && <div className="mt-2 flex flex-col gap-1" data-testid="sugerencias-familia">
                    <p className="text-[var(--text-caption)] text-[var(--color-text-muted)]">Esta familia ya tiene personas atendidas. Si es la misma persona, úsala:</p>
                    {t.familyRecipients!.map((r) => <Button key={r.id} variant="secondary" disabled={busy === t.id} onClick={() => void decide(t, { decision: "accept", recipientId: r.id }, "Servicio aceptado.")}>Es {r.firstName} {r.lastName}</Button>)}
                  </div>}
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Input label="Nombre de la persona atendida" value={n.firstName} maxLength={80} onChange={(e) => setNombre((m) => ({ ...m, [t.id]: { ...n, firstName: e.target.value } }))} />
                    <Input label="Apellidos" value={n.lastName} maxLength={80} onChange={(e) => setNombre((m) => ({ ...m, [t.id]: { ...n, lastName: e.target.value } }))} />
                    <Button disabled={busy === t.id || !n.firstName.trim() || !n.lastName.trim()} onClick={() => void decide(t, { decision: "accept", newRecipient: { firstName: n.firstName.trim(), lastName: n.lastName.trim() } }, "Persona atendida creada y servicio aceptado.")}>Aceptar y crear persona atendida</Button>
                  </div>
                </>}
              <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end">
                <Input label="Motivo para rechazar" value={motivo[t.id] ?? ""} maxLength={300} onChange={(e) => setMotivo((m) => ({ ...m, [t.id]: e.target.value }))} />
                <Button variant="ghost" disabled={busy === t.id || (motivo[t.id] ?? "").trim().length < 3} onClick={() => void decide(t, { decision: "reject", reason: (motivo[t.id] ?? "").trim() }, "Servicio rechazado. Se avisó a la familia en Connect.")}>Rechazar</Button>
              </div>
            </li>;
          })}</ul>}
    </Card>
  );
}
