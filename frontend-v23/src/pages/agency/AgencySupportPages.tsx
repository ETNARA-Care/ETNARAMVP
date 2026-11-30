import { PageHeader, EmptyState, Card, Badge, Button, ErrorState, Input, Modal, Select, Skeleton, useToast } from "@/components/ui";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AlertTriangle, Archive, Bot, Building2, ChevronDown, History, KeyRound, LogOut, MapPin, Pencil, Plus, RefreshCcw, ShieldCheck, SlidersHorizontal, Sparkles, UserCheck } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { RealMessagingPanel } from "@/features/messaging/ConversationUI";
import { useMessagingRecipients } from "@/features/messaging/useMessagingRecipients";
import { useAuth } from "@/auth/AuthProvider";
import { getToken } from "@/auth/token";
import {
  getWorkerProfile,
  listWorkers,
  recipientName,
  type WorkerCredentialSummary,
  type WorkerMembership,
} from "@/api/shifts";
import { isToday, useAgencySupervision, type AdminShift } from "@/features/agency/useAgencySupervision";
import { credentialState } from "./workerCredentialUtils";
import { WorkerCredentialBadge } from "./WorkerCredentialBadge";
import {
  COMPLIANCE_POLICIES_ANCHOR,
  getWorkerCompliance,
  requirementsUnconfigured,
  UNCONFIGURED_REQUIREMENTS_TITLE,
  getComplianceAudit,
  getComplianceConfiguration,
  generateComplianceAgentBriefing,
  saveCompliancePolicy,
  type ComplianceAgentBriefing,
  type ComplianceAuditEntry,
  type ComplianceConfiguration,
  type CompliancePolicyRequirement,
  type ComplianceRequirement,
  type ComplianceSummary,
} from "@/api/compliance";
import { createCareRecipient, createWorker } from "@/api/roster";
import { isResidentialOrganization } from "@/features/residential/modality";
import { createEstablishment, listEstablishments, updateEstablishment, type Establishment } from "@/api/establishments";
import { coverageLabel, coverageOf, coverageTone } from "@/features/agency/shiftCoverage";
import { plural } from "@/pages/agency/overview/overviewModel";

export function AgencyResidentsPage() {
  const { loading, error, recipients, shifts, reload } = useAgencySupervision();
  const { activeOrganization } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ firstName: "", lastName: "", preferredName: "", dateOfBirth: "", allergies: "" });

  const saveResident = async () => {
    const token = getToken();
    if (!activeOrganization?.id || !token || !form.firstName.trim() || !form.lastName.trim()) return;
    setSaving(true);
    try {
      const created = await createCareRecipient(activeOrganization.id, {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        ...(form.preferredName.trim() ? { preferredName: form.preferredName.trim() } : {}),
        ...(form.dateOfBirth ? { dateOfBirth: form.dateOfBirth } : {}),
        ...(form.allergies.trim() ? { allergies: form.allergies.split(",").map((item) => item.trim()).filter(Boolean) } : {}),
      }, token);
      setCreating(false);
      setForm({ firstName: "", lastName: "", preferredName: "", dateOfBirth: "", allergies: "" });
      await reload();
      // 29-nov (hogares): el residente aparece en un establecimiento cuando se le ubica; se abre su ficha para hacerlo.
      if (isResidentialOrganization(activeOrganization)) {
        toast.show("Residente añadido. Ahora ubícalo en su establecimiento y habitación.", "success");
        navigate(`/agency/residents/${created.id}`);
        return;
      }
      toast.show("Residente añadido correctamente.", "success");
    } catch {
      toast.show("No pudimos añadir al residente. Intenta nuevamente.", "danger");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="flex flex-col gap-3"><Skeleton className="h-20" /><Skeleton className="h-20" /></div>;
  if (error) return <ErrorState kind="server" onRetry={() => void reload()} />;
  return (
    <div>
      <PageHeader title="Residentes" description="Vista real de residentes, turnos de hoy y equipo asignado." actions={<Button icon={<Plus size={18} />} onClick={() => setCreating(true)}>Añadir residente</Button>} />
      {recipients.length === 0 ? <EmptyState title="No hay residentes registrados" /> : (
        <div className="flex flex-col gap-2">
          {recipients.map((recipient) => (
            <ResidentRow key={recipient.id} id={recipient.id} name={recipientName(recipient)} status={recipient.status} shift={shiftForRecipientToday(shifts, recipient.id)} />
          ))}
        </div>
      )}
      <Modal
        open={creating}
        onClose={() => !saving && setCreating(false)}
        title="Añadir residente"
        footer={<><Button variant="secondary" onClick={() => setCreating(false)} disabled={saving}>Cancelar</Button><Button onClick={() => void saveResident()} loading={saving} disabled={!form.firstName.trim() || !form.lastName.trim()}>Guardar</Button></>}
      >
        <div className="flex flex-col gap-3">
          <Input label="Nombre" value={form.firstName} onChange={(event) => setForm((current) => ({ ...current, firstName: event.target.value }))} required />
          <Input label="Apellidos" value={form.lastName} onChange={(event) => setForm((current) => ({ ...current, lastName: event.target.value }))} required />
          <Input label="Nombre preferido (opcional)" value={form.preferredName} onChange={(event) => setForm((current) => ({ ...current, preferredName: event.target.value }))} />
          <Input label="Fecha de nacimiento (opcional)" type="date" value={form.dateOfBirth} onChange={(event) => setForm((current) => ({ ...current, dateOfBirth: event.target.value }))} />
          <Input label="Alergias (opcional)" hint="Separa varias alergias con comas." value={form.allergies} onChange={(event) => setForm((current) => ({ ...current, allergies: event.target.value }))} />
        </div>
      </Modal>
    </div>
  );
}

function shiftForRecipientToday(shifts: AdminShift[], recipientId: string): AdminShift | undefined {
  const rows = shifts.filter((shift) => shift.care_recipient_id === recipientId && isToday(shift.scheduled_start));
  return rows.find((shift) => shift.status === "in_progress")
    ?? rows.find((shift) => shift.status === "confirmed")
    ?? rows.find((shift) => shift.status === "unassigned")
    ?? rows.sort((a, b) => new Date(b.scheduled_start).getTime() - new Date(a.scheduled_start).getTime())[0];
}

function ResidentRow({ id, name, status, shift }: { id: string; name: string; status: string; shift?: AdminShift }) {
  const navigate = useNavigate();
  const workerName = shift?.caregiver?.display_name ?? shift?.caregiver?.internal_role;
  return (
    <button type="button" className="text-left" onClick={() => navigate(`/agency/residents/${id}`)}>
    <Card className="flex items-center justify-between hover:bg-[var(--color-ivory-100)] transition-colors">
      <div>
        <p className="font-medium text-[var(--color-text-primary)]">{name}</p>
        <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">
          {!shift ? "Sin turno programado hoy"
            : !workerName ? "Sin cuidador asignado"
            : shift.assignmentResponse === "pending" ? `Esperando respuesta de ${workerName}`
            : `Cuidador: ${workerName}`}
        </p>
      </div>
      {status === "archived" ? <Badge tone="neutral">Archivado</Badge> : shift ? (() => { const state = coverageOf(shift); return <Badge tone={coverageTone[state]}>{coverageLabel[state]}</Badge>; })() : null}
    </Card>
    </button>
  );
}

export function AgencyWorkersPage() {
  const { activeOrganization } = useAuth();
  const organizationId = activeOrganization?.id;
  const [workers, setWorkers] = useState<Array<WorkerMembership & { credentials: WorkerCredentialSummary[] }> | null>(null);
  const [error, setError] = useState(false);
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ displayName: "", internalRole: "CNA", hiredAt: "" });

  const load = useCallback(async () => {
    const token = getToken();
    if (!organizationId || !token) return;
    setError(false);
    try {
      const memberships = await listWorkers(organizationId, token);
      const profiles = await Promise.all(
        memberships.map((membership) => getWorkerProfile(organizationId, membership.id, token)),
      );
      const credentialsByMembership = new Map(
        profiles.map((profile) => [profile.membership.id, profile.credentialsSummary]),
      );
      setWorkers(memberships.map((membership) => ({
        ...membership,
        credentials: credentialsByMembership.get(membership.id) ?? [],
      })));
    } catch {
      setWorkers([]);
      setError(true);
    }
  }, [organizationId]);

  useEffect(() => { void load(); }, [load]);

  const saveWorker = async () => {
    const token = getToken();
    if (!organizationId || !token || !form.displayName.trim() || !form.internalRole.trim()) return;
    setSaving(true);
    try {
      await createWorker(organizationId, {
        displayName: form.displayName.trim(),
        internalRole: form.internalRole.trim(),
        ...(form.hiredAt ? { hiredAt: form.hiredAt } : {}),
      }, token);
      setCreating(false);
      setForm({ displayName: "", internalRole: "CNA", hiredAt: "" });
      await load();
      toast.show("Personal añadido correctamente.", "success");
    } catch {
      toast.show("No pudimos añadir al personal. Intenta nuevamente.", "danger");
    } finally {
      setSaving(false);
    }
  };

  if (workers === null) {
    return <div className="flex flex-col gap-3"><Skeleton className="h-32" /><Skeleton className="h-32" /></div>;
  }
  if (error) return <ErrorState kind="server" onRetry={() => void load()} />;

  return (
    <div>
      <PageHeader title="Cuidadores" description="Estado real de membresía y credenciales del equipo." actions={<Button icon={<Plus size={18} />} onClick={() => setCreating(true)}>Añadir personal</Button>} />
      {workers.length === 0 ? <EmptyState title="No hay cuidadores registrados" /> : (
        <div className="flex flex-col gap-3">
          {workers.map((worker) => <WorkerCard key={worker.id} worker={worker} />)}
        </div>
      )}
      <Modal
        open={creating}
        onClose={() => !saving && setCreating(false)}
        title="Añadir personal"
        footer={<><Button variant="secondary" onClick={() => setCreating(false)} disabled={saving}>Cancelar</Button><Button onClick={() => void saveWorker()} loading={saving} disabled={!form.displayName.trim() || !form.internalRole.trim()}>Guardar</Button></>}
      >
        <div className="flex flex-col gap-3">
          <Input label="Nombre completo" value={form.displayName} onChange={(event) => setForm((current) => ({ ...current, displayName: event.target.value }))} required />
          <Select label="Clasificación laboral" value={form.internalRole} onChange={(event) => setForm((current) => ({ ...current, internalRole: event.target.value }))} required>
            <option value="CNA">CNA</option><option value="HHA">HHA</option><option value="RN">RN</option><option value="LPN">LPN</option><option value="SUPERVISOR">Supervisor/a</option><option value="OTRO">Otro</option>
          </Select>
          <Input label="Fecha de contratación (opcional)" type="date" value={form.hiredAt} onChange={(event) => setForm((current) => ({ ...current, hiredAt: event.target.value }))} />
          <p className="text-[var(--text-caption)] text-[var(--color-text-muted)]">Este registro añade a la persona al equipo. El acceso por correo se habilitará mediante una invitación segura en una entrega posterior.</p>
        </div>
      </Modal>
    </div>
  );
}

function WorkerCard({ worker }: { worker: WorkerMembership & { credentials: WorkerCredentialSummary[] } }) {
  const navigate = useNavigate();
  const expiringCount = worker.credentials.filter((credential) => credentialState(credential) === "expiring").length;
  const expiredCount = worker.credentials.filter((credential) => credentialState(credential) === "expired").length;
  const revokedCount = worker.credentials.filter((credential) => credentialState(credential) === "revoked").length;

  const warning = expiredCount > 0
    ? `${expiredCount} credencial${expiredCount === 1 ? "" : "es"} vencida${expiredCount === 1 ? "" : "s"}`
    : revokedCount > 0
      ? `${revokedCount} credencial${revokedCount === 1 ? "" : "es"} revocada${revokedCount === 1 ? "" : "s"}`
      : expiringCount > 0
        ? `${expiringCount} credencial${expiringCount === 1 ? "" : "es"} por vencer`
        : worker.credentials.length > 0 ? "Credenciales al día" : "Sin credenciales registradas";

  return (
    <button type="button" className="text-left" onClick={() => navigate(`/agency/workers/${worker.id}`)}>
    <Card className="flex items-center justify-between gap-3 hover:bg-[var(--color-ivory-100)] transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-[var(--color-text-primary)]">
            {worker.display_name || "Cuidador sin nombre"}
          </p>
          <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{worker.internal_role}</p>
          <p className={`text-[var(--text-caption)] mt-1 ${expiredCount || revokedCount ? "text-[var(--color-danger-700)]" : expiringCount ? "text-[var(--color-warning-700)]" : "text-[var(--color-text-muted)]"}`}>{warning}</p>
        </div>
      </div>
      <Badge tone={worker.status === "active" ? "success" : "neutral"}>
        {worker.status === "active" ? "Activo" : "Inactivo"}
      </Badge>
    </Card>
    </button>
  );
}

export function AgencyMessagesPage() {
  const recipients = useMessagingRecipients();
  return (
    <div>
      <PageHeader title="Mensajes" description="Conversaciones con la familia y el equipo de cada residente, y mensajes directos con tus cuidadores." />
      <RealMessagingPanel recipients={recipients} canStart directTitle="caregiver" />
    </div>
  );
}

export function AgencyCompliancePage() {
  const { activeOrganization, roles } = useAuth();
  const organizationId = activeOrganization?.id;
  // La política de requisitos es configuración de la agencia: solo la administración la cambia
  // (el backend también lo exige). La supervisora la consulta y gestiona las credenciales de cada cuidador.
  const canEditPolicy = roles.includes("ORGANIZATION_ADMIN");
  const [rows, setRows] = useState<ComplianceWorker[] | null>(null);
  const [configuration, setConfiguration] = useState<ComplianceConfiguration | null>(null);
  const [audit, setAudit] = useState<ComplianceAuditEntry[]>([]);
  const [error, setError] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editingRole, setEditingRole] = useState<string | null>(null);
  const [draftRequirements, setDraftRequirements] = useState<CompliancePolicyRequirement[]>([]);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [agentBriefing, setAgentBriefing] = useState<ComplianceAgentBriefing | null>(null);
  const [agentBusy, setAgentBusy] = useState(false);
  const toast = useToast();
  const navigate = useNavigate();
  const { hash } = useLocation();

  // Desde el perfil de un cuidador sin requisitos: ir directo a Políticas cuando ya cargó.
  useEffect(() => {
    if (hash !== `#${COMPLIANCE_POLICIES_ANCHOR}` || !configuration) return;
    document.getElementById(COMPLIANCE_POLICIES_ANCHOR)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [hash, configuration]);

  const load = useCallback(async () => {
    const token = getToken();
    if (!organizationId || !token) return;
    setError(false);
    try {
      const [memberships, complianceConfiguration, auditResult] = await Promise.all([
        listWorkers(organizationId, token),
        getComplianceConfiguration(organizationId, token),
        getComplianceAudit(organizationId, token),
      ]);
      const details = await Promise.all(memberships.map(async (membership) => {
        const [profile, compliance] = await Promise.all([
          getWorkerProfile(organizationId, membership.id, token),
          getWorkerCompliance(organizationId, membership.id, token),
        ]);
        return { ...membership, credentials: profile.credentialsSummary, compliance };
      }));
      setRows(details);
      setConfiguration(complianceConfiguration);
      setAudit(auditResult.entries);
    } catch {
      setRows([]);
      setError(true);
    }
  }, [organizationId]);

  useEffect(() => { void load(); }, [load]);

  if (rows === null) return <div className="flex flex-col gap-3"><Skeleton className="h-28" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>;
  if (error) return <ErrorState kind="server" onRetry={() => void load()} />;

  const activeRows = rows.filter((row) => row.status === "active");
  const eligibleCount = activeRows.filter((row) => complianceTone(row) === "success").length;
  const attentionCount = activeRows.filter(workerRequiresComplianceAttention).length;

  const openPolicy = (role: string) => {
    const policy = configuration?.policies.find((item) => item.workerRole.toLowerCase() === role.toLowerCase());
    setDraftRequirements(policy?.requirements ?? []);
    setEditingRole(role);
  };

  const toggleCredential = (code: string, name: string, selected: boolean) => {
    setDraftRequirements((current) => selected
      ? [...current, { credentialTypeCode: code, credentialTypeName: name, isMandatory: true, requiresOrganizationReview: false }]
      : current.filter((item) => item.credentialTypeCode !== code));
  };

  const updateDraft = (code: string, patch: Partial<CompliancePolicyRequirement>) => {
    setDraftRequirements((current) => current.map((item) => item.credentialTypeCode === code ? { ...item, ...patch } : item));
  };

  const persistPolicy = async () => {
    const token = getToken();
    if (!organizationId || !token || !editingRole || draftRequirements.length === 0) return;
    setSavingPolicy(true);
    try {
      await saveCompliancePolicy(organizationId, {
        workerRole: editingRole,
        requirements: draftRequirements.map(({ credentialTypeCode, isMandatory, requiresOrganizationReview }) => ({
          credentialTypeCode,
          isMandatory,
          requiresOrganizationReview,
        })),
      }, token);
      setEditingRole(null);
      await load();
      toast.show(`Requisitos de ${editingRole} actualizados.`, "success");
    } catch {
      toast.show("No pudimos guardar los requisitos.", "danger");
    } finally {
      setSavingPolicy(false);
    }
  };

  const runComplianceAgent = async () => {
    const token = getToken();
    if (!organizationId || !token) return;
    setAgentBusy(true);
    try {
      setAgentBriefing(await generateComplianceAgentBriefing(organizationId, token));
      toast.show("El Agente de Cumplimiento preparó el resumen.", "success");
    } catch {
      toast.show("El agente no pudo analizar el cumplimiento en este momento.", "danger");
    } finally {
      setAgentBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-[var(--spacing-md)]">
      <PageHeader title="Cumplimiento" description="Credenciales y verificaciones del equipo." />

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <ComplianceMetric icon={<UserCheck size={20} />} label="Personal activo" value={activeRows.length} />
        <ComplianceMetric icon={<ShieldCheck size={20} />} label="Aptos" value={eligibleCount} tone="success" />
        <ComplianceMetric icon={<AlertTriangle size={20} />} label="Requieren atención" value={attentionCount} tone={attentionCount > 0 ? "warning" : "success"} />
      </div>

      <Card className="border border-[var(--color-border)]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-100)] text-[var(--color-accent-700)]">
              <Bot size={21} />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-[var(--text-h3)]">Agente de Cumplimiento</h2>
                <Badge tone="neutral">Asesor · control humano</Badge>
              </div>
              <p className="mt-1 text-[var(--text-small)] text-[var(--color-text-secondary)]">
                Analiza aptitud, verificaciones y vencimientos reales. No aprueba documentos ni cambia elegibilidad.
              </p>
            </div>
          </div>
          <Button
            icon={<Sparkles size={18} />}
            loading={agentBusy}
            onClick={() => void runComplianceAgent()}
          >
            {agentBriefing ? "Actualizar resumen" : "Generar resumen"}
          </Button>
        </div>

        {agentBriefing && (
          <div className="mt-5 border-t border-[var(--color-border)] pt-5">
            <h3 className="font-medium text-[var(--color-text-primary)]">{agentBriefing.headline}</h3>
            <p className="mt-1 text-[var(--text-small)] text-[var(--color-text-secondary)]">
              {agentBriefing.narrative}
            </p>

            {agentBriefing.priorities.length === 0 ? (
              <p className="mt-4 text-[var(--text-small)] text-[var(--color-text-secondary)]">
                No hay seguimientos prioritarios que recomendar.
              </p>
            ) : (
              <div className="mt-4 flex flex-col gap-3">
                {agentBriefing.priorities.map((priority) => (
                  <div
                    key={priority.membershipId}
                    className="rounded-[var(--radius-md)] bg-[var(--color-ivory-100)] p-3"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[var(--text-caption)] font-semibold text-[var(--color-text-muted)]">
                            #{priority.rank}
                          </span>
                          <Badge tone={priority.severity === "critical" ? "danger" : "warning"}>
                            {priority.severity === "critical" ? "Crítico" : "Atención"}
                          </Badge>
                          <span className="font-medium">{priority.workerName}</span>
                          <span className="text-[var(--text-caption)] text-[var(--color-text-muted)]">
                            {priority.workerRole}
                          </span>
                        </div>
                        <p className="mt-2 text-[var(--text-small)]">{priority.reason}</p>
                        <p className="mt-1 text-[var(--text-small)] text-[var(--color-text-secondary)]">
                          Recomendación: {priority.recommendedAction}
                        </p>
                      </div>
                      <Button variant="secondary" onClick={() => navigate(priority.actionPath)}>
                        Revisar
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <p className="mt-4 text-[var(--text-caption)] text-[var(--color-text-muted)]">
              {agentBriefing.guardrails.join(" · ")}
            </p>
          </div>
        )}
      </Card>

      <Card id={COMPLIANCE_POLICIES_ANCHOR}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2"><SlidersHorizontal size={20} className="text-[var(--color-text-muted)]" /><h2 className="font-display text-[var(--text-h3)]">Requisitos por tipo de cuidador</h2></div>
            <p className="mt-1 text-[var(--text-small)] text-[var(--color-text-secondary)]">{canEditPolicy ? "Define qué credenciales hacen apto a cada rol. Los cambios quedan auditados." : "Credenciales que hacen apto a cada rol. Solo la administración de la agencia puede cambiarlas."}</p>
          </div>
        </div>
        {configuration && configuration.workerRoles.length > 0 ? (
          <div className="mt-4 flex flex-col gap-2">
            {configuration.workerRoles.map((role) => {
              const policy = configuration.policies.find((item) => item.workerRole.toLowerCase() === role.toLowerCase());
              return (
                <div key={role} className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] p-3">
                  <div><p className="font-medium">{role}</p><p className="text-[var(--text-caption)] text-[var(--color-text-muted)]">{!policy ? "Sin requisitos configurados: nadie con este puesto puede trabajar todavía" : `${plural(policy.requirements.length,"requisito","requisitos")} · ${policy.source === "organization" ? "Política de tu organización" : "Política de la plataforma"}`}</p></div>
                  {canEditPolicy && <Button variant="secondary" onClick={() => openPolicy(role)}>Configurar</Button>}
                </div>
              );
            })}
          </div>
        ) : <p className="mt-3 text-[var(--text-small)] text-[var(--color-text-secondary)]">Añade un cuidador con su rol para poder configurar sus requisitos.</p>}
      </Card>

      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3"><KeyRound size={21} className="mt-0.5 text-[var(--color-text-muted)]" /><div><h2 className="font-display text-[var(--text-h3)]">Accesos e invitaciones</h2><p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">Abre el perfil de cada cuidador para invitar, renovar o revisar su acceso.</p></div></div>
        <Button variant="secondary" onClick={() => navigate("/agency/workers")}>Administrar accesos</Button>
      </Card>

      {rows.length === 0 ? (
        <EmptyState icon={<ShieldCheck size={28} />} title="No hay cuidadores para evaluar" description="Añade personal a la organización para ver su cumplimiento." />
      ) : (
        <section aria-label="Cumplimiento por cuidador" className="flex flex-col gap-2">
          {rows.map((row) => {
            const isExpanded = expanded === row.id;
            return (
              <Card key={row.id} className="p-0 overflow-hidden">
                <button
                  type="button"
                  className="w-full flex items-center justify-between gap-3 p-[var(--spacing-md)] text-left"
                  aria-expanded={isExpanded}
                  onClick={() => setExpanded(isExpanded ? null : row.id)}
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--color-text-primary)]">{row.display_name || "Cuidador sin nombre"}</p>
                    <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{complianceSummaryText(row)}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge tone={complianceTone(row)}>{complianceLabel(row)}</Badge>
                    <ChevronDown size={20} className={`transition-transform ${isExpanded ? "rotate-180" : ""}`} aria-hidden />
                  </div>
                </button>

                {isExpanded && <ComplianceDetails row={row} />}
              </Card>
            );
          })}
        </section>
      )}

      <Card>
        <div className="flex items-center gap-2"><History size={20} className="text-[var(--color-text-muted)]" /><h2 className="font-display text-[var(--text-h3)]">Historial auditable</h2></div>
        {audit.length === 0 ? <p className="mt-3 text-[var(--text-small)] text-[var(--color-text-secondary)]">Todavía no hay cambios administrativos registrados.</p> : (
          <ul className="mt-3 flex flex-col divide-y divide-[var(--color-ivory-300)]">
            {audit.slice(0, 10).map((entry) => <li key={entry.id} className="py-3"><p className="text-[var(--text-small)] font-medium">{entry.action === "COMPLIANCE_REQUIREMENTS_UPDATED" ? "Requisitos de cumplimiento actualizados" : "Estado laboral actualizado"}</p><p className="text-[var(--text-caption)] text-[var(--color-text-muted)]">{new Date(entry.occurredAt).toLocaleString("es-PR", { dateStyle: "medium", timeStyle: "short" })}</p></li>)}
          </ul>
        )}
      </Card>

      <Modal
        open={Boolean(editingRole)}
        onClose={() => !savingPolicy && setEditingRole(null)}
        title={`Requisitos para ${editingRole ?? "el rol"}`}
        footer={<><Button variant="secondary" onClick={() => setEditingRole(null)} disabled={savingPolicy}>Cancelar</Button><Button onClick={() => void persistPolicy()} loading={savingPolicy} disabled={draftRequirements.length === 0}>Guardar política</Button></>}
      >
        <p className="mb-3 text-[var(--text-small)] text-[var(--color-text-secondary)]">Selecciona al menos una credencial. “Obligatoria” afecta la aptitud; “Revisión de agencia” exige aprobación interna adicional.</p>
        <div className="flex max-h-[55vh] flex-col gap-2 overflow-y-auto">
          {configuration?.credentialTypes.map((type) => {
            const selected = draftRequirements.find((item) => item.credentialTypeCode === type.code);
            return <div key={type.code} className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-3"><label className="flex min-h-11 items-center gap-3 font-medium"><input type="checkbox" checked={Boolean(selected)} onChange={(event) => toggleCredential(type.code, type.name, event.target.checked)} />{type.name}</label>{selected && <div className="ml-7 mt-2 flex flex-col gap-2 text-[var(--text-small)]"><label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={selected.isMandatory} onChange={(event) => updateDraft(type.code, { isMandatory: event.target.checked })} />Obligatoria para trabajar</label><label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={selected.requiresOrganizationReview} onChange={(event) => updateDraft(type.code, { requiresOrganizationReview: event.target.checked })} />Requiere aprobación de la agencia</label></div>}</div>;
          })}
        </div>
      </Modal>
    </div>
  );
}

type ComplianceWorker = WorkerMembership & {
  credentials: WorkerCredentialSummary[];
  compliance: ComplianceSummary;
};

function ComplianceMetric({ icon, label, value, tone = "neutral" }: { icon: ReactNode; label: string; value: number; tone?: "neutral" | "success" | "warning" }) {
  const toneClass = tone === "success" ? "text-[var(--color-success-700)]" : tone === "warning" ? "text-[var(--color-warning-700)]" : "text-[var(--color-text-muted)]";
  return <Card className="flex items-center gap-3"><span className={toneClass}>{icon}</span><div><p className="text-[var(--text-h3)] font-semibold text-[var(--color-text-primary)]">{value}</p><p className="text-[var(--text-caption)] text-[var(--color-text-secondary)]">{label}</p></div></Card>;
}

function workerRequiresComplianceAttention(row: ComplianceWorker): boolean {
  if (row.status !== "active") return false;
  if (row.compliance.eligibility !== "eligible") return true;
  return row.credentials.some((credential) => credentialState(credential) !== "active");
}

function complianceTone(row: ComplianceWorker): "success" | "warning" | "neutral" {
  if (row.status !== "active") return "neutral";
  return row.compliance.eligibility === "eligible" ? "success" : "warning";
}

function complianceLabel(row: ComplianceWorker): string {
  if (row.status !== "active") return "Inactivo";
  if (requirementsUnconfigured(row.compliance)) return "Sin requisitos";
  return complianceTone(row) === "success" ? "Apto" : "No apto";
}

function complianceSummaryText(row: ComplianceWorker): string {
  if (row.status !== "active") return "Membresía inactiva";
  if (requirementsUnconfigured(row.compliance)) return `${UNCONFIGURED_REQUIREMENTS_TITLE} (${row.internal_role})`;
  const alerts = row.credentials.filter((credential) => credentialState(credential) !== "active").length;
  const missing = row.compliance.requirements.filter((requirement) => requirement.isMandatory && requirement.status !== "satisfied").length;
  if (missing > 0) return `${missing} requisito${missing === 1 ? "" : "s"} pendiente${missing === 1 ? "" : "s"}`;
  if (alerts > 0) return `${alerts} alerta${alerts === 1 ? "" : "s"} de credenciales`;
  return "Requisitos y credenciales al día";
}

function ComplianceDetails({ row }: { row: ComplianceWorker }) {
  const navigate = useNavigate();
  const credentialAlerts = row.credentials.filter((credential) => credentialState(credential) !== "active");
  return (
    <div className="border-t border-[var(--color-ivory-300)] px-[var(--spacing-md)] pb-[var(--spacing-md)] pt-4">
      <h3 className="font-medium text-[var(--color-text-primary)] mb-2">Requisitos</h3>
      {requirementsUnconfigured(row.compliance) ? (
        <p className="text-[var(--text-small)] text-[var(--color-warning-700)]">{UNCONFIGURED_REQUIREMENTS_TITLE} ({row.internal_role}). No puede recibir asignaciones ni iniciar turnos hasta que la agencia los configure en Políticas.</p>
      ) : row.compliance.requirements.length === 0 ? (
        <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">No hay requisitos obligatorios configurados para esta organización.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {row.compliance.requirements.map((requirement) => <RequirementRow key={requirement.requirement} requirement={requirement} />)}
        </div>
      )}

      <h3 className="font-medium text-[var(--color-text-primary)] mb-2 mt-4">Alertas de credenciales</h3>
      {credentialAlerts.length === 0 ? (
        <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">No hay credenciales vencidas, revocadas o próximas a vencer.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {credentialAlerts.map((credential) => (
            <li key={credential.id} className="flex items-center justify-between gap-3 text-[var(--text-small)]">
              <span className="text-[var(--color-text-primary)]">{formatRequirementName(credential.type_code)}</span>
              <WorkerCredentialBadge credential={credential} />
            </li>
          ))}
        </ul>
      )}

      <Button variant="secondary" className="mt-4" onClick={() => navigate(`/agency/workers/${row.id}`)}>Abrir perfil, credenciales y acceso</Button>
    </div>
  );
}

function RequirementRow({ requirement }: { requirement: ComplianceRequirement }) {
  const satisfied = requirement.status === "satisfied";
  return (
    <div className="flex items-center justify-between gap-3 text-[var(--text-small)]">
      <div>
        <p className="text-[var(--color-text-primary)]">{formatRequirementName(requirement.requirement)}</p>
        <p className="text-[var(--text-caption)] text-[var(--color-text-muted)]">{requirement.isMandatory ? "Obligatorio" : "Opcional"}</p>
        {requirement.requiresOrganizationReview && <p className="text-[var(--text-caption)] text-[var(--color-text-muted)]">Requiere aprobación de la agencia</p>}
      </div>
      <Badge tone={satisfied ? "success" : "warning"}>{requirementStatusLabel(requirement.status)}</Badge>
    </div>
  );
}

function requirementStatusLabel(status: ComplianceRequirement["status"]): string {
  const labels: Record<ComplianceRequirement["status"], string> = {
    satisfied: "Cumple",
    MISSING_CREDENTIAL: "Falta credencial",
    CREDENTIAL_NOT_ACTIVE: "No activa",
    CREDENTIAL_EXPIRED: "Vencida",
    CREDENTIAL_REVOKED: "Revocada",
    PLATFORM_VERIFICATION_MISSING: "Verificación pendiente",
    PLATFORM_VERIFICATION_REJECTED: "Verificación rechazada",
    ORGANIZATION_REVIEW_MISSING: "Revisión pendiente",
    ORGANIZATION_REVIEW_REJECTED: "Documento rechazado",
  };
  return labels[status];
}

function formatRequirementName(value: string): string {
  return value.replaceAll("_", " ");
}

export function AgencySettingsPage() {
  const { user, logout, activeOrganization, organizations } = useAuth();
  const organizationId = activeOrganization?.id;
  const navigate = useNavigate();
  const toast = useToast();
  const [establishments, setEstablishments] = useState<Establishment[] | null>(null);
  const [error, setError] = useState(false);
  const [editing, setEditing] = useState<Establishment | "new" | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", address: "" });

  const load = useCallback(async () => {
    const token = getToken();
    if (!organizationId || !token) return;
    setError(false);
    try {
      const result = await listEstablishments(organizationId, token);
      setEstablishments(result.establishments);
    } catch {
      setEstablishments([]);
      setError(true);
    }
  }, [organizationId]);

  useEffect(() => { void load(); }, [load]);

  function openCreate() {
    setForm({ name: "", address: "" });
    setEditing("new");
  }

  function openEdit(establishment: Establishment) {
    setForm({ name: establishment.name, address: establishment.address ?? "" });
    setEditing(establishment);
  }

  async function saveEstablishment() {
    const token = getToken();
    if (!organizationId || !token || !form.name.trim()) return;
    setSaving(true);
    try {
      const input = { name: form.name.trim(), ...(form.address.trim() ? { address: form.address.trim() } : {}) };
      if (editing === "new") await createEstablishment(organizationId, input, token);
      else if (editing) await updateEstablishment(organizationId, editing.id, { ...input, address: form.address.trim() }, token);
      setEditing(null);
      await load();
      toast.show(editing === "new" ? "Establecimiento creado." : "Establecimiento actualizado.", "success");
    } catch {
      toast.show("No pudimos guardar el establecimiento.", "danger");
    } finally {
      setSaving(false);
    }
  }

  async function setEstablishmentStatus(establishment: Establishment) {
    const token = getToken();
    if (!organizationId || !token) return;
    setSaving(true);
    try {
      const status = establishment.status === "active" ? "archived" : "active";
      await updateEstablishment(organizationId, establishment.id, { status }, token);
      await load();
      toast.show(status === "archived" ? "Establecimiento archivado." : "Establecimiento reactivado.", "success");
    } catch {
      toast.show("No pudimos cambiar el estado.", "danger");
    } finally {
      setSaving(false);
    }
  }

  async function onLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="flex flex-col gap-[var(--spacing-md)]">
      <PageHeader title="Configuración" description="Administra la organización activa sin mezclar datos de otras agencias." />
      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="rounded-full bg-[var(--color-accent-100)] p-3 text-[var(--color-accent-700)]"><Building2 size={22} /></span>
          <div>
            <p className="text-[var(--text-caption)] uppercase tracking-wide text-[var(--color-text-muted)]">Organización activa</p>
            <p className="font-display text-[var(--text-h3)] text-[var(--color-text-primary)]">{activeOrganization?.name}</p>
            <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">Los residentes, personal, turnos y documentos pertenecen únicamente a esta organización.</p>
          </div>
        </div>
        {organizations.length > 1 && <Button variant="secondary" onClick={() => navigate("/select-organization")}>Cambiar organización</Button>}
      </Card>

      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-[var(--text-h3)] text-[var(--color-text-primary)]">Establecimientos</h2>
          <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">Hogares o centros donde residen o asisten personas, de {activeOrganization?.name}. Las oficinas administrativas no se registran aquí.</p>
        </div>
        <Button icon={<Plus size={18} />} onClick={openCreate}>Añadir</Button>
      </div>
      {establishments === null ? <Skeleton className="h-28" /> : error ? <ErrorState kind="server" onRetry={() => void load()} /> : establishments.length === 0 ? (
        <EmptyState icon={<Building2 size={28} />} title="No hay establecimientos" description="Añade el primer hogar o centro de esta organización. Una agencia de cuido domiciliario sin hogar ni centro propio no necesita establecimientos." action={{ label: "Añadir establecimiento", onClick: openCreate }} />
      ) : (
        <div className="flex flex-col gap-3">
          {establishments.map((establishment) => (
            <Card key={establishment.id} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-medium text-[var(--color-text-primary)]">{establishment.name}</p>
                  <Badge tone={establishment.status === "active" ? "success" : "neutral"}>{establishment.status === "active" ? "Activo" : "Archivado"}</Badge>
                </div>
                <p className="mt-1 flex items-center gap-1 text-[var(--text-small)] text-[var(--color-text-secondary)]"><MapPin size={15} />{establishment.address || "Dirección no registrada"}</p>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" icon={<Pencil size={16} />} onClick={() => openEdit(establishment)}>Editar</Button>
                <Button variant="ghost" icon={establishment.status === "active" ? <Archive size={16} /> : <RefreshCcw size={16} />} disabled={saving} onClick={() => void setEstablishmentStatus(establishment)}>{establishment.status === "active" ? "Archivar" : "Reactivar"}</Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={editing !== null}
        onClose={() => !saving && setEditing(null)}
        title={editing === "new" ? "Añadir establecimiento" : "Editar establecimiento"}
        footer={<><Button variant="secondary" disabled={saving} onClick={() => setEditing(null)}>Cancelar</Button><Button loading={saving} disabled={!form.name.trim()} onClick={() => void saveEstablishment()}>Guardar</Button></>}
      >
        <div className="flex flex-col gap-3">
          <Input label="Nombre" value={form.name} maxLength={120} required onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
          <Input label="Dirección (opcional)" value={form.address} maxLength={500} onChange={(event) => setForm((current) => ({ ...current, address: event.target.value }))} />
          <p className="text-[var(--text-caption)] text-[var(--color-text-muted)]">Un establecimiento es un hogar o centro donde residen o asisten personas. No registres aquí oficinas administrativas: las listas de documentos de establecimiento son las de un hogar residencial. Este establecimiento quedará asociado exclusivamente a la organización activa.</p>
        </div>
      </Modal>
      <Card className="flex items-center justify-between">
        <div>
          <p className="font-medium text-[var(--color-text-primary)]">Sesión activa</p>
          {user?.email && <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{user.email}</p>}
        </div>
        <Button variant="secondary" icon={<LogOut size={18} />} onClick={onLogout}>Cerrar sesión</Button>
      </Card>
    </div>
  );
}
