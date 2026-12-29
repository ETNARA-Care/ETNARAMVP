import { PageBanner } from "@/components/PageBanner";
import { useCallback, useEffect, useState } from "react";
import { AppLockSetting } from "@/features/caregiver/AppLock";
import { AGENCY_APPROVAL_LABEL, showAgencyApproval } from "@/features/caregiver/credentialApproval";
import { useNavigate } from "react-router-dom";
import { Card, Badge, Button, Checkbox, Input, Skeleton, useToast } from "@/components/ui";
import { CalendarClock, CheckCircle2, LogOut, Plus, ShieldCheck, Trash2, Upload } from "lucide-react";
import { RealMessagingPanel } from "@/features/messaging/ConversationUI";
import { useMessagingRecipients } from "@/features/messaging/useMessagingRecipients";
import { useAuth } from "@/auth/AuthProvider";
import { hasOrgFeature } from "@/auth/orgFeatures";
import { isIndependentOrganization } from "@/features/practice/modality";
import { getToken } from "@/auth/token";
import { listMyCredentials, uploadMyCredentialDocument, type CredentialSummary } from "@/api/credentials";
import { getMyAvailability, saveMyAvailability, type MyAvailability } from "@/api/availability";
import { LocationConsentCard } from "@/features/serviceLocation/LocationConsentCard";
import { NotificationSettingsCard } from "@/features/push/NotificationSettingsCard";
import { ProfessionalEntryCard } from "@/features/professional/ProfessionalEntryCard";
import { MyProfileAvatar, ProfilePhotoEditor } from "@/features/profilePhoto/ProfilePhotoEditor";
import { GuideLink } from "@/features/residential/GuideLink";
import { CAREGIVER_GUIDE_PATH } from "@/features/residential/modality";

const weekdays = [
  { value: 1, label: "Lunes" }, { value: 2, label: "Martes" }, { value: 3, label: "Miércoles" },
  { value: 4, label: "Jueves" }, { value: 5, label: "Viernes" }, { value: 6, label: "Sábado" },
  { value: 0, label: "Domingo" },
];

interface AvailabilityDayDraft {
  weekday: number;
  label: string;
  enabled: boolean;
  startTime: string;
  endTime: string;
}

interface TimeOffDraft {
  key: string;
  startsAt: string;
  endsAt: string;
  reason: string;
}

function emptyAvailabilityDays(): AvailabilityDayDraft[] {
  return weekdays.map((day) => ({ ...day, weekday: day.value, enabled: false, startTime: "08:00", endTime: "17:00" }));
}

function localDateTime(iso: string): string {
  const date = new Date(iso);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function credentialState(credential: CredentialSummary): { tone: "success" | "warning" | "danger"; label: string } {
  if (credential.status === "expired") return { tone: "danger", label: "Vencida" };
  if (credential.verificationStatus === "rejected") return { tone: "danger", label: "Rechazada" };
  if (credential.verificationStatus === "pending") return { tone: "warning", label: "Pendiente" };
  if (credential.expiresAt) {
    const days = Math.ceil((new Date(`${credential.expiresAt}T23:59:59`).getTime() - Date.now()) / 86_400_000);
    if (days <= 60) return { tone: "warning", label: "Por vencer" };
  }
  return { tone: "success", label: "Vigente" };
}

export function CaregiverMessagesPage() {
  const recipients = useMessagingRecipients();
  // 160 (PR B): en «Mi práctica» no existe «Escribir a mi agencia» (sería a sí misma; el backend también lo cierra).
  const { activeOrganization } = useAuth();
  return (
    <div className="flex flex-col gap-4">
      <PageBanner eyebrow="Comunicación" title="Mensajes" description="Coordina con tu equipo desde las conversaciones disponibles para tu cuenta." />
      {isIndependentOrganization(activeOrganization) ? <RealMessagingPanel recipients={recipients} directTitle="agency" /> : <RealMessagingPanel recipients={recipients} directTitle="agency" canWriteAgency />}
    </div>
  );
}

export function CaregiverProfilePage() {
  const [photoRefresh, setPhotoRefresh] = useState(0);
  const { user, activeOrganization, activeWorkerProfile: workerProfile, logout } = useAuth();
  const caregiverName = workerProfile?.displayName ?? user?.email ?? "Cuidador/a";
  // Los códigos internos se muestran con la misma etiqueta que usa administración; las siglas (CNA, HHA, RN, LPN) van tal cual.
  const roleLabels: Record<string, string> = { CAREGIVER: "Cuidador/a", SUPERVISOR: "Supervisor/a", OTRO: "Otro" };
  const caregiverRole = workerProfile?.internalRole ? roleLabels[workerProfile.internalRole] ?? workerProfile.internalRole : "Cuidador/a";
  const navigate = useNavigate();
  const [credentials, setCredentials] = useState<CredentialSummary[] | null>(null);
  const [credentialError, setCredentialError] = useState(false);
  const [credentialFiles, setCredentialFiles] = useState<Record<string, File | null>>({});
  const [uploadingCredentialId, setUploadingCredentialId] = useState<string | null>(null);
  const [availability, setAvailability] = useState<MyAvailability | null>(null);
  const [availabilityDays, setAvailabilityDays] = useState<AvailabilityDayDraft[]>(emptyAvailabilityDays);
  const [timeOff, setTimeOff] = useState<TimeOffDraft[]>([]);
  const [timeOffForm, setTimeOffForm] = useState({ startsAt: "", endsAt: "", reason: "" });
  const [availabilityError, setAvailabilityError] = useState(false);
  const [availabilitySaving, setAvailabilitySaving] = useState(false);
  const { show } = useToast();

  const loadCredentials = useCallback(async () => {
    const token = getToken();
    if (!token || !activeOrganization) return;
    setCredentialError(false);
    try {
      setCredentials(await listMyCredentials(activeOrganization.id, token));
    } catch {
      setCredentialError(true);
      setCredentials([]);
    }
  }, [activeOrganization]);

  useEffect(() => { void loadCredentials(); }, [loadCredentials]);

  const loadAvailability = useCallback(async () => {
    const token = getToken();
    if (!token || !activeOrganization) return;
    setAvailabilityError(false);
    try {
      const result = await getMyAvailability(activeOrganization.id, token);
      setAvailability(result);
      setAvailabilityDays(weekdays.map((day) => {
        const window = result.weeklyWindows.find((item) => item.weekday === day.value);
        return { ...day, weekday: day.value, enabled: Boolean(window), startTime: window?.startTime ?? "08:00", endTime: window?.endTime ?? "17:00" };
      }));
      setTimeOff(result.unavailablePeriods.map((period) => ({
        key: period.id ?? `${period.startsAt}-${period.endsAt}`,
        startsAt: localDateTime(period.startsAt),
        endsAt: localDateTime(period.endsAt),
        reason: period.reason ?? "",
      })));
    } catch {
      setAvailabilityError(true);
    }
  }, [activeOrganization]);

  useEffect(() => { void loadAvailability(); }, [loadAvailability]);

  function updateAvailabilityDay(weekday: number, patch: Partial<AvailabilityDayDraft>) {
    setAvailabilityDays((current) => current.map((day) => day.weekday === weekday ? { ...day, ...patch } : day));
  }

  function addTimeOff() {
    const start = new Date(timeOffForm.startsAt);
    const end = new Date(timeOffForm.endsAt);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start >= end) {
      show("Verifica el comienzo y final del periodo no disponible.", "danger");
      return;
    }
    setTimeOff((current) => [...current, { key: crypto.randomUUID(), ...timeOffForm }]);
    setTimeOffForm({ startsAt: "", endsAt: "", reason: "" });
  }

  async function saveAvailability() {
    const token = getToken();
    if (!token || !activeOrganization) return;
    // An end at or before the start means the window ends the next day (overnight); only equal times are invalid.
    const invalidDay = availabilityDays.find((day) => day.enabled && day.startTime === day.endTime);
    if (invalidDay) {
      show(`Verifica las horas de ${invalidDay.label}: inicio y fin no pueden ser iguales.`, "danger");
      return;
    }
    setAvailabilitySaving(true);
    try {
      const saved = await saveMyAvailability(activeOrganization.id, {
        timezone: "America/Puerto_Rico",
        weeklyWindows: availabilityDays.filter((day) => day.enabled).map((day) => ({
          weekday: day.weekday, startTime: day.startTime, endTime: day.endTime,
        })),
        unavailablePeriods: timeOff.map((period) => ({
          startsAt: new Date(period.startsAt).toISOString(),
          endsAt: new Date(period.endsAt).toISOString(),
          reason: period.reason.trim() || null,
        })),
      }, token);
      setAvailability(saved);
      show("Disponibilidad guardada.", "success");
    } catch {
      show("No pudimos guardar la disponibilidad.", "danger");
    } finally {
      setAvailabilitySaving(false);
    }
  }

  async function submitCredentialDocument(credential: CredentialSummary) {
    const token = getToken();
    const file = credentialFiles[credential.id];
    if (!token || !activeOrganization || !file) return;
    if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type)) {
      show("Selecciona un PDF, JPG o PNG.", "danger");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      show("El documento no puede superar 10 MB.", "danger");
      return;
    }
    setUploadingCredentialId(credential.id);
    try {
      await uploadMyCredentialDocument(activeOrganization.id, credential.id, file, token);
      setCredentialFiles((current) => ({ ...current, [credential.id]: null }));
      await loadCredentials();
      show("Documento enviado a Administración para revisión.", "success");
    } catch {
      show("No pudimos enviar el documento. Intenta nuevamente.", "danger");
    } finally {
      setUploadingCredentialId(null);
    }
  }

  async function onLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="flex flex-col gap-[var(--spacing-md)]">
      <PageBanner eyebrow="Cuenta y herramientas" title="Más" />
      <GuideLink to={CAREGIVER_GUIDE_PATH} className="px-1" />
      <Card className="flex items-center gap-3">
        <MyProfileAvatar name={caregiverName} size={48} refresh={photoRefresh} />
        <div>
          <p className="font-medium text-[var(--color-text-primary)]">{caregiverName}</p>
          <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{caregiverRole}</p>
          {user?.email && <p className="text-[var(--text-caption)] text-[var(--color-text-muted)] mt-1">Sesión: {user.email}</p>}
        </div>
      </Card>
      <ProfilePhotoEditor name={caregiverName} onChanged={() => setPhotoRefresh((n) => n + 1)} />
      <ProfessionalEntryCard />
      <NotificationSettingsCard />
      <Card id="my-credentials" className="overflow-hidden p-0! scroll-mt-24">
        <div className="bg-[var(--color-navy-900)] p-5 text-white">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2"><ShieldCheck size={20} /><p className="font-semibold">Mis credenciales</p></div>
            {showAgencyApproval(credentials) && <Badge tone="success">{AGENCY_APPROVAL_LABEL}</Badge>}
          </div>
          <p className="mt-2 text-sm text-white/70">Consulta el estado de los requisitos que tu organización mantiene en tu expediente.</p>
        </div>
        <div className="p-4 sm:p-5">
          {credentials === null ? <Skeleton className="h-24" /> : credentialError ? (
            <button className="text-[var(--text-small)] text-[var(--color-danger-700)]" onClick={() => void loadCredentials()}>No pudimos cargar las credenciales. Toca para reintentar.</button>
          ) : credentials.length === 0 ? (
            <div className="rounded-[var(--radius-sm)] bg-[var(--color-ivory-100)] p-4">
              <p className="text-sm font-medium text-[var(--color-text-primary)]">No hay credenciales registradas todavía.</p>
              <p className="mt-1 text-[var(--text-caption)] text-[var(--color-text-muted)]">Administración debe registrar primero los requisitos de credenciales para que puedas cargar evidencia.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {credentials.map((credential) => {
                const state = credentialState(credential);
                return (
                  <div key={credential.id} className="rounded-[var(--radius-sm)] border border-[var(--color-border)] p-3">
                    <div className="flex items-center gap-3">
                      <CheckCircle2 size={18} className="text-[var(--color-success-700)] shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-[var(--text-small)] font-medium text-[var(--color-text-primary)]">{credential.typeName}</p>
                        {credential.expiresAt && <p className="text-[var(--text-caption)] text-[var(--color-text-muted)]">Vence {new Date(`${credential.expiresAt}T00:00:00`).toLocaleDateString("es-PR")}</p>}
                      </div>
                      <Badge tone={state.tone}>{state.label}</Badge>
                    </div>
                    {credential.verificationStatus === "rejected" && credential.reviewNotes && (
                      <div className="mt-3 rounded-[var(--radius-sm)] bg-[var(--color-danger-50)] p-3">
                        <p className="text-[var(--text-caption)] font-semibold text-[var(--color-danger-700)]">Motivo del rechazo</p>
                        <p className="mt-1 text-[var(--text-small)] text-[var(--color-text-secondary)]">{credential.reviewNotes}</p>
                      </div>
                    )}
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
                      <Input
                        label={credential.verificationStatus === "rejected" ? "Reemplazar documento" : "Subir documento"}
                        type="file"
                        accept="application/pdf,image/jpeg,image/png"
                        onChange={(event) => setCredentialFiles((current) => ({ ...current, [credential.id]: event.target.files?.[0] ?? null }))}
                      />
                      <Button
                        variant="secondary"
                        icon={<Upload size={17} />}
                        onClick={() => void submitCredentialDocument(credential)}
                        loading={uploadingCredentialId === credential.id}
                        disabled={!credentialFiles[credential.id] || (uploadingCredentialId !== null && uploadingCredentialId !== credential.id)}
                      >
                        Enviar a revisión
                      </Button>
                    </div>
                    <p className="mt-2 text-[var(--text-caption)] text-[var(--color-text-muted)]">PDF, JPG o PNG · máximo 10 MB. Una nueva carga vuelve el requisito a Pendiente.</p>
                  </div>
                );
              })}
            </div>
          )}
          <p className="mt-4 text-[var(--text-caption)] text-[var(--color-text-muted)]">Los documentos y datos privados del expediente permanecen protegidos según tus permisos.</p>
        </div>
      </Card>
      <Card className="overflow-hidden p-0">
        <div className="bg-[var(--color-navy-900)] p-5 text-white">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2"><CalendarClock size={20} /><p className="font-semibold">Mi disponibilidad</p></div>
            {availability?.configured ? <Badge tone="success">Configurada</Badge> : <Badge tone="warning">Pendiente</Badge>}
          </div>
          <p className="mt-2 text-sm text-white/70">Indica cuándo puedes trabajar. Administración verá esta información al analizar la cobertura de un turno.</p>
        </div>
        <div className="p-4 sm:p-5">
        {availabilityError ? (
          <button className="text-[var(--text-small)] text-[var(--color-danger-700)]" onClick={() => void loadAvailability()}>No pudimos cargar la disponibilidad. Toca para reintentar.</button>
        ) : availability === null ? <Skeleton className="h-40" /> : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-3">
              {availabilityDays.map((day) => (
                <div key={day.weekday} className="rounded-[var(--radius-sm)] border border-[var(--color-border)] p-3">
                  <Checkbox label={day.label} checked={day.enabled} onChange={(event) => updateAvailabilityDay(day.weekday, { enabled: event.target.checked })} />
                  {day.enabled && (
                    <div className="grid grid-cols-2 gap-2 mt-3">
                      <Input label="Desde" type="time" value={day.startTime} onChange={(event) => updateAvailabilityDay(day.weekday, { startTime: event.target.value })} />
                      <Input label="Hasta" type="time" value={day.endTime} onChange={(event) => updateAvailabilityDay(day.weekday, { endTime: event.target.value })} />
                    </div>
                  )}
                  {day.enabled && day.endTime < day.startTime && (
                    <p data-ui="overnight-hint" className="mt-2 text-[var(--text-caption)] text-[var(--color-text-secondary)]">Turno nocturno: termina al día siguiente a las {day.endTime}.</p>
                  )}
                </div>
              ))}
            </div>

            <div className="border-t border-[var(--color-border)] pt-4">
              <p className="font-medium text-[var(--color-text-primary)] mb-1">Periodos no disponibles</p>
              <p className="text-[var(--text-caption)] text-[var(--color-text-muted)] mb-3">Añade vacaciones, citas u otros bloqueos puntuales.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Input label="Comienza" type="datetime-local" value={timeOffForm.startsAt} onChange={(event) => setTimeOffForm((current) => ({ ...current, startsAt: event.target.value }))} />
                <Input label="Termina" type="datetime-local" value={timeOffForm.endsAt} onChange={(event) => setTimeOffForm((current) => ({ ...current, endsAt: event.target.value }))} />
              </div>
              <Input label="Motivo opcional" value={timeOffForm.reason} maxLength={120} onChange={(event) => setTimeOffForm((current) => ({ ...current, reason: event.target.value }))} />
              <Button variant="secondary" icon={<Plus size={18} />} onClick={addTimeOff} disabled={!timeOffForm.startsAt || !timeOffForm.endsAt}>Añadir periodo</Button>
              {timeOff.length > 0 && (
                <div className="flex flex-col gap-2 mt-3">
                  {timeOff.map((period) => (
                    <div key={period.key} className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] bg-[var(--color-ivory-100)] p-3">
                      <div>
                        <p className="text-[var(--text-small)] text-[var(--color-text-primary)]">{new Date(period.startsAt).toLocaleString("es-PR", { dateStyle: "short", timeStyle: "short" })} – {new Date(period.endsAt).toLocaleString("es-PR", { dateStyle: "short", timeStyle: "short" })}</p>
                        {period.reason && <p className="text-[var(--text-caption)] text-[var(--color-text-muted)]">{period.reason}</p>}
                      </div>
                      <button type="button" aria-label="Eliminar periodo" className="h-11 w-11 inline-flex items-center justify-center text-[var(--color-danger-700)]" onClick={() => setTimeOff((current) => current.filter((item) => item.key !== period.key))}><Trash2 size={18} /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="sticky bottom-20 z-10 bg-white/95 pt-2 backdrop-blur sm:static sm:bg-transparent sm:pt-0"><Button fullWidth onClick={() => void saveAvailability()} loading={availabilitySaving}>Guardar disponibilidad</Button></div>
          </div>
        )}
        </div>
      </Card>
      {activeOrganization && hasOrgFeature(activeOrganization.features, "EN_CAMINO") && <LocationConsentCard organizationId={activeOrganization.id} />}
      <AppLockSetting />
      <Button variant="secondary" icon={<LogOut size={18} />} onClick={onLogout}>Cerrar sesión</Button>
    </div>
  );
}
