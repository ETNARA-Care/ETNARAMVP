import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, BriefcaseBusiness, Eye, FileText, MessageSquare, Plus, ShieldCheck, Upload } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "@/auth/AuthProvider";
import { getToken } from "@/auth/token";
import { listWorkers, type WorkerMembership } from "@/api/shifts";
import { updateWorker, workerUpdateErrorMessage } from "@/api/roster";
import { COMPLIANCE_POLICIES_PATH, getWorkerCompliance, requirementsUnconfigured, UNCONFIGURED_REQUIREMENTS_TITLE, type ComplianceRequirement, type ComplianceSummary } from "@/api/compliance";
import {
  createWorkerCredential,
  CredentialDocumentUploadError,
  listCredentialDocuments,
  listCredentialTypes,
  listWorkerCredentials,
  openCredentialDocument,
  reviewWorkerCredential,
  uploadCredentialDocument,
  updateWorkerCredential,
  type CredentialDocumentVersion,
  type CredentialTypeCatalogItem,
  type WorkerCredential,
} from "@/api/agencyCredentials";
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, Input, Modal, PageHeader, Select, Skeleton, useToast } from "@/components/ui";
import { getCareWorkerPhoto } from "@/api/profilePhoto";
import { usePhotoUrl } from "@/features/profilePhoto/usePhotoUrl";
import { WorkerCredentialBadge } from "./WorkerCredentialBadge";
import { formatCredentialDate } from "./workerCredentialUtils";
import { AccessInvitationPanel } from "./AccessInvitationPanel";
import { StaffRoleCard } from "@/features/agency/StaffRoleCard";
import { openCaregiverConversation } from "@/api/messaging";
import type { ApiError } from "@/api/client";

export function AgencyWorkerProfilePage() {
  const { membershipId } = useParams();
  const navigate = useNavigate();
  const { activeOrganization, roles } = useAuth();
  const organizationId = activeOrganization?.id;
  const [worker, setWorker] = useState<WorkerMembership | null | undefined>(undefined);
  const [credentials, setCredentials] = useState<WorkerCredential[]>([]);
  const [compliance, setCompliance] = useState<ComplianceSummary | null>(null);
  const [credentialTypes, setCredentialTypes] = useState<CredentialTypeCatalogItem[]>([]);
  const [error, setError] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmingStatus, setConfirmingStatus] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ displayName: "", internalRole: "CNA", hiredAt: "" });
  const [creatingCredential, setCreatingCredential] = useState(false);
  const [editingCredential, setEditingCredential] = useState<WorkerCredential | null>(null);
  const [confirmingCredentialRevocation, setConfirmingCredentialRevocation] = useState(false);
  const [credentialDocuments, setCredentialDocuments] = useState<CredentialDocumentVersion[]>([]);
  const [credentialFile, setCredentialFile] = useState<File | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [credentialForm, setCredentialForm] = useState({
    credentialTypeCode: "",
    issuingEntityName: "",
    issuingEntityType: "external_provider" as "government" | "external_provider" | "platform",
    issuedAt: "",
    expiresAt: "",
    status: "active" as "active" | "expired",
  });
  const toast = useToast();
  const [openingConversation, setOpeningConversation] = useState(false);

  /** Mensaje directo (sin residente): abre la conversación existente o la crea. */
  async function messageCaregiver() {
    const token = getToken();
    if (!organizationId || !membershipId || !token) return;
    setOpeningConversation(true);
    try {
      const { conversationId } = await openCaregiverConversation(organizationId, membershipId, token);
      navigate(`/agency/messages?thread=${conversationId}`);
    } catch (requestError) {
      const code = (requestError as ApiError)?.code;
      toast.show(
        code === "CAREGIVER_NO_ACCOUNT"
          ? "Esta persona aún no ha activado su cuenta. Envíale una invitación de acceso para poder escribirle."
          : code === "CAREGIVER_THREAD_SELF"
            ? "No puedes abrir una conversación contigo misma."
            : code === "CAREGIVER_THREAD_FORBIDDEN"
              ? "Para escribir a las cuidadoras, una administradora debe autorizarte en Ajustes › Equipo."
              : "No pudimos abrir la conversación.",
        "danger",
      );
    } finally {
      setOpeningConversation(false);
    }
  }

  const load = useCallback(async () => {
    const token = getToken();
    if (!organizationId || !membershipId || !token) return;
    setError(false);
    try {
      const workers = await listWorkers(organizationId, token);
      const selectedWorker = workers.find((row) => row.id === membershipId) ?? null;
      setWorker(selectedWorker);
      if (!selectedWorker) {
        setCredentials([]);
        setCredentialTypes([]);
        setCompliance(null);
        return;
      }
      const [credentialRows, catalog, complianceSummary] = await Promise.all([
        listWorkerCredentials(organizationId, selectedWorker.worker_id, token),
        listCredentialTypes(organizationId, token),
        getWorkerCompliance(organizationId, selectedWorker.id, token),
      ]);
      setCredentials(credentialRows);
      setCredentialTypes(catalog);
      setCompliance(complianceSummary);
    } catch {
      setWorker(null);
      setError(true);
    }
  }, [membershipId, organizationId]);

  useEffect(() => { void load(); }, [load]);

  const openEdit = () => {
    if (!worker) return;
    setForm({
      displayName: worker.display_name ?? "",
      internalRole: worker.internal_role,
      hiredAt: worker.hired_at?.slice(0, 10) ?? "",
    });
    setEditing(true);
  };

  const openCredentialCreate = () => {
    setCredentialForm({
      credentialTypeCode: credentialTypes[0]?.code ?? "",
      issuingEntityName: "",
      issuingEntityType: "external_provider",
      issuedAt: "",
      expiresAt: "",
      status: "active",
    });
    setCreatingCredential(true);
  };

  const openCredentialEdit = async (credential: WorkerCredential) => {
    setCredentialForm({
      credentialTypeCode: credential.type_code,
      issuingEntityName: credential.issuing_entity_name ?? "",
      issuingEntityType: credential.issuing_entity_type,
      issuedAt: credential.issued_at ?? "",
      expiresAt: credential.expires_at ?? "",
      status: credential.status === "expired" ? "expired" : "active",
    });
    setCredentialDocuments([]);
    setCredentialFile(null);
    setReviewNotes(credential.organization_review_notes ?? "");
    setEditingCredential(credential);
    const token = getToken();
    if (!organizationId || !worker || !token) return;
    try {
      setCredentialDocuments(await listCredentialDocuments(organizationId, worker.worker_id, credential.id, token));
    } catch {
      toast.show("No pudimos cargar el historial documental.", "danger");
    }
  };

  const credentialDatesAreValid = !credentialForm.issuedAt || !credentialForm.expiresAt
    || credentialForm.expiresAt >= credentialForm.issuedAt;

  const saveCredential = async () => {
    const token = getToken();
    if (!organizationId || !worker || !token || !credentialForm.credentialTypeCode || !credentialDatesAreValid) return;
    setSaving(true);
    try {
      await createWorkerCredential(organizationId, worker.worker_id, {
        credentialTypeCode: credentialForm.credentialTypeCode,
        issuingEntityType: credentialForm.issuingEntityType,
        ...(credentialForm.issuingEntityName.trim() ? { issuingEntityName: credentialForm.issuingEntityName.trim() } : {}),
        ...(credentialForm.issuedAt ? { issuedAt: credentialForm.issuedAt } : {}),
        ...(credentialForm.expiresAt ? { expiresAt: credentialForm.expiresAt } : {}),
      }, token);
      setCreatingCredential(false);
      await load();
      toast.show("Credencial registrada correctamente.", "success");
    } catch (error) {
      toast.show(selfCredentialMessage(error) ?? "No pudimos registrar la credencial.", "danger");
    } finally {
      setSaving(false);
    }
  };

  const saveCredentialChanges = async () => {
    const token = getToken();
    if (!organizationId || !worker || !editingCredential || !token || !credentialDatesAreValid) return;
    setSaving(true);
    try {
      await updateWorkerCredential(organizationId, worker.worker_id, editingCredential.id, {
        issuingEntityName: credentialForm.issuingEntityName.trim(),
        issuingEntityType: credentialForm.issuingEntityType,
        issuedAt: credentialForm.issuedAt || null,
        expiresAt: credentialForm.expiresAt || null,
        status: credentialForm.status,
      }, token);
      setEditingCredential(null);
      await load();
      toast.show("Credencial actualizada correctamente.", "success");
    } catch (error) {
      toast.show(selfCredentialMessage(error) ?? "No pudimos actualizar la credencial.", "danger");
    } finally {
      setSaving(false);
    }
  };

  const revokeCredential = async () => {
    const token = getToken();
    if (!organizationId || !worker || !editingCredential || !token) return;
    setSaving(true);
    try {
      await updateWorkerCredential(organizationId, worker.worker_id, editingCredential.id, { status: "revoked" }, token);
      setConfirmingCredentialRevocation(false);
      setEditingCredential(null);
      await load();
      toast.show("Credencial revocada; el historial se conserva.", "success");
    } catch {
      toast.show("No pudimos revocar la credencial.", "danger");
    } finally {
      setSaving(false);
    }
  };

  const uploadDocument = async () => {
    const token = getToken();
    if (!organizationId || !worker || !editingCredential || !credentialFile || !token) return;
    if (!["application/pdf", "image/jpeg", "image/png"].includes(credentialFile.type)) {
      toast.show("Selecciona un PDF, JPG o PNG.", "danger");
      return;
    }
    if (credentialFile.size > 10 * 1024 * 1024) {
      toast.show("El documento no puede superar 10 MB.", "danger");
      return;
    }
    setSaving(true);
    try {
      await uploadCredentialDocument(organizationId, worker.worker_id, editingCredential.id, credentialFile, token);
      setCredentialDocuments(await listCredentialDocuments(organizationId, worker.worker_id, editingCredential.id, token));
      setEditingCredential((current) => current ? { ...current, document_status: "presented", organization_review_status: "pending" } : current);
      setCredentialFile(null);
      await load();
      toast.show("Documento cargado de forma privada y enviado a revisión.", "success");
    } catch (error) {
      if (error instanceof CredentialDocumentUploadError) {
        const stage = error.stage === "initiate"
          ? "iniciar la carga"
          : error.stage === "content" ? "enviar el archivo" : "verificar el documento";
        const detail = error.status === 0
          ? "RED"
          : `${error.status}${error.code ? ` · ${error.code}` : ""}`;
        toast.show(`No pudimos ${stage}. Código: ${detail}.`, "danger");
      } else {
        toast.show("No pudimos cargar el documento. Intenta nuevamente.", "danger");
      }
    } finally {
      setSaving(false);
    }
  };

  const openDocument = async (document: CredentialDocumentVersion) => {
    const token = getToken();
    if (!organizationId || !worker || !editingCredential || !token) return;
    try {
      const downloadUrl = await openCredentialDocument(organizationId, worker.worker_id, editingCredential.id, document.file_id, token);
      window.location.assign(downloadUrl);
    } catch {
      toast.show("No pudimos abrir el documento privado.", "danger");
    }
  };

  const reviewCredential = async (reviewStatus: "approved" | "rejected") => {
    const token = getToken();
    if (!organizationId || !membershipId || !editingCredential || !token) return;
    if (reviewStatus === "rejected" && !reviewNotes.trim()) {
      toast.show("Indica el motivo del rechazo.", "danger");
      return;
    }
    setSaving(true);
    try {
      await reviewWorkerCredential(organizationId, membershipId, editingCredential.id, reviewStatus, reviewNotes, token);
      setEditingCredential(null);
      await load();
      toast.show(reviewStatus === "approved" ? "Documento aprobado." : "Documento rechazado.", "success");
    } catch (error) {
      toast.show(selfCredentialMessage(error) ?? "No pudimos registrar la revisión.", "danger");
    } finally {
      setSaving(false);
    }
  };

  const saveWorker = async () => {
    const token = getToken();
    if (!organizationId || !membershipId || !token || !form.displayName.trim() || !form.internalRole.trim()) return;
    setSaving(true);
    try {
      const updated = await updateWorker(organizationId, membershipId, {
        displayName: form.displayName.trim(),
        internalRole: form.internalRole,
        hiredAt: form.hiredAt || null,
      }, token);
      setWorker((current) => current ? { ...current, ...updated } : current);
      setEditing(false);
      toast.show("Información del personal actualizada.", "success");
    } catch (error) {
      toast.show(workerUpdateErrorMessage(error, "No pudimos actualizar la información."), "danger");
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async () => {
    const token = getToken();
    if (!organizationId || !membershipId || !worker || !token) return;
    const active = worker.status !== "active";
    setSaving(true);
    try {
      const updated = await updateWorker(organizationId, membershipId, {
        status: active ? "active" : "inactive",
        endedAt: active ? null : new Date().toISOString(),
      }, token);
      setWorker((current) => current ? { ...current, ...updated } : current);
      setConfirmingStatus(false);
      toast.show(active ? "Personal reactivado." : "Personal desactivado; su historial se conserva.", "success");
    } catch {
      toast.show("No pudimos cambiar el estado del personal.", "danger");
    } finally {
      setSaving(false);
    }
  };

  if (worker === undefined) return <div className="flex flex-col gap-3"><Skeleton className="h-24" /><Skeleton className="h-56" /></div>;
  if (error) return <ErrorState kind="server" onRetry={() => void load()} />;
  if (!worker) return <ErrorState kind="not_found" />;

  return (
    <div className="flex flex-col gap-[var(--spacing-md)]">
      <Button variant="ghost" icon={<ArrowLeft size={18} />} onClick={() => navigate("/agency/workers")} className="self-start">Volver a cuidadores</Button>
      <PageHeader
        title={worker.display_name || "Cuidador sin nombre"}
        description="Información laboral y credenciales que revisa tu agencia."
        actions={<div className="flex flex-wrap items-center gap-2"><Badge tone={worker.status === "active" ? "success" : "neutral"}>{worker.status === "active" ? "Membresía activa" : "Membresía inactiva"}</Badge><Badge tone={worker.status === "active" && compliance?.eligibility === "eligible" ? "success" : "warning"}>{worker.status === "active" && compliance?.eligibility === "eligible" ? "Apto para trabajar" : worker.status === "active" && requirementsUnconfigured(compliance) ? UNCONFIGURED_REQUIREMENTS_TITLE : "No apto para trabajar"}</Badge>{worker.status === "active" && (roles.includes("ORGANIZATION_ADMIN") || roles.includes("SUPERVISOR")) && <Button variant="secondary" icon={<MessageSquare size={17} />} loading={openingConversation} onClick={() => void messageCaregiver()}>Enviar mensaje</Button>}<Button variant="secondary" onClick={openEdit}>Editar</Button><Button variant={worker.status === "active" ? "danger" : "primary"} onClick={() => setConfirmingStatus(true)}>{worker.status === "active" ? "Desactivar" : "Reactivar"}</Button></div>}
      />

      {/* 219: la foto de perfil solo si la persona la autorizó para esta agencia (FOTO-219-A) y la función está encendida. */}
      <WorkerPhoto organizationId={organizationId} membershipId={membershipId} name={worker.display_name || "Cuidador sin nombre"} active={worker.status === "active"} />

      <Card>
        <div className="flex items-center gap-2 mb-4">
          <BriefcaseBusiness size={20} className="text-[var(--color-text-muted)]" aria-hidden />
          <h2 className="font-medium text-[var(--color-text-primary)]">Información laboral</h2>
        </div>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Detail label="Rol interno" value={worker.internal_role} />
          <Detail label="Estado" value={worker.status === "active" ? "Activo" : "Inactivo"} />
          <Detail label="Fecha de contratación" value={worker.hired_at ? formatCredentialDate(worker.hired_at.slice(0, 10)) : "No registrada"} />
          {worker.ended_at && <Detail label="Fecha de finalización" value={new Date(worker.ended_at).toLocaleDateString("es-PR")} />}
        </dl>
      </Card>

      <Card>
        <div className="flex items-center gap-2 mb-3">
          <ShieldCheck size={20} className="text-[var(--color-text-muted)]" aria-hidden />
          <h2 className="font-medium text-[var(--color-text-primary)]">Autorización para trabajar</h2>
        </div>
        {worker.status !== "active" ? (
          <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">La membresía está inactiva. Esta persona no puede recibir asignaciones ni iniciar turnos.</p>
        ) : compliance?.eligibility === "eligible" ? (
          <p className="text-[var(--text-small)] text-[var(--color-success-700)]">Apta: cumple todos los requisitos obligatorios configurados.</p>
        ) : requirementsUnconfigured(compliance) ? (
          <div className="flex flex-col gap-2">
            <p className="font-medium text-[var(--text-small)] text-[var(--color-warning-700)]">{UNCONFIGURED_REQUIREMENTS_TITLE} ({worker.internal_role}).</p>
            <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">Cada agencia define qué credenciales exige a cada puesto. Hasta que existan, esta persona no puede recibir asignaciones ni iniciar turnos.</p>
            {roles.includes("ORGANIZATION_ADMIN") ? (
              <div><Button variant="secondary" onClick={() => navigate(COMPLIANCE_POLICIES_PATH)}>Configurar en Cumplimiento → Políticas</Button></div>
            ) : (
              <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">La administración de la agencia los configura en Cumplimiento → Políticas.</p>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-[var(--text-small)] text-[var(--color-warning-700)]">No apta: no puede recibir asignaciones ni iniciar turnos.</p>
            <ul className="list-disc pl-5 text-[var(--text-small)] text-[var(--color-text-secondary)]">
              {(compliance?.requirements ?? []).filter((requirement) => requirement.isMandatory && requirement.status !== "satisfied").map((requirement) => (
                <li key={requirement.requirement}>{requirementName(requirement.requirement)}: {requirementReason(requirement)}</li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      {organizationId && membershipId && worker.status === "active" && roles.includes("ORGANIZATION_ADMIN") && (
        <StaffRoleCard organizationId={organizationId} workerMembershipId={membershipId} name={worker.display_name ?? "Esta persona"} />
      )}

      {organizationId && membershipId && worker.status === "active" && (
        <AccessInvitationPanel organizationId={organizationId} type="worker" workerMembershipId={membershipId} />
      )}

      <section>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck size={21} className="text-[var(--color-text-muted)]" aria-hidden />
            <h2 className="font-display text-[var(--text-h3)] text-[var(--color-text-primary)]">Credenciales</h2>
          </div>
          {worker.status === "active" && <Button icon={<Plus size={18} />} onClick={openCredentialCreate} disabled={credentialTypes.length === 0}>Agregar credencial</Button>}
        </div>
        {/* 162: sin membresía activa la agencia conserva el perfil, pero no las credenciales ni los archivos. */}
        {worker.status !== "active" ? (
          <p data-ui="former-member-credentials" className="text-[var(--text-small)] text-[var(--color-text-secondary)] mb-3">
            Esta persona ya no pertenece a la agencia: sus credenciales y archivos profesionales no están disponibles. El historial de revisiones de la agencia se conserva. Si se reactiva la membresía, el acceso vuelve.
          </p>
        ) : credentials.length === 0 ? (
          <EmptyState title="Sin credenciales registradas" />
        ) : (
          <div className="flex flex-col gap-2">
            {credentials.map((credential) => (
              <Card key={credential.id} className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-[var(--color-text-primary)]">{credentialTypeLabel(credential.type_code)}</p>
                  <p className="text-[var(--text-small)] text-[var(--color-text-secondary)] mt-1">{credential.expires_at ? `Expira ${formatCredentialDate(credential.expires_at)}` : "Sin fecha de expiración"}</p>
                  {credential.issuing_entity_name && <p className="text-[var(--text-caption)] text-[var(--color-text-muted)] mt-1">Emitida por {credential.issuing_entity_name}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2"><WorkerCredentialBadge credential={credential} />{worker.status === "active" && credential.status !== "revoked" && <Button variant="secondary" onClick={() => void openCredentialEdit(credential)}>Gestionar</Button>}</div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <Modal
        open={editing}
        onClose={() => !saving && setEditing(false)}
        title="Editar personal"
        footer={<><Button variant="secondary" onClick={() => setEditing(false)} disabled={saving}>Cancelar</Button><Button onClick={() => void saveWorker()} loading={saving} disabled={!form.displayName.trim() || !form.internalRole.trim()}>Guardar cambios</Button></>}
      >
        <div className="flex flex-col gap-3">
          <Input label="Nombre completo" value={form.displayName} onChange={(event) => setForm((current) => ({ ...current, displayName: event.target.value }))} required disabled={worker.status !== "active"} hint={worker.status !== "active" ? "Con la membresía inactiva no se puede cambiar el nombre. Reactívala primero." : undefined} />
          <Select label="Clasificación laboral" value={form.internalRole} onChange={(event) => setForm((current) => ({ ...current, internalRole: event.target.value }))} required>
            <option value="CNA">CNA</option><option value="HHA">HHA</option><option value="RN">RN</option><option value="LPN">LPN</option><option value="SUPERVISOR">Supervisor/a</option><option value="OTRO">Otro</option>
          </Select>
          <Input label="Fecha de contratación (opcional)" type="date" value={form.hiredAt} onChange={(event) => setForm((current) => ({ ...current, hiredAt: event.target.value }))} />
        </div>
      </Modal>

      <Modal
        open={creatingCredential}
        onClose={() => !saving && setCreatingCredential(false)}
        title="Agregar credencial"
        footer={<><Button variant="secondary" onClick={() => setCreatingCredential(false)} disabled={saving}>Cancelar</Button><Button onClick={() => void saveCredential()} loading={saving} disabled={!credentialForm.credentialTypeCode || !credentialDatesAreValid}>Guardar credencial</Button></>}
      >
        <CredentialFormFields form={credentialForm} setForm={setCredentialForm} credentialTypes={credentialTypes} showType showIssuedAt dateError={!credentialDatesAreValid} />
      </Modal>

      <Modal
        open={editingCredential !== null}
        onClose={() => !saving && setEditingCredential(null)}
        title={`Gestionar ${editingCredential ? credentialTypeLabel(editingCredential.type_code) : "credencial"}`}
        footer={<><Button variant="danger" onClick={() => setConfirmingCredentialRevocation(true)} disabled={saving}>Revocar</Button><Button variant="secondary" onClick={() => setEditingCredential(null)} disabled={saving}>Cancelar</Button><Button onClick={() => void saveCredentialChanges()} loading={saving} disabled={!credentialDatesAreValid}>Guardar cambios</Button></>}
      >
        <CredentialFormFields form={credentialForm} setForm={setCredentialForm} credentialTypes={credentialTypes} showIssuedAt dateError={!credentialDatesAreValid} />
        <div className="mt-5 pt-4 border-t border-[var(--color-border)] flex flex-col gap-3">
          <div>
            <h3 className="font-medium text-[var(--color-text-primary)]">Documento privado</h3>
            <p className="text-[var(--text-caption)] text-[var(--color-text-muted)] mt-1">PDF, JPG o PNG; máximo 10 MB. Cada reemplazo crea una versión nueva.</p>
          </div>
          <Input label="Seleccionar documento" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(event) => setCredentialFile(event.target.files?.[0] ?? null)} />
          <Button variant="secondary" icon={<Upload size={18} />} onClick={() => void uploadDocument()} loading={saving} disabled={!credentialFile}>Cargar documento</Button>
          {credentialDocuments.length === 0 ? <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">Todavía no hay documentos cargados.</p> : (
            <div className="flex flex-col gap-2">
              {credentialDocuments.map((document) => (
                <Card key={document.file_id} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0"><FileText size={18} aria-hidden /><div className="min-w-0"><p className="text-[var(--text-small)] text-[var(--color-text-primary)] truncate">{document.original_filename}</p><p className="text-[var(--text-caption)] text-[var(--color-text-muted)]">Versión {document.version} · {formatFileSize(document.size_bytes)}{document.is_current ? " · Actual" : ""}</p>{document.review_status && <p className="text-[var(--text-caption)] text-[var(--color-text-secondary)] mt-1">{document.review_status === "approved" ? "Aprobada" : document.review_status === "rejected" ? "Rechazada" : "Pendiente"}{document.review_notes ? ` · ${document.review_notes}` : ""}</p>}</div></div>
                  <Button variant="ghost" icon={<Eye size={17} />} onClick={() => void openDocument(document)}>Ver</Button>
                </Card>
              ))}
            </div>
          )}
          {credentialDocuments.length > 0 && <>
            <Input label="Observaciones de revisión" value={reviewNotes} onChange={(event) => setReviewNotes(event.target.value)} placeholder="Obligatorias si rechazas el documento" />
            <div className="flex flex-wrap gap-2"><Button variant="danger" onClick={() => void reviewCredential("rejected")} disabled={saving}>Rechazar documento</Button><Button onClick={() => void reviewCredential("approved")} disabled={saving}>Aprobar documento</Button></div>
          </>}
        </div>
      </Modal>

      <Modal
        open={confirmingCredentialRevocation}
        onClose={() => !saving && setConfirmingCredentialRevocation(false)}
        title="Revocar credencial"
        footer={<><Button variant="secondary" onClick={() => setConfirmingCredentialRevocation(false)} disabled={saving}>Volver</Button><Button variant="danger" onClick={() => void revokeCredential()} loading={saving}>Sí, revocar</Button></>}
      >
        <p className="text-[var(--text-body)] text-[var(--color-text-secondary)]">La credencial dejará de ser válida para cumplimiento y asignaciones. El registro permanecerá en el historial.</p>
      </Modal>

      <Modal
        open={confirmingStatus}
        onClose={() => !saving && setConfirmingStatus(false)}
        title={worker.status === "active" ? "Desactivar personal" : "Reactivar personal"}
        footer={<><Button variant="secondary" onClick={() => setConfirmingStatus(false)} disabled={saving}>Volver</Button><Button variant={worker.status === "active" ? "danger" : "primary"} onClick={() => void changeStatus()} loading={saving}>{worker.status === "active" ? "Sí, desactivar" : "Sí, reactivar"}</Button></>}
      >
        <p className="text-[var(--text-body)] text-[var(--color-text-secondary)]">{worker.status === "active" ? "La persona dejará de estar disponible para nuevas asignaciones. Sus turnos, credenciales y actividad permanecerán en el historial." : "La membresía volverá a estar activa, pero la persona solo podrá recibir asignaciones e iniciar turnos cuando cumpla todos los requisitos obligatorios."}</p>
      </Modal>
    </div>
  );
}

/** B1/B2: nobody manages or approves her own credentials; another authorised person of the agency does. */
function selfCredentialMessage(error: unknown): string | null {
  const code = (error as ApiError | null)?.code;
  if (code === "CREDENTIAL_SELF_REVIEW_FORBIDDEN") return "No puedes aprobar ni rechazar tus propias credenciales. Lo hace otra persona autorizada de tu agencia; si eres la única administradora, nombra a una supervisora en Ajustes › Equipo.";
  if (code === "CREDENTIAL_SELF_MANAGEMENT_FORBIDDEN") return "No puedes registrar ni cambiar tus propias credenciales. Lo hace otra persona autorizada de tu agencia; si eres la única administradora, nombra a una supervisora en Ajustes › Equipo.";
  return null;
}

function requirementName(code: string): string {
  return code.replaceAll("_", " ");
}

function requirementReason(requirement: ComplianceRequirement): string {
  const labels: Record<ComplianceRequirement["status"], string> = {
    satisfied: "cumple",
    MISSING_CREDENTIAL: "falta la credencial",
    CREDENTIAL_NOT_ACTIVE: "credencial no activa",
    CREDENTIAL_EXPIRED: "credencial vencida",
    CREDENTIAL_REVOKED: "credencial revocada",
    PLATFORM_VERIFICATION_MISSING: "verificación de plataforma pendiente",
    PLATFORM_VERIFICATION_REJECTED: "verificación de plataforma rechazada",
    ORGANIZATION_REVIEW_MISSING: "aprobación de la agencia pendiente",
    ORGANIZATION_REVIEW_REJECTED: "documento rechazado por la agencia",
  };
  return labels[requirement.status];
}

type CredentialFormState = {
  credentialTypeCode: string;
  issuingEntityName: string;
  issuingEntityType: "government" | "external_provider" | "platform";
  issuedAt: string;
  expiresAt: string;
  status: "active" | "expired";
};

function CredentialFormFields({ form, setForm, credentialTypes, showType = false, showIssuedAt = false, dateError = false }: {
  form: CredentialFormState;
  setForm: React.Dispatch<React.SetStateAction<CredentialFormState>>;
  credentialTypes: CredentialTypeCatalogItem[];
  showType?: boolean;
  showIssuedAt?: boolean;
  dateError?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3">
      {showType && <Select label="Tipo de credencial" value={form.credentialTypeCode} onChange={(event) => setForm((current) => ({ ...current, credentialTypeCode: event.target.value }))} required>{credentialTypes.map((type) => <option key={type.code} value={type.code}>{credentialTypeLabel(type.code)}</option>)}</Select>}
      <Select label="Entidad emisora" value={form.issuingEntityType} onChange={(event) => setForm((current) => ({ ...current, issuingEntityType: event.target.value as CredentialFormState["issuingEntityType"] }))} required>
        <option value="government">Agencia gubernamental</option><option value="external_provider">Proveedor externo</option><option value="platform">ETNARA / organización</option>
      </Select>
      <Input label="Nombre de la entidad (opcional)" value={form.issuingEntityName} onChange={(event) => setForm((current) => ({ ...current, issuingEntityName: event.target.value }))} />
      {showIssuedAt && <Input label="Fecha de emisión (opcional)" type="date" value={form.issuedAt} onChange={(event) => setForm((current) => ({ ...current, issuedAt: event.target.value }))} />}
      <Input label="Fecha de vencimiento (opcional)" type="date" value={form.expiresAt} onChange={(event) => setForm((current) => ({ ...current, expiresAt: event.target.value }))} error={dateError ? "La fecha de vencimiento no puede ser anterior a la emisión." : undefined} />
      {!showType && <Select label="Estado" value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as CredentialFormState["status"] }))}><option value="active">Activa</option><option value="expired">Vencida</option></Select>}
      <p className="text-[var(--text-caption)] text-[var(--color-text-muted)]">Después de guardar, usa “Documento privado” para adjuntar o reemplazar la evidencia sin perder versiones anteriores.</p>
    </div>
  );
}

function credentialTypeLabel(code: string): string {
  const labels: Record<string, string> = {
    IDENTITY: "Identificación",
    BACKGROUND_CHECK: "Verificación de antecedentes",
    LEY_300: "Certificación Ley 300 / SICHDe",
    CPR: "Certificación CPR",
    BLS: "Certificación BLS",
    PROFESSIONAL_LICENSE: "Licencia profesional",
    INTERNAL_TRAINING: "Adiestramiento interno",
  };
  return labels[code] ?? code.replaceAll("_", " ");
}

function formatFileSize(value: string): string {
  const bytes = Number(value);
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-[var(--text-caption)] text-[var(--color-text-muted)]">{label}</dt><dd className="text-[var(--text-small)] text-[var(--color-text-primary)] mt-1">{value}</dd></div>;
}

function WorkerPhoto({ organizationId, membershipId, name, active }: { organizationId?: string; membershipId?: string; name: string; active: boolean }) {
  const can = Boolean(organizationId && membershipId && active);
  const url = usePhotoUrl(can ? (t) => getCareWorkerPhoto(t, organizationId!, membershipId!) : null, can ? `${organizationId}-${membershipId}` : null);
  if (!url) return null;
  return (
    <Card className="flex items-center gap-4" data-testid="worker-profile-photo">
      <Avatar name={name} size={72} src={url} />
      <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Foto de perfil que la persona autorizó para tu agencia; puede retirarla cuando quiera. Solo la ven la administración y la supervisión; las familias no. No la uses para decidir turnos ni asignaciones.</p>
    </Card>
  );
}
