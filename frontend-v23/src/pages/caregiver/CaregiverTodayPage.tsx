import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, ChevronRight, Clock3 } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { isIndependentOrganization } from "@/features/practice/modality";
import { getToken } from "@/auth/token";
import { listCareRecipients, listMyShifts, shiftRecipientName, type CareRecipient, type Shift } from "@/api/shifts";
import { OfflineReadyMark } from "@/features/caregiver/OfflineReady";
import { AppLockOffer } from "@/features/caregiver/AppLock";
import { prefetchUpcomingShifts } from "@/features/caregiver/prefetchShifts";
import { isConnectivityError } from "@/features/caregiver/careEventQueue";
import { listMyCoverageOffers, type MyCoverageOffer } from "@/api/coverageOffers";
import { Card, EmptyState, ErrorState, Skeleton } from "@/components/ui";

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
function windowLabel(shift: Shift) {
  const start = new Date(shift.scheduled_start);
  const end = new Date(shift.scheduled_end);
  return `${start.toLocaleTimeString("es-PR", { hour: "numeric", minute: "2-digit" })} – ${end.toLocaleTimeString("es-PR", { hour: "numeric", minute: "2-digit" })}`;
}
function greeting(date: Date) {
  const hour = date.getHours();
  return hour < 12 ? "Buenos días" : hour < 18 ? "Buenas tardes" : "Buenas noches";
}
function shiftLabel(shift: Shift) {
  if (shift.assignment_response_status === "pending") return "Por confirmar";
  if (shift.status === "in_progress") return "En progreso";
  if (shift.status === "completed") return "Completado";
  if (shift.status === "cancelled") return "Cancelado";
  return "Programado";
}

export function CaregiverTodayPage() {
  const { activeOrganization, activeWorkerProfile, user } = useAuth();
  const [shifts, setShifts] = useState<Shift[] | null>(null);
  const [recipients, setRecipients] = useState<CareRecipient[]>([]);
  const [offers, setOffers] = useState<MyCoverageOffer[]>([]);
  // "offline": sin señal y nada recordado en memoria; se recarga sola al volver la señal.
  const [error, setError] = useState<false | "offline" | "server">(false);
  const organizationId = activeOrganization?.id;
  const now = new Date();
  const firstName = (activeWorkerProfile?.displayName ?? user?.email ?? "Cuidador/a").split(/[ @]/)[0];

  const load = useCallback(async () => {
    const token = getToken();
    if (!organizationId || !token) return;
    setError(false);
    try {
      const [shiftRows, recipientRows] = await Promise.all([
        listMyShifts(organizationId, token),
        listCareRecipients(organizationId, token),
      ]);
      setShifts(shiftRows);
      prefetchUpcomingShifts(organizationId, shiftRows, token);
      setRecipients(recipientRows);
    } catch (loadError) {
      setError(isConnectivityError(loadError) ? "offline" : "server");
      setShifts([]);
    }
    // Open shift offers are secondary: a failure here must not hide the caregiver's own shifts.
    try {
      // 160 (PR B): sin ofertas de cobertura en «Mi práctica» (no hay agencia que las publique).
      setOffers(isIndependentOrganization(activeOrganization) ? [] : await listMyCoverageOffers(organizationId, token));
    } catch {
      setOffers([]);
    }
  }, [organizationId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (error !== "offline") return;
    const onOnline = () => void load();
    window.addEventListener("online", onOnline);
    const timer = window.setInterval(() => void load(), 20_000);
    return () => { window.removeEventListener("online", onOnline); window.clearInterval(timer); };
  }, [error, load]);

  const recipientById = useMemo(() => Object.fromEntries(recipients.map((item) => [item.id, item])), [recipients]);
  const ordered = useMemo(() => [...(shifts ?? [])].sort((a, b) => new Date(a.scheduled_start).getTime() - new Date(b.scheduled_start).getTime()), [shifts]);
  const today = ordered.filter((shift) => sameDay(new Date(shift.scheduled_start), now) && shift.status !== "cancelled");
  const main = today.find((shift) => shift.status === "in_progress") ?? today.find((shift) => shift.status !== "completed") ?? today[0];
  const upcoming = ordered.filter((shift) => new Date(shift.scheduled_start) > now && !sameDay(new Date(shift.scheduled_start), now) && shift.status !== "cancelled").slice(0, 2);
  const pendingOffers = offers.filter((offer) => offer.responseStatus === "pending").length;

  // Solo la primera letra en mayúscula: «Viernes, 4 de diciembre» (no «4 De Diciembre»).
  const dateLabel = now.toLocaleDateString("es-PR", { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase());
  // 8-dic: saludo sobre el azul de la marca; la primera tarjeta sube sobre la franja.
  // Resumen con lo que ya se muestra abajo; mientras carga o si falla no se afirma nada.
  const startLabel = main ? new Date(main.scheduled_start).toLocaleTimeString("es-PR", { hour: "numeric", minute: "2-digit" }) : "";
  const summary = shifts === null || error ? null
    : !main ? "Hoy no tienes turno"
    : main.assignment_response_status === "pending" ? `Tienes un turno por confirmar · ${startLabel}`
    : main.status === "in_progress" ? "Tu turno está en progreso"
    : main.status === "completed" ? "Turno de hoy completado"
    : `${today.length === 1 ? "Tienes 1 turno hoy" : `Tienes ${today.length} turnos hoy`} · ${startLabel}`;
  const hero = <header data-home-hero className="etnara-home-hero -mx-4 -mt-5 -mb-20 px-5 pb-28 pt-5 sm:-mx-6 sm:px-7">
    <p className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-[#B9CDB3]">{dateLabel}</p>
    <h1 className="mt-2 font-[var(--font-display)] text-[2.375rem] leading-[1.08] text-white">{greeting(now)},<br />{firstName}</h1>
    {summary && <p data-home-summary className="mt-3 flex items-center gap-2 text-[0.9375rem] text-white/80"><span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-[#9CC0A2]" />{summary}</p>}
  </header>;

  if (shifts === null) return <div className="flex flex-col gap-5">{hero}<Skeleton className="h-36 bg-white!" /><Skeleton className="h-28" /></div>;
  if (error) return <div className="flex flex-col gap-5">{hero}<Card className="bg-white"><ErrorState kind={error} onRetry={() => void load()} /></Card></div>;

  return <div className="etnara-stagger flex flex-col gap-5">
    {hero}

    {main ? <Link to={`/caregiver/shifts/${main.id}`} className="block">
      <Card className={`overflow-hidden border-0 p-0! shadow-[0_18px_44px_rgba(15,24,48,.18)]! ${main.status === "in_progress" ? "bg-[var(--color-navy-900)]! text-white ring-1 ring-white/20" : "bg-white"}`}>
        <div className="p-5">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className={`text-xs font-semibold uppercase tracking-[0.12em] ${main.status === "in_progress" ? "text-white/65" : "text-[var(--color-text-muted)]"}`}>Turno de hoy</p>
              <h2 className={`mt-1 text-lg font-semibold leading-snug ${main.status === "in_progress" ? "text-white" : "text-[var(--color-navy-900)]"}`}>{shiftRecipientName(main, recipientById[main.care_recipient_id ?? ""])}</h2>
            </div>
            <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${main.assignment_response_status === "pending" ? "bg-amber-100 text-amber-800" : main.status === "in_progress" ? "bg-white/15 text-white" : "bg-[var(--color-success-100)] text-[var(--color-navy-900)]"}`}>{shiftLabel(main)}</span>
          </div>
          <div className={`flex items-center justify-between border-t pt-3 ${main.status === "in_progress" ? "border-white/15" : "border-[var(--color-border)]"}`}>
            <div><p className={`text-xs ${main.status === "in_progress" ? "text-white/60" : "text-[var(--color-text-muted)]"}`}>Horario</p><p className="mt-1 text-[1.375rem] font-semibold leading-tight tracking-[-0.01em]">{windowLabel(main)}</p><div className="mt-1.5"><OfflineReadyMark shiftId={main.id} onDark={main.status === "in_progress"} /></div></div>
            <ChevronRight size={21} aria-hidden />
          </div>
        </div>
      </Card>
    </Link> : <Card className="bg-white"><EmptyState title="No tienes turno hoy" description="Tu próximo turno aparecerá aquí cuando esté programado." /></Card>}

    <AppLockOffer />

    {pendingOffers > 0 && <Link to="/caregiver/shifts" className="block">
      <Card className="flex items-center gap-3 border-[var(--color-accent-700)]/30 bg-white p-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--color-success-100)] text-[var(--color-navy-900)]"><Clock3 size={20} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-[var(--color-navy-900)]">{pendingOffers === 1 ? "1 turno disponible" : `${pendingOffers} turnos disponibles`}</p>
          <p className="text-sm text-[var(--color-text-secondary)]">La agencia busca quién pueda cubrir. Responde si estás disponible.</p>
        </div>
        <ChevronRight size={18} className="text-[var(--color-text-muted)]" aria-hidden />
      </Card>
    </Link>}

    {upcoming.length > 0 && <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold text-[var(--color-navy-900)]">Próximos turnos</h2>
        <Link to="/caregiver/shifts" className="text-sm font-medium text-[var(--color-accent-700)]">Ver todos</Link>
      </div>
      <Card className="divide-y divide-[var(--color-border)] p-0!">
        {upcoming.map((shift) => <Link key={shift.id} to={`/caregiver/shifts/${shift.id}`} className="flex items-center gap-3 p-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--color-ivory-100)] text-[var(--color-navy-900)]"><CalendarDays size={19}/></span>
          <div className="min-w-0 flex-1"><p className="truncate font-medium text-[var(--color-text-primary)]">{shiftRecipientName(shift, recipientById[shift.care_recipient_id ?? ""])}</p><p className="text-sm text-[var(--color-text-secondary)]">{new Date(shift.scheduled_start).toLocaleDateString("es-PR", { weekday: "short", day: "numeric", month: "short" })} · {windowLabel(shift)}</p></div>
          <ChevronRight size={18} className="text-[var(--color-text-muted)]"/>
        </Link>)}
      </Card>
    </section>}
  </div>;
}
