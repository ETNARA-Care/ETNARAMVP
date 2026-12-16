import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { hasOrgFeature } from "@/auth/orgFeatures";
import { familyPhotos } from "@/features/activityPhotos/familyPhotos";
import { FamilyPhotoGrid } from "@/features/activityPhotos/FamilyPhotos";
import { useFamilyPhotoViewer } from "@/features/activityPhotos/useFamilyPhotoViewer";
import { useFamilyRefresh } from "@/features/activityPhotos/useFamilyRefresh";
import { PhotoReceiptCard } from "@/features/activityPhotos/PhotoReceiptCard";
import { usePhotoReceipt } from "@/features/activityPhotos/usePhotoReceipt";
import { ChevronRight, Clock3, MessageCircle, ShieldCheck } from "lucide-react";
import { Avatar, ErrorState, Skeleton } from "@/components/ui";
import { HomeHero } from "@/components/HomeHero";

const HERO_BLEED = "-mx-4 -mt-5 md:-mx-6 md:-mt-7 md:px-7";
import { useAuth } from "@/auth/AuthProvider";
import { isIndependentOrganization } from "@/features/practice/modality";
import { familyPendingCaregiverText, familyWriteText } from "@/features/practice/practiceText";
import { getToken } from "@/auth/token";
import { getFamilyTimeline, listMyCareRecipients, type FamilyRecipient, type FamilyTimelineItem } from "@/api/familyTimeline";
import { listFamilyShifts, type FamilyShiftSummary } from "@/api/familyShifts";
import { pickRecipient, useFamilyRecipient } from "@/features/family/familyRecipient";
import { buildDailySummary } from "@/features/family/dailySummary";
import { FamilyJourneyProgress } from "@/features/journey/FamilyJourneyProgress";
import { STATE_TEXT } from "@/features/journey/journeyText";

function isToday(iso: string) {
  const value = new Date(iso); const today = new Date();
  return value.toDateString() === today.toDateString();
}
function recipientName(recipient: FamilyRecipient | null) {
  if (!recipient) return "Tu familiar";
  return recipient.preferredName || `${recipient.firstName} ${recipient.lastName}`.trim();
}
function shiftStatus(shift?: FamilyShiftSummary) {
  if (!shift) return { tone: "neutral" as const, label: "Sin turno hoy" };
  // Gate 7: the derived journey state (declared departure, arrival, start, finish).
  const j = shift.journey;
  if (j && !["UNASSIGNED", "PENDING_ACCEPTANCE"].includes(j.state)) return { tone: "success" as const, label: STATE_TEXT[j.state] };
  if (shift.checkedOutAt || shift.status === "completed") return { tone: "neutral" as const, label: "Completado" };
  if (shift.checkedInAt || shift.status === "in_progress") return { tone: "success" as const, label: "En curso" };
  if (shift.caregiver) return { tone: "success" as const, label: "Próximo" };
  return { tone: "neutral" as const, label: "Por confirmar" };
}
function headline(label: string) {
  if (label === "En curso" || label === "Servicio iniciado") return "El cuidado está en curso";
  if (label === "En camino") return "El cuidador va en camino";
  if (label === "Llegada registrada") return "El cuidador llegó";
  if (label === "Servicio finalizado") return "El servicio de hoy terminó";
  if (label === "Cuidador asignado") return "Cuidador confirmado";
  if (label === "Sin turno hoy") return "Hoy no hay turno";
  if (label === "Por confirmar") return "Turno por confirmar";
  return label;
}
function time(iso: string) {
  return new Date(iso).toLocaleTimeString("es-PR", { hour: "numeric", minute: "2-digit" });
}

export function FamilyTodayPage() {
  const navigate = useNavigate();
  const { activeOrganization } = useAuth();
  const independent = isIndependentOrganization(activeOrganization);
  const { selectedKey } = useFamilyRecipient();
  const [recipient, setRecipient] = useState<FamilyRecipient | null>(null);
  const [shifts, setShifts] = useState<FamilyShiftSummary[] | null>(null);
  const [timeline, setTimeline] = useState<FamilyTimelineItem[]>([]);
  const [error, setError] = useState(false);
  // Fotos de actividades (E3): solo con ACTIVITY_PHOTOS; el backend decide cuáles (aprobadas y con consentimiento).
  const photosOn = hasOrgFeature(activeOrganization?.features, "ACTIVITY_PHOTOS");
  const { t: tp } = useTranslation("photos");

  const load = useCallback(async () => {
    const token = getToken(); if (!token) return;
    setError(false);
    try {
      const recipients = await listMyCareRecipients(token);
      const selected = pickRecipient(recipients, activeOrganization?.id, selectedKey);
      if (!selected) { setRecipient(null); setShifts([]); setTimeline([]); return; }
      const [shiftRows, timelineRows] = await Promise.all([
        listFamilyShifts(selected.organizationId, selected.recipientId, token),
        getFamilyTimeline(selected.organizationId, selected.recipientId, token),
      ]);
      setRecipient(selected); setShifts(shiftRows); setTimeline(timelineRows);
    } catch { setError(true); setShifts([]); setTimeline([]); }
  }, [activeOrganization, selectedKey]);

  // Cada 30 s (10 s con el visor abierto), nada con la app oculta y en seguida al volver.
  useFamilyRefresh(load);

  const shift = useMemo(() => shifts?.find(x => isToday(x.scheduledStart) && !x.checkedOutAt && x.status !== "cancelled")
    ?? shifts?.find(x => isToday(x.scheduledStart)), [shifts]);
  const entries = timeline.filter(x => isToday(x.occurredAt));
  // V3: autorización individual del familiar. Sin aceptar no se muestra ni se pide ninguna imagen.
  const photoReceipt = usePhotoReceipt(recipient?.organizationId, recipient?.recipientId, photosOn);
  const todayPhotos = useMemo(() => (photosOn && photoReceipt.accepted ? familyPhotos(timeline.filter(x => isToday(x.occurredAt))) : []), [photosOn, photoReceipt.accepted, timeline]);
  const photoViewer = useFamilyPhotoViewer(recipient?.organizationId, todayPhotos);
  const lastEntry = entries[0];
  const summary = buildDailySummary(entries);
  const caredFor = recipientName(recipient);
  const caregiver = shift?.caregiver;
  const status = shiftStatus(shift);

  if (shifts === null) return <div className="flex flex-col gap-5"><HomeHero bleed={HERO_BLEED} eyebrow="Tu espacio de cuidado" title={<span className="block h-10 w-40 rounded-lg bg-white/10" />} /><Skeleton className="h-40 bg-white!" /><Skeleton className="h-40" /></div>;
  if (error) return <div className="flex flex-col gap-5"><HomeHero bleed={HERO_BLEED} eyebrow="Tu espacio de cuidado" title="ETNARA Care" /><div className="rounded-[24px] bg-white p-4 shadow-sm"><ErrorState kind="server" onRetry={() => void load()} /></div></div>;

  return (
    <div className="etnara-stagger flex flex-col gap-5">
      <HomeHero bleed={HERO_BLEED} eyebrow="Tu espacio de cuidado" title={caredFor}>
        {lastEntry ? `Última actualización: ${lastEntry.title.toLowerCase()} a las ${time(lastEntry.occurredAt)}` : "Te mantendremos al día con su cuidado."}
      </HomeHero>

      <section className="overflow-hidden rounded-[24px] bg-[#102b57] p-5 text-white shadow-[0_18px_44px_rgba(15,24,48,.22)] ring-1 ring-white/20">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.16em] text-[#b8c9ad]">Hoy</p>
            <h2 className="mt-2 font-display text-2xl">{headline(status.label)}</h2>
          </div>
          {shift && <span className="shrink-0 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white">{status.label}</span>}
        </div>
        <div className="mt-5 flex items-center gap-3 rounded-2xl bg-white/8 p-3">
          {caregiver ? <Avatar name={caregiver.displayName} size={44} />
            : <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/12 text-[#b8c9ad]"><MessageCircle size={20} aria-hidden /></span>}
          <div className="min-w-0 flex-1">
            <p className="font-medium">{caregiver?.displayName ?? (shift ? familyPendingCaregiverText(independent) : "¿Tienes alguna pregunta?")}</p>
            {shift ? <p className="mt-0.5 text-xs text-white/70">{time(shift.scheduledStart)} – {time(shift.scheduledEnd)}</p>
              : <button type="button" onClick={() => navigate("/family/messages")} className="mt-0.5 inline-flex min-h-11 items-center text-left text-sm text-white/85 underline underline-offset-2">{familyWriteText(independent)}</button>}
          </div>
          {caregiver?.credentials?.length ? <ShieldCheck size={18} className="text-[#b8c9ad]" aria-label="Credenciales verificadas por la agencia" /> : null}
        </div>
        {shift?.journey && <FamilyJourneyProgress journey={shift.journey} />}
      </section>

      {summary.length > 0 && (
        <section className="rounded-[22px] border border-[#102b57]/10 bg-white p-4 shadow-[0_8px_28px_rgba(16,43,87,.05)]">
          <p className="text-xs font-semibold uppercase tracking-[.14em] text-[#55734e]">Resumen de hoy</p>
          <dl className="mt-2 divide-y divide-[#102b57]/8">
            {summary.map((line) => (
              <div key={line.label} className="flex gap-3 py-2.5">
                <dt className="w-24 shrink-0 text-sm text-[#5d6678]">{line.label}</dt>
                <dd className="min-w-0 flex-1 text-sm font-medium text-[#173154]">{line.text}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section className="rounded-[22px] border border-[#102b57]/10 bg-white p-4 shadow-[0_8px_28px_rgba(16,43,87,.05)]">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.14em] text-[#55734e]">Actividad reciente</p>
            <h2 className="mt-1 font-display text-xl text-[#102b57]">Lo que ha ocurrido hoy</h2>
          </div>
          <button type="button" onClick={() => navigate("/family/activity")} className="flex min-h-11 items-center text-sm font-medium text-[#486d48]">Ver todo <ChevronRight size={17} aria-hidden /></button>
        </div>
        {entries.length ? <div className="divide-y divide-[#102b57]/8">
          {entries.slice(0, 4).map((item) => (
            <button key={item.id} onClick={() => navigate("/family/activity")} className="flex w-full gap-3 py-3 text-left">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#eef3e9] text-[#55734e]"><Clock3 size={15}/></div>
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-3"><p className="font-medium text-[#173154]">{item.title}</p><span className="shrink-0 text-xs text-[#5d6678]">{time(item.occurredAt)}</span></div>
                <p className="mt-0.5 line-clamp-2 text-sm text-[#5d6678]">{item.summary}</p>
              </div>
            </button>
          ))}
        </div> : <div className="rounded-2xl bg-[#f8f5ee] p-4 text-sm text-[#5d6678]">Todavía no hay actualizaciones hoy.</div>}
      </section>

      {photosOn && recipient && (
        <section className="rounded-[22px] border border-[#102b57]/10 bg-white p-4 shadow-[0_8px_28px_rgba(16,43,87,.05)]" data-testid="family-today-photos">
          <div className="mb-3">
            <p className="text-xs font-semibold uppercase tracking-[.14em] text-[#55734e]">{tp("family.todayEyebrow")}</p>
            <h2 className="mt-1 font-display text-xl text-[#102b57]">{tp("family.todayTitle")}</h2>
          </div>
          {photoReceipt.accepted && (todayPhotos.length
            ? <FamilyPhotoGrid organizationId={recipient.organizationId} photos={todayPhotos} onOpen={photoViewer.open} />
            : <div className="rounded-2xl bg-[#f8f5ee] p-4 text-sm text-[#5d6678]" data-testid="family-photos-empty">{tp("family.noneToday")}</div>)}
          <div className={photoReceipt.accepted ? "mt-3" : ""}>
            <PhotoReceiptCard name={caredFor} receipt={photoReceipt.receipt} state={photoReceipt.state} decide={photoReceipt.decide} onChanged={() => void load()} />
          </div>
        </section>
      )}
      {photoViewer.viewer}

      <button onClick={() => navigate("/family/history")} className="flex w-full items-center justify-between rounded-[20px] border border-[#102b57]/10 bg-[#f1eee6] px-4 py-3 text-left">
        <div><p className="font-medium text-[#173154]">Próximos turnos</p><p className="text-sm text-[#5d6678]">Consulta el calendario de cuidado.</p></div>
        <ChevronRight size={20} className="text-[#55734e]"/>
      </button>
    </div>
  );
}
