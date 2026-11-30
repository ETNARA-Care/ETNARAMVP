import { useState } from "react";
import { getToken } from "@/auth/token";
import { createIncident } from "@/api/incidents";
import { BottomSheet, Button, Select, Textarea, useToast } from "@/components/ui";

/**
 * Formulario «Reportar incidente» del cuidador (el de la ficha del turno de agencias), compartido con «Mis residentes»
 * de Hogares (185). Mismos campos, textos y envío (POST /incidents); el servidor decide el permiso (asignación vigente
 * y, en hogares con HOGAR_PONCHES, la sesión de asistencia abierta) y crea los avisos.
 */
export function IncidentReportSheet({ open, onClose, organizationId, careRecipientId, errorMessage, onBusyChange }: {
  open: boolean;
  onClose: () => void;
  organizationId: string | null | undefined;
  careRecipientId: string | null | undefined;
  /** Cómo explicar un error de envío en esa pantalla. */
  errorMessage: (error: unknown) => string;
  onBusyChange?: (busy: boolean) => void;
}) {
  const { show } = useToast();
  const [saving, setSaving] = useState(false);
  const [incidentSeverity, setIncidentSeverity] = useState("Moderado");
  const [incidentDescription, setIncidentDescription] = useState("");
  const [incidentActions, setIncidentActions] = useState("");
  const busy = (value: boolean) => { setSaving(value); onBusyChange?.(value); };

  async function saveIncident() {
    const token = getToken();
    if (!organizationId || !careRecipientId || !token || !incidentDescription.trim()) return;
    busy(true);
    try {
      await createIncident(organizationId, {
        careRecipientId,
        severity: incidentSeverity,
        description: incidentDescription.trim(),
        ...(incidentActions.trim() ? { actionsTaken: incidentActions.trim() } : {}),
      }, token);
      show("Incidente reportado correctamente.", "success");
      onClose();
      setIncidentDescription("");
      setIncidentActions("");
    } catch (requestError) {
      show(errorMessage(requestError), "danger");
    } finally {
      busy(false);
    }
  }

  return (
    <BottomSheet
      open={open}
      onClose={() => !saving && onClose()}
      title="Reportar incidente"
      footer={<><Button variant="secondary" fullWidth disabled={saving} onClick={onClose}>Cancelar</Button><Button variant="danger" fullWidth disabled={saving || !incidentDescription.trim()} onClick={() => void saveIncident()}>{saving ? "Enviando..." : "Enviar reporte"}</Button></>}
    >
      <div className="flex flex-col gap-3">
        <Select label="Severidad" value={incidentSeverity} onChange={(event) => setIncidentSeverity(event.target.value)}>
          <option>Leve</option>
          <option>Moderado</option>
          <option>Grave</option>
          <option>Crítico</option>
        </Select>
        <Textarea label="¿Qué ocurrió?" value={incidentDescription} onChange={(event) => setIncidentDescription(event.target.value)} required placeholder="Describe lo ocurrido con claridad..." />
        <Textarea label="Acciones tomadas (opcional)" value={incidentActions} onChange={(event) => setIncidentActions(event.target.value)} placeholder="Ej. Se notificó al supervisor..." />
        <div className="rounded-[var(--radius-sm)] bg-[var(--color-ivory-100)] p-3">
          <p className="text-[var(--text-caption)] font-medium text-[var(--color-text-secondary)]">Al confirmar, ETNARA guardará el incidente usando el registro real de la organización. No se añadirá información que no hayas escrito.</p>
        </div>
      </div>
    </BottomSheet>
  );
}
