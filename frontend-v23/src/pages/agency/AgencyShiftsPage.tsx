import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bot, ChevronRight, FileText, Lock, Plus, Sparkles } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/auth/AuthProvider";
import { getToken } from "@/auth/token";
import { isIndependentOrganization } from "@/features/practice/modality";
import { isResidentialOrganization } from "@/features/residential/modality";
import { residentialApi, type ResidentialEstablishmentSummary } from "@/api/residential";
import { useTranslation } from "react-i18next";
import { PracticeShiftsPage } from "./practice/PracticeShiftsPage";
import { hasOrgFeature } from "@/auth/orgFeatures";
import { financeApi, type FinanceService } from "@/api/finance";
import type { ApiError } from "@/api/client";
import { getWorkerCompliance, requirementsUnconfigured, UNCONFIGURED_REQUIREMENTS_TITLE, type ComplianceRequirement, type ComplianceSummary } from "@/api/compliance";
import { generateCoverageAgentBriefing, type CoverageAgentBriefing } from "@/api/coverageAgent";
import { listShiftCoverageOffers, openCoverageCampaign, type ShiftCoverageOffer } from "@/api/coverageOffers";
import {
  assignShift, createShift, getCoverageRecommendations, listAssignments, listCareRecipients, listShiftsPage, listWorkers, recipientName, shiftRecipientName, SHIFT_PAGE_SIZE,
  type Assignment, type CareRecipient, type CoverageCandidate, type Shift, type WorkerMembership,
} from "@/api/shifts";
import { createShiftFromOpportunity, getShiftDraft, type SmartMatchShiftDraft } from "@/api/smartmatch";
import { Badge, Button, Card, EmptyState, ErrorState, Input, Modal, PageHeader, Radio, Select, Skeleton, Textarea, useToast } from "@/components/ui";
import { ClosedWithoutServiceBadge } from "@/features/shifts/ClosedWithoutServiceBadge";
import { formatWindow as formatSmartMatchWindow, smartMatchErrorMessage } from "@/features/smartmatch/smartmatchText";
import { useLocationOptions } from "@/features/serviceLocation/useLocationOptions";
import { LocationSelect } from "@/features/serviceLocation/LocationSelect";
import { coverageOf, coverageTone, shiftCoverageLabel } from "@/features/agency/shiftCoverage";
import { loadPunchAttendance, usesPunchAttendance, withPunchAttendance, type PunchAttendance } from "@/features/residential/punchAttendance";
import { plural } from "@/pages/agency/overview/overviewModel";

function localDateTime(date: Date): string {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function initialTimes() {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  return { start: localDateTime(start), end: localDateTime(new Date(start.getTime() + 4 * 60 * 60_000)) };
}

function formatWindow(shift: Pick<Shift, "scheduled_start" | "scheduled_end">): string {
  const start = new Date(shift.scheduled_start);
  const end = new Date(shift.scheduled_end);
  return `${start.toLocaleDateString("es-PR", { weekday: "short", day: "numeric", month: "short" })} · ${start.toLocaleTimeString("es-PR", { hour: "numeric", minute: "2-digit" })} – ${end.toLocaleTimeString("es-PR", { hour: "numeric", minute: "2-digit" })}`;
}

function formatWaveDeadline(value: string): string {
  return new Date(value).toLocaleTimeString("es-PR", { hour: "numeric", minute: "2-digit" });
}

function requestMessage(error: unknown): string {
  const apiError = error as ApiError;
  if (apiError.status === 0) return "No hay conexión con el servidor.";
  if (apiError.code === "SCHEDULE_CONFLICT") return "El cuidador ya tiene otro turno en ese horario.";
  if (apiError.code === "RESIDENTIAL_USE_ESTABLISHMENT_SHIFT") return "En este hogar los turnos se crean para el establecimiento (o desde el calendario), para que se registren con ponches.";
  if (apiError.code?.startsWith("WORKER_NOT_ELIGIBLE")) return "El cuidador no cumple los requisitos para ser asignado.";
  if (apiError.code === "NO_APPLICABLE_REQUIREMENT_SET") return "La agencia todavía no configuró los requisitos para el puesto de este cuidador. Configúralos en Cumplimiento → Políticas.";
  if (apiError.code === "ASSIGNMENT_ALREADY_EXISTS") return "El cuidador ya está asignado a este turno.";
  return "No pudimos guardar el turno. Intenta nuevamente.";
}

/**
 * «Ofrecer turno» y sus ofertas solo aplican a un turno sin asignar de UN residente. Un turno del establecimiento de
 * un hogar (sin residente) no tiene ofertas de cobertura: ni se consultan ni se ofrecen. Agencias: todo turno tiene
 * residente, nada cambia.
 */
function coverageOffersApply(shift: Pick<Shift, "status" | "care_recipient_id">): boolean {
  return shift.status === "unassigned" && Boolean(shift.care_recipient_id);
}

/**
 * PR B: pide páginas de turnos operativos al servidor hasta tener al menos `minCount` (o no haber más). Con un backend
 * sin paginación, la primera respuesta ya trae todos y no hay cursor.
 */
async function fetchOperationalShifts(organizationId: string, token: string, minCount: number): Promise<{ rows: Shift[]; cursor: string | null }> {
  const rows: Shift[] = [];
  let cursor: string | null = null;
  do {
    const page = await listShiftsPage(organizationId, token, { open: true, cursor });
    rows.push(...page.shifts);
    cursor = page.nextCursor;
  } while (cursor && rows.length < minCount);
  return { rows, cursor };
}

function isOperationalShift(shift: Shift, now = new Date()): boolean {
  if (shift.status === "completed" || shift.status === "cancelled") return false;
  if (shift.status === "in_progress") return true;
  return new Date(shift.scheduled_end).getTime() > now.getTime();
}

type AssignableWorker = WorkerMembership & { compliance: ComplianceSummary };

function firstBlockingReason(worker: AssignableWorker): string | null {
  if (worker.compliance.eligibility === "eligible") return null;
  if (requirementsUnconfigured(worker.compliance)) return `${UNCONFIGURED_REQUIREMENTS_TITLE} (${worker.internal_role})`;
  const requirement = worker.compliance.requirements.find((item) => item.isMandatory && item.status !== "satisfied");
  if (!requirement) return "No cumple los requisitos obligatorios";
  const labels: Record<ComplianceRequirement["status"], string> = {
    satisfied: "",
    MISSING_CREDENTIAL: "Falta credencial",
    CREDENTIAL_NOT_ACTIVE: "Credencial no activa",
    CREDENTIAL_EXPIRED: "Credencial vencida",
    CREDENTIAL_REVOKED: "Credencial revocada",
    PLATFORM_VERIFICATION_MISSING: "Verificación pendiente",
    PLATFORM_VERIFICATION_REJECTED: "Verificación rechazada",
    ORGANIZATION_REVIEW_MISSING: "Aprobación pendiente",
    ORGANIZATION_REVIEW_REJECTED: "Documento rechazado",
  };
  return `${labels[requirement.status]}: ${requirement.requirement.replaceAll("_", " ")}`;
}

/** 160 (PR B): un cuidador independiente ve «Mis turnos» (autoasignación); agencias y hogares, Turnos de siempre. */
export function AgencyShiftsPage() {
  const { activeOrganization } = useAuth();
  return isIndependentOrganization(activeOrganization) ? <PracticeShiftsPage /> : <AgencyShiftsContent />;
}

function AgencyShiftsContent() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeOrganization, roles } = useAuth();
  const { show } = useToast();
  // Finanzas (119): the administrator may choose the service; the shift itself is created exactly as before.
  const finance = hasOrgFeature(activeOrganization?.features, "FINANZAS") && roles.includes("ORGANIZATION_ADMIN");
  const shiftReports = hasOrgFeature(activeOrganization?.features, "SHIFT_REPORTS");
  const [financeServices, setFinanceServices] = useState<FinanceService[]>([]);
  const [serviceId, setServiceId] = useState("");
  const [shifts, setShifts] = useState<Shift[] | null>(null);
  // PR B: paginación desde el servidor. nextCursor = hay más turnos operativos; shownCount = cuántos se mostraban,
  // para que una recarga (tras crear o asignar) no esconda los que ya se habían cargado.
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const shownCount = useRef(0);
  // Hogar con HOGAR_PONCHES: estado de asistencia real (ponches) para la etiqueta de cada turno. Secundario.
  const punchAttendance = usesPunchAttendance(activeOrganization);
  const [punches, setPunches] = useState<PunchAttendance>(null);
  const [recipients, setRecipients] = useState<CareRecipient[]>([]);
  const [workers, setWorkers] = useState<AssignableWorker[]>([]);
  const [assignmentByShift, setAssignmentByShift] = useState<Record<string, Assignment | undefined>>({});
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(() => searchParams.get("create") === "1");
  const [assigning, setAssigning] = useState<Shift | null>(null);
  const [selectedWorkerId, setSelectedWorkerId] = useState("");
  const [recipientId, setRecipientId] = useState("");
  // 27-nov (hogares): «Crear turno» para una persona residente o para todo el establecimiento (sin residente).
  const [target, setTarget] = useState<"resident" | "establishment">("resident");
  const [establishmentId, setEstablishmentId] = useState("");
  const [homeEstablishments, setHomeEstablishments] = useState<ResidentialEstablishmentSummary[]>([]);
  const [times, setTimes] = useState(initialTimes);
  const [coverageCandidates, setCoverageCandidates] = useState<CoverageCandidate[] | null>(null);
  const [coverageLoading, setCoverageLoading] = useState(false);
  const [offersByShift, setOffersByShift] = useState<Record<string, ShiftCoverageOffer[]>>({});
  const [offeringShiftId, setOfferingShiftId] = useState<string | null>(null);
  const [agentBriefing, setAgentBriefing] = useState<CoverageAgentBriefing | null>(null);
  const [agentBusy, setAgentBusy] = useState(false);
  const organizationId = activeOrganization?.id;
  // O-5 (dictamen DUET 18-dic): organización vigente. Toda respuesta que llegue para otra (pedida antes de cambiar de
  // organización) se descarta sin tocar el estado.
  const currentOrg = useRef(organizationId);
  // SmartMatch -> Turnos: ?create=1&smartmatch=<opportunityId> opens this same
  // form prefilled with the approved caregiver and the opportunity's schedule.
  const smartMatchId = searchParams.get("smartmatch");
  const [smartMatchDraft, setSmartMatchDraft] = useState<SmartMatchShiftDraft | null>(null);
  const [smartMatchError, setSmartMatchError] = useState("");
  const [smartMatchRecipientId, setSmartMatchRecipientId] = useState("");
  const [instructions, setInstructions] = useState("");
  // Gate 6: confirmed service address of the new shift.
  const [locationChoice, setLocationChoice] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const token = getToken();
    if (!organizationId || !token) return;
    const requestOrg = organizationId;
    const stale = () => currentOrg.current !== requestOrg;
    setError(false);
    try {
      const [{ rows: shiftRows, cursor }, recipientRows, workerRows] = await Promise.all([
        fetchOperationalShifts(organizationId, token, Math.max(SHIFT_PAGE_SIZE, shownCount.current)), listCareRecipients(organizationId, token), listWorkers(organizationId, token),
      ]);
      const operationalShiftRows = shiftRows.filter((shift) => isOperationalShift(shift));
      const activeWorkers = workerRows.filter((worker) => worker.status === "active");
      const [assignmentRows, workerCompliance, punchRows] = await Promise.all([
        Promise.all(operationalShiftRows.map(async (shift) => [shift.id, await listAssignments(organizationId, shift.id, token)] as const)),
        Promise.all(activeWorkers.map(async (worker) => ({
          ...worker,
          compliance: await getWorkerCompliance(organizationId, worker.id, token),
        }))),
        // Junto con los turnos, para no mostrar un estado de asistencia provisional. Nunca lanza.
        punchAttendance ? loadPunchAttendance(organizationId, token) : Promise.resolve(null),
      ]);
      if (stale()) return;
      setPunches(punchRows);
      setShifts(operationalShiftRows);
      setNextCursor(cursor);
      shownCount.current = operationalShiftRows.length;
      setRecipients(recipientRows.filter((recipient) => recipient.status === "active"));
      setWorkers(workerCompliance);
      setAssignmentByShift(Object.fromEntries(assignmentRows.map(([shiftId, assignments]) => [
        shiftId,
        assignments.find((assignment) => assignment.response_status === "accepted")
          ?? assignments.find((assignment) => assignment.response_status === "pending"),
      ])));
      // Las ofertas de cobertura son secundarias: solo existen para turnos sin asignar CON residente (un turno del
      // establecimiento de un hogar no tiene residente y el backend responde 404), y un fallo aquí nunca debe vaciar la
      // lista de turnos ya cargada (30-nov, pruebas físicas de TestA).
      const offerRows = await Promise.all(operationalShiftRows.filter(coverageOffersApply).map(async (shift) => [
        shift.id, await listShiftCoverageOffers(organizationId, shift.id, token).catch(() => [] as ShiftCoverageOffer[]),
      ] as const));
      if (stale()) return;
      setOffersByShift(Object.fromEntries(offerRows));
    } catch {
      if (stale()) return;
      setError(true);
      setShifts([]);
      setNextCursor(null);
    }
  }, [organizationId, punchAttendance]);

  // PR B: la página siguiente (mismo orden; el servidor nunca repite ni salta turnos). Carga sus asignaciones y ofertas
  // igual que load(), solo para los turnos nuevos.
  const loadMore = useCallback(async () => {
    const token = getToken();
    if (!organizationId || !token || !nextCursor || loadingMore) return;
    const requestOrg = organizationId;
    const stale = () => currentOrg.current !== requestOrg;
    setLoadingMore(true);
    try {
      const page = await listShiftsPage(organizationId, token, { open: true, cursor: nextCursor });
      if (stale()) return;
      const fresh = page.shifts.filter((shift) => isOperationalShift(shift));
      const assignmentRows = await Promise.all(fresh.map(async (shift) => [shift.id, await listAssignments(organizationId, shift.id, token)] as const));
      const offerRows = await Promise.all(fresh.filter(coverageOffersApply).map(async (shift) => [
        shift.id, await listShiftCoverageOffers(organizationId, shift.id, token).catch(() => [] as ShiftCoverageOffer[]),
      ] as const));
      if (stale()) return;
      setShifts((prev) => {
        const known = new Set((prev ?? []).map((shift) => shift.id));
        const merged = [...(prev ?? []), ...fresh.filter((shift) => !known.has(shift.id))];
        shownCount.current = merged.length;
        return merged;
      });
      setAssignmentByShift((prev) => ({ ...prev, ...Object.fromEntries(assignmentRows.map(([shiftId, assignments]) => [
        shiftId,
        assignments.find((assignment) => assignment.response_status === "accepted")
          ?? assignments.find((assignment) => assignment.response_status === "pending"),
      ])) }));
      setOffersByShift((prev) => ({ ...prev, ...Object.fromEntries(offerRows) }));
      setNextCursor(page.nextCursor);
    } catch {
      if (!stale()) show("No se pudieron cargar más turnos. Inténtalo de nuevo.", "danger");
    } finally {
      if (!stale()) setLoadingMore(false);
    }
  }, [organizationId, nextCursor, loadingMore, show]);

  // O-5: al cambiar de organización, antes de cargar la nueva (los efectos se ejecutan en este orden), se olvida la
  // paginación de la anterior y se marca la nueva como vigente.
  useEffect(() => {
    currentOrg.current = organizationId;
    shownCount.current = 0;
    setNextCursor(null);
    setLoadingMore(false);
    // O-5 (verificación funcional 18-dic): la lista de la organización anterior no se queda en pantalla mientras carga
    // la nueva; se muestra el estado de carga y se vacía todo lo que pertenece a la organización anterior.
    setShifts(null);
    setError(false);
    setAssignmentByShift({});
    setOffersByShift({});
    setPunches(null);
    setRecipients([]);
    setWorkers([]);
  }, [organizationId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const token = getToken();
    if (!finance || !creating || !organizationId || !token) return;
    financeApi.listServices(organizationId, token).then((r) => setFinanceServices(r.services)).catch(() => setFinanceServices([]));
  }, [finance, creating, organizationId]);

  useEffect(() => {
    const token = getToken();
    if (!organizationId || !token || !smartMatchId) return;
    setSmartMatchDraft(null); setSmartMatchError(""); setSmartMatchRecipientId(""); setInstructions("");
    getShiftDraft(organizationId, smartMatchId, token)
      .then(setSmartMatchDraft)
      .catch((e) => setSmartMatchError(smartMatchErrorMessage(e, "No se pudo cargar la oportunidad.")));
  }, [organizationId, smartMatchId]);

  function closeCreate() {
    setCreating(false);
    if (smartMatchId) setSearchParams({}, { replace: true });
  }

  async function saveSmartMatchShift() {
    const token = getToken();
    if (!organizationId || !token || !smartMatchId || !smartMatchRecipientId) return;
    setSaving(true);
    try {
      await createShiftFromOpportunity(organizationId, smartMatchId, { careRecipientId: smartMatchRecipientId, instructions,
        ...(smartMatchLocationId ? { serviceLocationId: smartMatchLocationId } : {}) }, token);
      show(`Turno creado y enviado a ${smartMatchDraft?.caregiver?.displayName ?? "el cuidador"} para que lo acepte.`, "success");
      closeCreate();
    } catch (requestError) {
      show(smartMatchErrorMessage(requestError, "No pudimos crear el turno. Intenta nuevamente."), "danger");
      const refreshed = await getShiftDraft(organizationId, smartMatchId, token).catch(() => null);
      if (refreshed) setSmartMatchDraft(refreshed);
    } finally {
      setSaving(false);
      await load();
    }
  }

  useEffect(() => {
    if (!organizationId || !shifts) return;
    const timer = window.setInterval(() => {
      const token = getToken();
      if (!token) return;
      void Promise.all(shifts.filter(coverageOffersApply).map(async (shift) => [
        shift.id, await listShiftCoverageOffers(organizationId, shift.id, token),
      ] as const)).then((rows) => setOffersByShift(Object.fromEntries(rows))).catch(() => undefined);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [organizationId, shifts]);

  const recipientById = useMemo(() => Object.fromEntries(recipients.map((item) => [item.id, item])), [recipients]);
  const workerById = useMemo(() => Object.fromEntries(workers.map((item) => [item.id, item])), [workers]);
  const eligibleWorkers = useMemo(() => workers.filter((worker) => worker.compliance.eligibility === "eligible"), [workers]);
  const orderedShifts = useMemo(() => [...(shifts ?? [])].sort((a, b) => new Date(a.scheduled_start).getTime() - new Date(b.scheduled_start).getTime()), [shifts]);
  const { t: tr } = useTranslation("residential");
  const residentialHome = isResidentialOrganization(activeOrganization);
  // 27-nov (decisión B de Rafa): «Todo el establecimiento» solo con HOGAR_CALENDARIO encendido en el hogar (el backend
  // también lo exige). Apagado, «Crear turno» es el de siempre: para una persona residente.
  const establishmentShifts = residentialHome && hasOrgFeature(activeOrganization?.features, "HOGAR_CALENDARIO");
  // 181: con ponches, todo turno del hogar es del establecimiento (el que admite ponches); el backend rechaza los demás.
  const punchesOn = residentialHome && hasOrgFeature(activeOrganization?.features, "HOGAR_PONCHES");
  useEffect(() => {
    const token = getToken();
    if (!establishmentShifts || !creating || !organizationId || !token) return;
    let alive = true;
    residentialApi.listEstablishments(organizationId, token)
      .then((r) => { if (alive) setHomeEstablishments(r.establishments.filter((e) => e.status === "active")); })
      .catch(() => { if (alive) setHomeEstablishments([]); });
    return () => { alive = false; };
  }, [establishmentShifts, creating, organizationId]);
  const forEstablishment = establishmentShifts && (punchesOn || target === "establishment");
  const effectiveEstablishmentId = establishmentId || homeEstablishments[0]?.id || "";
  const effectiveRecipientId = recipientId || recipients[0]?.id || "";
  const genericLocations = useLocationOptions(organizationId, creating && !smartMatchId ? effectiveRecipientId : "");
  const smartMatchLocations = useLocationOptions(organizationId, smartMatchId ? smartMatchRecipientId : "");
  // Plain Turnos form: preselect the primary address. SmartMatch: the admin must confirm one.
  const genericLocationId = locationChoice[effectiveRecipientId] ?? genericLocations?.find((o) => o.isPrimary)?.id ?? "";
  const smartMatchLocationId = locationChoice[smartMatchRecipientId] ?? "";
  const smartMatchNeedsLocation = Boolean(smartMatchLocations && smartMatchLocations.length > 0 && !smartMatchLocationId);
  const effectiveWorkerId = selectedWorkerId || eligibleWorkers[0]?.id || "";
  const selectedCoverageCandidate = coverageCandidates?.find((candidate) => candidate.membershipId === effectiveWorkerId);
  const selectedWorkerAllowed = !coverageCandidates || selectedCoverageCandidate?.recommended === true;

  function openCreate() {
    setTimes(initialTimes());
    setRecipientId(recipients[0]?.id ?? "");
    setSelectedWorkerId(eligibleWorkers[0]?.id ?? "");
    setCoverageCandidates(null);
    setCreating(true);
  }

  async function analyzeCoverage(careRecipientId: string, scheduledStart: string, scheduledEnd: string, requiredRole?: string) {
    const token = getToken();
    if (!organizationId || !token || !careRecipientId) return;
    const start = new Date(scheduledStart);
    const end = new Date(scheduledEnd);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start >= end) {
      show("Verifica las horas antes de analizar la cobertura.", "danger");
      return;
    }
    setCoverageLoading(true);
    try {
      const candidates = await getCoverageRecommendations(organizationId, {
        careRecipientId,
        scheduledStart: start.toISOString(),
        scheduledEnd: end.toISOString(),
        ...(requiredRole ? { requiredRole } : {}),
      }, token);
      setCoverageCandidates(candidates);
      const firstRecommended = candidates.find((candidate) => candidate.recommended);
      setSelectedWorkerId(firstRecommended?.membershipId ?? "");
    } catch {
      show("No pudimos analizar la cobertura. Intenta nuevamente.", "danger");
    } finally {
      setCoverageLoading(false);
    }
  }

  function openAssignment(shift: Shift) {
    setAssigning(shift);
    setCoverageCandidates(null);
    setSelectedWorkerId(eligibleWorkers[0]?.id ?? "");
    if (shift.care_recipient_id) {
      void analyzeCoverage(shift.care_recipient_id, shift.scheduled_start, shift.scheduled_end, shift.required_role);
    }
  }

  async function saveNewShift() {
    const token = getToken();
    if (!organizationId || !token || !effectiveWorkerId || (forEstablishment ? !effectiveEstablishmentId : !effectiveRecipientId)) return;
    if (new Date(times.start).getTime() >= new Date(times.end).getTime()) {
      show("La hora de salida debe ser posterior a la de entrada.", "danger");
      return;
    }
    setSaving(true);
    try {
      const shift = await createShift(organizationId, {
        ...(forEstablishment ? { establishmentId: effectiveEstablishmentId } : { careRecipientId: effectiveRecipientId }),
        scheduledStart: new Date(times.start).toISOString(), scheduledEnd: new Date(times.end).toISOString(),
        ...(!forEstablishment && genericLocationId ? { serviceLocationId: genericLocationId } : {}),
        requiredRole: workerById[effectiveWorkerId]?.internal_role ?? "Cuidador/a",
      }, token);
      if (finance && serviceId) {
        // Separate call (admin only): if it fails the shift still exists, without a service.
        try { await financeApi.setShift(organizationId, shift.id, { serviceId }, token); }
        catch { show("Turno creado, pero no se pudo guardar el servicio. Asígnalo desde el detalle del turno.", "warning"); }
      }
      await assignShift(organizationId, shift.id, effectiveWorkerId, token);
      setCreating(false);
      show(`Asignación enviada a ${workerById[effectiveWorkerId]?.display_name ?? "el cuidador"}.`, "success");
      await load();
    } catch (requestError) {
      show(requestMessage(requestError), "danger");
      await load();
    } finally { setSaving(false); }
  }

  async function confirmAssignment() {
    const token = getToken();
    if (!organizationId || !token || !assigning || !selectedWorkerId) return;
    setSaving(true);
    try {
      await assignShift(organizationId, assigning.id, selectedWorkerId, token);
      setAssigning(null);
      show(`Asignación enviada a ${workerById[selectedWorkerId]?.display_name ?? "el cuidador"}.`, "success");
      await load();
    } catch (requestError) { show(requestMessage(requestError), "danger"); }
    finally { setSaving(false); }
  }

  async function offerOpenShift(shift: Shift) {
    const token = getToken();
    if (!organizationId || !token) return;
    if (!window.confirm("¿Enviar esta oportunidad a las tres mejores opciones disponibles? No se compartirá información del residente.")) return;
    setOfferingShiftId(shift.id);
    try {
      const campaign = await openCoverageCampaign(organizationId, shift.id, token);
      show(`Ola 1 enviada a ${campaign.offerCount} cuidador${campaign.offerCount === 1 ? "" : "es"}. ETNARA continuará si nadie está disponible.`, "success");
      await load();
    } catch (error) {
      const apiError = error as ApiError;
      show(apiError.code === "NO_AVAILABLE_CANDIDATES" ? "No hay personal elegible y disponible para este horario." : apiError.code === "COVERAGE_CAMPAIGN_ALREADY_OPEN" ? "Este turno ya tiene una oferta abierta." : "No pudimos enviar la oferta.", "danger");
    } finally { setOfferingShiftId(null); }
  }

  async function runCoverageAgent() {
    const token = getToken();
    if (!organizationId || !token) return;
    setAgentBusy(true);
    try {
      setAgentBriefing(await generateCoverageAgentBriefing(organizationId, token));
      show("El Agente de Cobertura preparó el resumen.", "success");
    } catch {
      show("El agente no pudo analizar la cobertura en este momento.", "danger");
    } finally {
      setAgentBusy(false);
    }
  }

  if (shifts === null) return <div className="flex flex-col gap-3"><Skeleton className="h-20" /><Skeleton className="h-20" /></div>;
  if (error) return <ErrorState kind="server" onRetry={() => void load()} />;

  return (
    <div className="flex flex-col gap-[var(--spacing-md)]">
      <PageHeader tone="brand" title="Turnos" description="Turnos programados de tu organización." actions={<Button icon={<Plus size={18} />} onClick={openCreate} disabled={eligibleWorkers.length === 0}>Crear turno</Button>} />
      {shiftReports && (
        <Link to="/agency/shift-reports" className="block" data-testid="shift-reports-link">
          <Card className="flex min-h-11 items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-medium text-[var(--color-text-primary)]"><FileText size={20} aria-hidden /> Informes de turno</span>
            <ChevronRight size={18} aria-hidden className="text-[var(--color-text-muted)]" />
          </Card>
        </Link>
      )}
      <Card className="border border-[var(--color-border)]">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex gap-3">
            <div className="w-10 h-10 rounded-full bg-[var(--color-accent-100)] text-[var(--color-accent-700)] flex items-center justify-center shrink-0">
              <Bot size={21} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg">Agente de Cobertura</h2>
                <Badge tone="neutral">Asesor · control humano</Badge>
              </div>
              <p className="text-sm text-[var(--color-text-secondary)] mt-1">
                Analiza turnos sin cubrir, campañas y opciones elegibles. No envía ofertas ni hace asignaciones.
              </p>
            </div>
          </div>
          <Button icon={<Sparkles size={18} />} loading={agentBusy} onClick={() => void runCoverageAgent()}>
            {agentBriefing ? "Actualizar resumen" : "Generar resumen"}
          </Button>
        </div>

        {agentBriefing && (
          <div className="mt-5 pt-5 border-t border-[var(--color-border)]">
            <h3 className="font-medium text-base">{agentBriefing.headline}</h3>
            <p className="text-sm text-[var(--color-text-secondary)] mt-1">{agentBriefing.narrative}</p>
            {agentBriefing.priorities.length === 0 ? (
              <p className="text-sm text-[var(--color-text-secondary)] mt-4">No hay brechas prioritarias que atender.</p>
            ) : (
              <div className="flex flex-col gap-3 mt-4">
                {agentBriefing.priorities.map((priority) => (
                  <div key={priority.shiftId} className="rounded-[var(--radius-md)] bg-[var(--color-ivory-100)] p-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-[var(--color-text-muted)]">#{priority.rank}</span>
                          <Badge tone={priority.severity === "critical" ? "danger" : "warning"}>
                            {priority.severity === "critical" ? "Urgente" : "Atención"}
                          </Badge>
                          <span className="font-medium text-sm">{priority.recipientName}</span>
                        </div>
                        <p className="text-sm mt-2">{formatWindow({ scheduled_start: priority.scheduledStart, scheduled_end: priority.scheduledEnd })}</p>
                        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
                          {plural(priority.eligibleCandidateCount,"opción elegible","opciones elegibles")} · {plural(priority.interestedCount,"interesada","interesadas")}
                        </p>
                        <p className="text-sm text-[var(--color-text-secondary)] mt-1">Recomendación: {priority.recommendedAction}</p>
                      </div>
                      <Button variant="secondary" onClick={() => navigate(priority.actionPath)}>Revisar turno</Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <p className="text-xs text-[var(--color-text-muted)] mt-4">{agentBriefing.guardrails.join(" · ")}</p>
          </div>
        )}
      </Card>
      {orderedShifts.length === 0 ? (
        <EmptyState title="No hay turnos activos" description="Crea un turno y asígnalo a un cuidador." action={{ label: "Crear turno", onClick: openCreate }} />
      ) : (
        <div className="flex flex-col gap-2">
          {orderedShifts.map((shift) => {
            const assignment = assignmentByShift[shift.id];
            const assignee = assignment ? workerById[assignment.organization_worker_membership_id] : undefined;
            const shiftOffers = offersByShift[shift.id] ?? [];
            const interestedNames = shiftOffers.filter((offer) => offer.responseStatus === "interested").map((offer) => offer.displayName ?? "Cuidador");
            const campaign = shiftOffers[0];
            const queuedCount = shiftOffers.filter((offer) => offer.responseStatus === "queued").length;
            const pendingCount = shiftOffers.filter((offer) => offer.responseStatus === "pending").length;
            const canStartCoverage = shiftOffers.length === 0 || campaign?.campaignStatus === "exhausted" || campaign?.campaignStatus === "cancelled";
            return (
              <Card
                key={shift.id}
                role="link"
                tabIndex={0}
                onClick={() => navigate(`/agency/shifts/${shift.id}`)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") navigate(`/agency/shifts/${shift.id}`);
                }}
                className="flex items-center justify-between gap-3 flex-wrap cursor-pointer hover:bg-[var(--color-ivory-100)] transition-colors"
              >
                <div>
                  <p className="font-medium text-[var(--color-text-primary)]">{shiftRecipientName(shift, recipientById[shift.care_recipient_id ?? ""])}</p>
                  <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{formatWindow(shift)}</p>
                  {assignee && <p className="text-[var(--text-caption)] text-[var(--color-text-muted)]">Cuidador: {assignee.display_name ?? assignee.internal_role}</p>}
                  {shiftOffers.length > 0 && <p className="text-[var(--text-caption)] text-[var(--color-accent-700)]">Ola {campaign.currentWave}: {plural(interestedNames.length,"disponible","disponibles")} · {plural(pendingCount,"pendiente","pendientes")} · {queuedCount} en espera</p>}
                  {campaign?.campaignStatus === "open" && campaign.nextWaveAt && interestedNames.length === 0 && <p className="text-[var(--text-caption)] text-[var(--color-text-muted)]">Próxima ola automática a las {formatWaveDeadline(campaign.nextWaveAt)} si nadie está disponible.</p>}
                  {campaign?.campaignStatus === "open" && !campaign.nextWaveAt && interestedNames.length > 0 && <p className="text-[var(--text-caption)] text-[var(--color-success-700)]">Escalación detenida: Administración puede realizar la asignación final.</p>}
                  {campaign?.campaignStatus === "exhausted" && <p className="text-[var(--text-caption)] text-[var(--color-warning-700)]">Se consultó a todo el personal elegible sin encontrar disponibilidad.</p>}
                  {interestedNames.length > 0 && <p className="text-[var(--text-caption)] text-[var(--color-text-secondary)]">Interesadas: {interestedNames.join(", ")}</p>}
                </div>
 <div className="flex flex-wrap items-center gap-2">
                  {/* Una sola etiqueta con la misma regla del Resumen y del Centro operacional. */}
                  {shift.closed_without_service ? <ClosedWithoutServiceBadge /> : (() => { const row = { ...withPunchAttendance(shift, punchAttendance, punches), assignmentResponse: assignment?.response_status === "accepted" || assignment?.response_status === "pending" ? assignment.response_status : null }; const state = coverageOf(row); return <Badge tone={coverageTone[state]}>{shiftCoverageLabel(state, row)}</Badge>; })()}
 {coverageOffersApply(shift) && !assignment && canStartCoverage && <Button variant="secondary" size="md" className="whitespace-nowrap" loading={offeringShiftId === shift.id} disabled={eligibleWorkers.length === 0} onClick={(event) => { event.stopPropagation(); void offerOpenShift(shift); }}>{campaign?.campaignStatus === "exhausted" ? "Reintentar cobertura" : "Ofrecer turno"}</Button>}
 {shift.status === "unassigned" && !assignment && <Button size="md" className="whitespace-nowrap" disabled={eligibleWorkers.length === 0} onClick={(event) => { event.stopPropagation(); openAssignment(shift); }}>Asignar cuidador</Button>}
                </div>
              </Card>
            );
          })}
          {nextCursor && (
            <Button variant="secondary" className="self-center" loading={loadingMore} onClick={() => void loadMore()} data-testid="shifts-load-more">
              Cargar más turnos
            </Button>
          )}
        </div>
      )}

      <Modal open={creating && !!smartMatchId} onClose={() => !saving && closeCreate()} title="Crear turno desde SmartMatch"
        footer={<div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={closeCreate} disabled={saving}>Cancelar</Button>
          <Button onClick={() => void saveSmartMatchShift()} loading={saving} disabled={saving || !smartMatchDraft?.canCreate || !smartMatchRecipientId || smartMatchNeedsLocation || smartMatchLocations === null}>Crear turno</Button>
        </div>}>
        <div className="flex flex-col gap-4">
          {!smartMatchDraft && !smartMatchError && <Skeleton className="h-24" />}
          {smartMatchError && <p role="alert" className="text-[var(--text-small)] text-[var(--color-danger-700)]">{smartMatchError}</p>}
          {smartMatchDraft && <>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-[var(--radius-md)] border border-[var(--color-border)] p-3 text-[var(--text-small)]" aria-label="Datos de la oportunidad">
              <div className="col-span-2"><dt className="text-[var(--text-caption)] text-[var(--color-text-muted)]">Cuidador aprobado</dt><dd className="font-medium text-[var(--color-text-primary)]">{smartMatchDraft.caregiver?.displayName ?? "—"}</dd></div>
              <div className="col-span-2"><dt className="text-[var(--text-caption)] text-[var(--color-text-muted)]">Horario</dt><dd className="font-medium text-[var(--color-text-primary)]">{formatSmartMatchWindow(smartMatchDraft.opportunity.starts_at, smartMatchDraft.opportunity.ends_at)}</dd></div>
              <div><dt className="text-[var(--text-caption)] text-[var(--color-text-muted)]">Función</dt><dd className="font-medium text-[var(--color-text-primary)]">{smartMatchDraft.opportunity.role_label}</dd></div>
              <div><dt className="text-[var(--text-caption)] text-[var(--color-text-muted)]">Municipio</dt><dd className="font-medium text-[var(--color-text-primary)]">{smartMatchDraft.opportunity.region_label}</dd></div>
              <p className="col-span-2 flex items-center gap-1.5 text-[var(--text-caption)] text-[var(--color-text-muted)]"><Lock size={13} aria-hidden /> Horario y cuidador fijos: son los que el cuidador aceptó.</p>
            </dl>
            {smartMatchDraft.opportunity.shift_id && <div role="status" className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-3 text-[var(--text-small)]">
              Ya se creó un turno para esta oportunidad. <button type="button" className="font-medium underline" onClick={() => navigate(`/agency/shifts/${smartMatchDraft.opportunity.shift_id}`)}>Ver turno</button>
            </div>}
            {!smartMatchDraft.opportunity.shift_id && smartMatchDraft.opportunity.started && <p role="status" className="text-[var(--text-small)] text-[var(--color-warning-700)]">El horario ya comenzó. Crea el turno manualmente con «Crear turno».</p>}
            {!smartMatchDraft.opportunity.shift_id && !smartMatchDraft.opportunity.started && smartMatchDraft.checks && !smartMatchDraft.checks.ready && <p role="status" className="text-[var(--text-small)] text-[var(--color-warning-700)]">
              El cuidador ya no cumple los requisitos{smartMatchDraft.checks.unmetRequirementCodes.length ? ` (${smartMatchDraft.checks.unmetRequirementCodes.join(", ")})` : ""}. Revisa Cumplimiento antes de crear el turno.
            </p>}
            {smartMatchDraft.canCreate && <>
              <Select label="Persona atendida" value={smartMatchRecipientId} onChange={(event) => setSmartMatchRecipientId(event.target.value)} required
                hint="Solo personas activas de tu agencia. Este dato no se comparte en SmartMatch.">
                <option value="">Selecciona una persona</option>
                {recipients.map((recipient) => <option key={recipient.id} value={recipient.id}>{recipientName(recipient)}</option>)}
              </Select>
              {smartMatchRecipientId && <LocationSelect options={smartMatchLocations} value={smartMatchLocationId} requireChoice
                onChange={(id) => setLocationChoice((c) => ({ ...c, [smartMatchRecipientId]: id }))} />}
              <Textarea label="Instrucciones operativas (privadas)" rows={4} maxLength={2000} value={instructions} onChange={(event) => setInstructions(event.target.value)}
                hint="Solo las ven los administradores y supervisores de tu agencia y el cuidador asignado. No las ven familiares ni ETNARA central." />
              <p className="text-[var(--text-caption)] text-[var(--color-text-muted)]">Al guardar, el sistema vuelve a verificar credenciales, disponibilidad y cruces de horario, y envía la asignación al cuidador.</p>
            </>}
          </>}
        </div>
      </Modal>

      <Modal open={creating && !smartMatchId} onClose={() => !saving && setCreating(false)} title="Crear y asignar turno" footer={<><Button variant="secondary" onClick={() => setCreating(false)} disabled={saving}>Cancelar</Button><Button onClick={() => void saveNewShift()} disabled={saving || coverageLoading || (forEstablishment ? !effectiveEstablishmentId : !effectiveRecipientId) || !effectiveWorkerId || !selectedWorkerAllowed}>{saving ? "Guardando..." : "Crear y asignar"}</Button></>}>
        <div className="flex flex-col gap-4">
          {establishmentShifts && !punchesOn && (
            <fieldset className="flex flex-col gap-2" data-testid="shift-target">
              <legend className="mb-1 text-[var(--text-small)] font-medium text-[var(--color-text-primary)]">{tr("shiftTarget.legend")}</legend>
              <Radio name="shift-target" label={tr("shiftTarget.resident")} checked={target === "resident"} onChange={() => { setTarget("resident"); setCoverageCandidates(null); }} />
              <Radio name="shift-target" label={tr("shiftTarget.establishment")} checked={target === "establishment"} onChange={() => { setTarget("establishment"); setCoverageCandidates(null); }} />
            </fieldset>
          )}
          {forEstablishment ? (
            <>
              <Select label={tr("shiftTarget.establishmentLabel")} value={effectiveEstablishmentId} onChange={(event) => setEstablishmentId(event.target.value)} required>
                <option value="">{tr("shiftTarget.choose")}</option>
                {homeEstablishments.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </Select>
              <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{tr("shiftTarget.hint")}</p>
            </>
          ) : (
            <>
              <Select label="Persona atendida" value={effectiveRecipientId} onChange={(event) => { setRecipientId(event.target.value); setCoverageCandidates(null); }} required><option value="">Selecciona una persona</option>{recipients.map((recipient) => <option key={recipient.id} value={recipient.id}>{recipientName(recipient)}</option>)}</Select>
              <LocationSelect options={genericLocations} value={genericLocationId} onChange={(id) => setLocationChoice((c) => ({ ...c, [effectiveRecipientId]: id }))} />
            </>
          )}
          {finance && <Select label="Servicio" value={serviceId} onChange={(event) => setServiceId(event.target.value)} hint="Opcional. Define las tarifas de cobro y de pago de este turno."><option value="">Sin servicio (o el del residente)</option>{financeServices.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>}
          <Select label="Cuidador apto" value={effectiveWorkerId} onChange={(event) => setSelectedWorkerId(event.target.value)} required><option value="">Selecciona un cuidador</option>{workers.map((worker) => { const reason = firstBlockingReason(worker); const recommendation = coverageCandidates?.find((candidate) => candidate.membershipId === worker.id); const unavailable = recommendation && !recommendation.recommended; return <option key={worker.id} value={worker.id} disabled={reason !== null || unavailable}>{worker.display_name ?? worker.internal_role}{reason ? ` — No apta: ${reason}` : unavailable ? " — Conflicto o requisito pendiente" : " — Apta"}</option>; })}</Select>
          {eligibleWorkers.length === 0 && <p className="text-[var(--text-small)] text-[var(--color-warning-700)]">No hay personal apto. Revisa los requisitos en Cumplimiento antes de crear el turno.</p>}
          <Input label="Entrada" type="datetime-local" value={times.start} onChange={(event) => { setTimes((current) => ({ ...current, start: event.target.value })); setCoverageCandidates(null); }} required />
          <Input label="Salida" type="datetime-local" value={times.end} onChange={(event) => { setTimes((current) => ({ ...current, end: event.target.value })); setCoverageCandidates(null); }} required />
          <Button variant="secondary" icon={<Sparkles size={18} />} loading={coverageLoading} onClick={() => void analyzeCoverage(effectiveRecipientId, times.start, times.end, workerById[effectiveWorkerId]?.internal_role)} disabled={!effectiveRecipientId || forEstablishment}>Analizar cobertura</Button>
          {coverageCandidates && <CoverageRecommendations candidates={coverageCandidates} selectedWorkerId={effectiveWorkerId} onSelect={setSelectedWorkerId} />}
        </div>
      </Modal>

      <Modal open={!!assigning} onClose={() => !saving && setAssigning(null)} title="Asignar cuidador" footer={<><Button variant="secondary" onClick={() => setAssigning(null)} disabled={saving}>Cancelar</Button><Button onClick={() => void confirmAssignment()} disabled={saving || coverageLoading || !selectedWorkerId || !selectedWorkerAllowed}>{saving ? "Asignando..." : "Confirmar asignación"}</Button></>}>
        <fieldset className="flex flex-col gap-3">
          <legend className="text-[var(--text-small)] text-[var(--color-text-secondary)] mb-1">Cobertura asistida</legend>
          {coverageLoading && <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">Analizando requisitos, cruces de horario, continuidad y carga próxima…</p>}
          {coverageCandidates ? <CoverageRecommendations candidates={coverageCandidates} selectedWorkerId={selectedWorkerId} onSelect={setSelectedWorkerId} /> : workers.map((worker) => { const reason = firstBlockingReason(worker); return <Radio key={worker.id} name="worker" label={`${worker.display_name ?? worker.internal_role}${reason ? ` — No apta: ${reason}` : " — Apta"}`} checked={selectedWorkerId === worker.id} disabled={reason !== null} onChange={() => setSelectedWorkerId(worker.id)} />; })}
          {eligibleWorkers.length === 0 && <p className="text-[var(--text-small)] text-[var(--color-warning-700)]">No hay personal apto para esta asignación. Consulta Cumplimiento para ver las causas.</p>}
        </fieldset>
      </Modal>
    </div>
  );
}

function CoverageRecommendations({ candidates, selectedWorkerId, onSelect }: { candidates: CoverageCandidate[]; selectedWorkerId: string; onSelect: (membershipId: string) => void }) {
  if (candidates.length === 0) return <p className="text-[var(--text-small)] text-[var(--color-warning-700)]">No hay personal activo para analizar.</p>;
  return (
    <div className="flex flex-col gap-2" aria-label="Recomendaciones de cobertura">
      <div className="flex items-center gap-2">
        <Sparkles size={18} className="text-[var(--color-accent-700)]" />
        <p className="font-medium text-[var(--color-text-primary)]">Mejores opciones para este turno</p>
      </div>
      {candidates.map((candidate) => (
        <label key={candidate.membershipId} className={`flex gap-3 rounded-[var(--radius-md)] border p-3 ${candidate.recommended ? "border-[var(--color-border)] cursor-pointer" : "border-[var(--color-ivory-300)] opacity-70"}`}>
          <input type="radio" name="coverage-candidate" className="mt-1 h-5 w-5 accent-[var(--color-navy-800)]" checked={selectedWorkerId === candidate.membershipId} disabled={!candidate.recommended} onChange={() => onSelect(candidate.membershipId)} />
          <span className="flex-1 min-w-0">
            <span className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-medium text-[var(--color-text-primary)]">{candidate.displayName ?? candidate.internalRole}</span>
              {candidate.rank === 1 ? <Badge tone="success">Mejor opción</Badge> : candidate.recommended ? <Badge tone="accent">Opción {candidate.rank}</Badge> : <Badge tone="warning">No disponible</Badge>}
            </span>
            <span className="block text-[var(--text-caption)] text-[var(--color-text-muted)]">{candidate.internalRole}</span>
            {candidate.reasons.slice(0, 3).map((reason) => <span key={reason} className="block text-[var(--text-caption)] text-[var(--color-text-secondary)]">• {reason}</span>)}
            {candidate.blockers.map((blocker) => <span key={blocker} className="block text-[var(--text-caption)] text-[var(--color-warning-700)]">• {blocker}</span>)}
          </span>
        </label>
      ))}
      <p className="text-[var(--text-caption)] text-[var(--color-text-muted)]">ETNARA recomienda; Administración conserva la decisión final y confirma la asignación.</p>
    </div>
  );
}
