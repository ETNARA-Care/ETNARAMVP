import { useCallback, useEffect, useState } from "react";
import { BedDouble } from "lucide-react";
import { useTranslation } from "react-i18next";
import { getToken } from "@/auth/token";
import { residentialApi, residentialErrorMessage, type ResidentialEstablishmentSummary } from "@/api/residential";
import { Button, Card, Skeleton, useToast } from "@/components/ui";
import { HistoryDialog, PlaceDialog } from "@/pages/agency/residential/ResidentialEstablishmentPage";

type Placement = { establishmentId: string; establishmentName: string; roomId: string | null; roomLabel: string | null } | null;

/**
 * 29-nov (hogares): establecimiento y habitación desde la ficha del residente, con nombres (nunca el identificador).
 * Reutiliza la ubicación de la 171 (PUT …/placement: capacidad, permisos de administración, motivo e historial de
 * traslados) y sus diálogos. Un residente activo sin establecimiento se puede ubicar aquí por primera vez.
 */
export function ResidentialPlacementCard({ organizationId, recipientId, displayName, active, onChanged }: {
  organizationId: string; recipientId: string; displayName: string; active: boolean; onChanged?: () => void;
}) {
  const { t } = useTranslation("residential");
  const toast = useToast();
  const [establishments, setEstablishments] = useState<ResidentialEstablishmentSummary[] | null>(null);
  const [placement, setPlacement] = useState<Placement | undefined>(undefined);
  const [dialog, setDialog] = useState<"place" | "history" | null>(null);
  // Un fallo de conexión o del servidor NO es «sin ubicar»: se muestra el error y se ofrece reintentar.
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const token = getToken(); if (!token) return;
    setLoadError(null); setPlacement(undefined);
    try {
      const list = (await residentialApi.listEstablishments(organizationId, token)).establishments;
      setEstablishments(list);
      let found: Placement = null;
      for (const e of list) {
        const d = (await residentialApi.getEstablishment(organizationId, e.id, token)).establishment;
        for (const u of d.units) for (const r of u.rooms) if (r.occupants.some((o) => o.id === recipientId)) found = { establishmentId: e.id, establishmentName: e.name, roomId: r.id, roomLabel: u.isGeneral ? r.name : `${u.name} · ${r.name}` };
        if (!found && d.residentsWithoutRoom.some((o) => o.id === recipientId)) found = { establishmentId: e.id, establishmentName: e.name, roomId: null, roomLabel: null };
        if (found) break;
      }
      setPlacement(found);
    } catch (e) { setLoadError(residentialErrorMessage(e)); }
  }, [organizationId, recipientId]);
  useEffect(() => { void load(); }, [load]);

  const activeEstablishments = (establishments ?? []).filter((e) => e.status === "active");
  const person = { id: recipientId, displayName };
  return (
    <Card data-testid="resident-placement">
      <div className="flex items-center gap-2 mb-4"><BedDouble size={21} /><h2 className="font-medium text-[var(--color-text-primary)]">{t("residentPlacement.title")}</h2></div>
      {loadError ? (
        <div className="flex flex-col gap-2" role="alert" data-testid="resident-placement-error">
          <p className="text-[var(--text-small)] text-[var(--color-danger-700)]">{t("residentPlacement.loadError")} {loadError}</p>
          <div><Button size="sm" variant="secondary" onClick={() => void load()}>{t("residentPlacement.retry")}</Button></div>
        </div>
      ) : placement === undefined ? <Skeleton className="h-16" /> : (
        <div className="flex flex-col gap-3">
          <dl className="flex flex-col gap-2">
            <div><dt className="text-[var(--text-caption)] text-[var(--color-text-muted)]">{t("residentPlacement.establishment")}</dt>
              <dd className="text-[var(--text-body)] text-[var(--color-text-primary)]">{placement?.establishmentName ?? t("residentPlacement.none")}</dd></div>
            <div><dt className="text-[var(--text-caption)] text-[var(--color-text-muted)]">{t("residentPlacement.room")}</dt>
              <dd className="text-[var(--text-body)] text-[var(--color-text-primary)]">{placement?.roomLabel ?? t("residentPlacement.noRoom")}</dd></div>
          </dl>
          {!placement && active && <p className="text-[var(--text-small)] text-[var(--color-warning-700)]" role="status">{t("residentPlacement.notPlaced")}</p>}
          <div className="flex flex-wrap gap-2">
            {active && activeEstablishments.length > 0 && <Button size="sm" variant="secondary" onClick={() => setDialog("place")}>{placement ? t("residentPlacement.change") : t("residentPlacement.place")}</Button>}
            <Button size="sm" variant="ghost" onClick={() => setDialog("history")}>{t("residentPlacement.history")}</Button>
          </div>
          {active && activeEstablishments.length === 0 && <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{t("residentPlacement.noEstablishments")}</p>}
        </div>
      )}
      {dialog === "place" && activeEstablishments.length > 0 && (
        <PlaceDialog person={person} currentRoomId={placement?.roomId ?? null} establishmentId={placement?.establishmentId ?? activeEstablishments[0].id}
          currentEstablishmentId={placement?.establishmentId ?? null} organizationId={organizationId} establishments={activeEstablishments} onClose={() => setDialog(null)}
          onSave={async (body) => {
            const token = getToken(); if (!token) return;
            try {
              const r = await residentialApi.placeResident(organizationId, recipientId, body, token);
              toast.show(r.placement.overCapacity ? t("establishments.toasts.placedOver") : t("establishments.toasts.placed"), r.placement.overCapacity ? "warning" : "success");
              setDialog(null); await load(); onChanged?.();
            } catch (e) { toast.show(residentialErrorMessage(e), "danger"); }
          }} />
      )}
      {dialog === "history" && <HistoryDialog organizationId={organizationId} person={person} onClose={() => setDialog(null)} />}
    </Card>
  );
}
