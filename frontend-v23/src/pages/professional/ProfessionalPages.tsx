import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, Outlet, useNavigate } from "react-router-dom";
import {
  ArrowLeft, Briefcase, CalendarClock, ChevronRight, Download, Home, LogOut, MapPin, Plus, ShieldCheck, Sparkles, Trash2, UserRound, Wallet,
} from "lucide-react";
import { Button, Input, Select, Textarea, useToast } from "@/components/ui";
import { useAuth } from "@/auth/AuthProvider";
import { PortalBottomNav } from "@/layouts/PortalBottomNav";
import { resolveExperienceRoute } from "@/auth/roles";
import { getToken } from "@/auth/token";
import {
  AVAILABILITY_PERIODS, CARE_SETTINGS, EMPLOYMENT_TYPES, EXPERIENCE_BANDS, HEADLINE_ROLES, LANGUAGES, MAX_AVAILABILITY_SLOTS,
  MAX_EXPERIENCE, MAX_MUNICIPALITIES, SETTING_TYPES, createExperience, createProfileFromAccount, deleteExperience, exportMyData,
  getExistingLegalVersions, getPreferences, legalReady, getProfile, getProfileStatus, listExperience, professionalErrorMessage, profileProgress,
  toPreferencesUpdate, updatePreferences, updateProfile,
  type ExperienceEntry, type LegalVersions, type Preferences, type ProfessionalProfile, type ProfileStatus,
} from "@/api/professionalProfile";
import { PUERTO_RICO_MUNICIPALITIES } from "@/features/smartmatch/municipalities";
import {
  AvailabilityGrid, ChipGroup, MunicipalityPicker, PrivacyNote, ProfessionalCard, ProgressBar, Switch,
} from "@/features/professional/ProfessionalUi";
import { LegalAcceptText } from "@/features/professional/LegalLinks";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import { ProfilePhotoEditor } from "@/features/profilePhoto/ProfilePhotoEditor";

/**
 * ETNARA Perfil Profesional · portal propio del cuidador (backend 190 y 194). Independiente de cualquier organización:
 * lo usa quien se registró sin invitación y también quien ya trabaja con una agencia u hogar. Todo es privado.
 * Rutas: /profesional (Inicio), /profesional/perfil, /experiencia, /municipios, /disponibilidad, /preferencias,
 * /privacidad y /crear (alta desde una cuenta existente, interruptor CAREGIVER_PROFILE_EXISTING).
 */

interface ProfessionalData {
  status: ProfileStatus | null;
  profile: ProfessionalProfile | null;
  prefs: Preferences | null;
  experience: ExperienceEntry[];
  loading: boolean;
  failed: boolean;
  reload: () => Promise<void>;
  setProfile: (p: ProfessionalProfile) => void;
  setPrefs: (p: Preferences) => void;
  setExperience: (e: ExperienceEntry[]) => void;
}
const ProfessionalContext = createContext<ProfessionalData | null>(null);
export function useProfessional() {
  const ctx = useContext(ProfessionalContext);
  if (!ctx) throw new Error("useProfessional fuera de ProfessionalLayout");
  return ctx;
}
const tokenOrThrow = () => { const t = getToken(); if (!t) throw { status: 401 }; return t; };

function Spinner() {
  return <div className="flex min-h-[40vh] items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--color-navy-800)] border-t-transparent" role="status" aria-label="Cargando" /></div>;
}

const TABS = [
  { to: "/profesional", end: true, label: "Inicio", icon: Home },
  // N2 · ETNARA Network (backend 198): «Ofertas de trabajo». Con SHIFT_BOARD apagado muestra «Muy pronto».
  { to: "/profesional/ofertas", label: "Ofertas", icon: Briefcase },
  { to: "/profesional/perfil", label: "Perfil", icon: UserRound },
  // PR 5: cartera de credenciales (backend 191–193). Con CAREGIVER_WALLET apagado la pestaña muestra «Muy pronto».
  { to: "/profesional/cartera", label: "Cartera", icon: Wallet },
  { to: "/profesional/privacidad", label: "Privacidad", icon: ShieldCheck },
] as const;

/** Layout del portal profesional: carga el estado y los datos una vez; pestañas abajo en el teléfono. */
export function ProfessionalLayout() {
  const { roles, isPlatformAdmin, organizations, logout } = useAuth();
  const [status, setStatus] = useState<ProfileStatus | null>(null);
  const [profile, setProfile] = useState<ProfessionalProfile | null>(null);
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [experience, setExperience] = useState<ExperienceEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const backTo = organizations.length > 0 ? resolveExperienceRoute(roles, isPlatformAdmin) : null;

  const reload = useCallback(async () => {
    setFailed(false);
    try {
      const token = tokenOrThrow();
      const s = await getProfileStatus(token);
      setStatus(s);
      if (s.hasProfile) {
        const [p, pr, ex] = await Promise.all([getProfile(token), getPreferences(token), listExperience(token)]);
        setProfile(p); setPrefs(pr); setExperience(ex.items);
      }
    } catch { setFailed(true); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const value: ProfessionalData = { status, profile, prefs, experience, loading, failed, reload, setProfile, setPrefs, setExperience };
  return (
    <ProfessionalContext.Provider value={value}>
      <div className="min-h-dvh bg-[var(--color-bg)] pb-[calc(104px+env(safe-area-inset-bottom))]" data-portal="profesional">
        {/* N2: por encima de la barra inferior para que el panel de avisos (dentro de la cabecera) no quede debajo en horizontal. */}
        <header className="sticky top-0 z-[calc(var(--z-nav)+1)] bg-[var(--color-navy-950)] px-5 pb-3 pt-[max(env(safe-area-inset-top),0.75rem)] text-white">
          <div className="mx-auto flex max-w-[560px] items-center justify-between gap-3">
            <div>
              <p className="font-display text-lg leading-tight">ETNARA <span className="text-[var(--color-ivory-200)]">Care</span></p>
              <p className="text-[length:var(--text-caption)] text-white/70">Perfil Profesional</p>
            </div>
            <div className="flex items-center gap-1">
              {status?.hasProfile && <NotificationBell onDark />}
              {backTo && <Link to={backTo} className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] px-3 text-[length:var(--text-small)] text-white/85 hover:bg-white/10">Mi portal</Link>}
              <button type="button" onClick={() => void logout()} aria-label="Cerrar sesión" className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-sm)] text-white/85 hover:bg-white/10"><LogOut size={18} aria-hidden /></button>
            </div>
          </div>
        </header>
        <main className="mx-auto flex max-w-[560px] flex-col gap-4 px-4 pt-5">
          {loading ? <Spinner /> : failed ? (
            <ProfessionalCard title="No pudimos cargar tu perfil">
              <Button onClick={() => { setLoading(true); void reload(); }}>Intentar de nuevo</Button>
            </ProfessionalCard>
          ) : <Outlet />}
        </main>
        {status?.hasProfile && <PortalBottomNav tabs={[...TABS]} />}
      </div>
    </ProfessionalContext.Provider>
  );
}

/** Redirige a /crear o explica por qué no hay perfil (nunca muestra pantallas vacías). */
export function RequireProfile({ children }: { children: ReactNode }) {
  const { status } = useProfessional();
  const { roles, isPlatformAdmin, organizations, logout } = useAuth();
  if (status?.hasProfile) return <>{children}</>;
  if (status?.canCreateFromAccount) return <Navigate to="/profesional/crear" replace />;
  const backTo = organizations.length > 0 ? resolveExperienceRoute(roles, isPlatformAdmin) : null;
  return (
    <ProfessionalCard title="Aún no tienes perfil profesional" description={status?.isCaregiver ? "Muy pronto podrás crearlo desde tu cuenta." : "El perfil profesional es para cuentas de cuidador."}>
      {backTo ? <Link to={backTo}><Button fullWidth>Volver a mi portal</Button></Link> : <Button fullWidth variant="secondary" onClick={() => void logout()}>Cerrar sesión</Button>}
    </ProfessionalCard>
  );
}

function SubpageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div>
      <Link to="/profesional/perfil" className="inline-flex min-h-11 items-center gap-1.5 text-[length:var(--text-small)] text-[var(--color-text-secondary)]"><ArrowLeft size={16} aria-hidden /> Perfil</Link>
      <h1 className="font-display text-[length:var(--text-h2)] leading-tight text-[var(--color-text-primary)]">{title}</h1>
      {description && <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{description}</p>}
    </div>
  );
}

/** /profesional — Inicio: saludo, avance y próximos pasos. */
export function ProfessionalHomePage() {
  const { profile, prefs, experience } = useProfessional();
  const progress = profileProgress(profile, prefs, experience.length);
  const firstName = (profile?.displayName ?? "").split(" ")[0];
  const links: Record<string, string> = { basic: "/profesional/perfil/datos", municipalities: "/profesional/perfil/municipios", experience: "/profesional/perfil/experiencia", availability: "/profesional/perfil/disponibilidad", preferences: "/profesional/perfil/preferencias" };
  return (
    <RequireProfile>
      <div>
        <h1 className="font-display text-[length:var(--text-h1)] leading-tight text-[var(--color-text-primary)]">Hola{firstName ? `, ${firstName}` : ""}</h1>
        <p className="text-[var(--color-text-secondary)]">Tu perfil profesional</p>
      </div>
      <ProfessionalCard>
        <ProgressBar percent={progress.percent} label={`Perfil ${progress.percent} % completo`} />
        <ul className="mt-4 flex flex-col">
          {progress.steps.map((s) => (
            <li key={s.key}>
              <Link to={links[s.key]} className="flex min-h-12 items-center gap-3 border-t border-[var(--color-border)] first:border-t-0">
                <span aria-hidden className={`h-5 w-5 rounded-full border-2 ${s.done ? "border-[var(--color-success-700)] bg-[var(--color-success-700)]" : "border-[var(--color-slate-400)]"}`} />
                <span className="flex-1 text-[var(--color-text-primary)]">{s.label}<span className="sr-only">{s.done ? ", completo" : ", pendiente"}</span></span>
                <ChevronRight size={18} aria-hidden className="text-[var(--color-text-muted)]" />
              </Link>
            </li>
          ))}
        </ul>
      </ProfessionalCard>
      <div className="grid gap-3">
        <Link to="/profesional/cartera" className="flex min-h-[64px] items-center gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <Wallet size={22} aria-hidden className="text-[var(--color-navy-700)]" />
          <div className="flex-1"><p className="font-medium text-[var(--color-text-primary)]">Cartera de credenciales</p><p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Tus certificaciones, privadas y al día</p></div>
          <ChevronRight size={18} aria-hidden className="text-[var(--color-text-muted)]" />
        </Link>
        {/* N2 · ETNARA Network: entrada a «Ofertas de trabajo» (sin pedir nada al servidor; la pestaña decide «Muy pronto»). */}
        <Link to="/profesional/ofertas" className="flex min-h-[64px] items-center gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4" data-testid="home-offers-link">
          <Briefcase size={22} aria-hidden className="text-[var(--color-navy-700)]" />
          <div className="flex-1"><p className="font-medium text-[var(--color-text-primary)]">Ofertas de trabajo</p><p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Turnos de organizaciones de cuidado</p></div>
          <ChevronRight size={18} aria-hidden className="text-[var(--color-text-muted)]" />
        </Link>
      </div>
      <PrivacyNote />
    </RequireProfile>
  );
}

/** /profesional/perfil — índice de secciones del perfil. */
export function ProfessionalProfilePage() {
  const { profile, prefs, experience } = useProfessional();
  const items = [
    { to: "/profesional/perfil/datos", icon: UserRound, title: "Datos y presentación", text: profile?.headlineRole ?? "Puesto, experiencia, idiomas" },
    { to: "/profesional/perfil/experiencia", icon: Briefcase, title: "Experiencia", text: `${experience.length} ${experience.length === 1 ? "experiencia" : "experiencias"}` },
    { to: "/profesional/perfil/municipios", icon: MapPin, title: "Municipios", text: `${prefs?.preferredMunicipalities.length ?? 0} de ${MAX_MUNICIPALITIES}` },
    { to: "/profesional/perfil/disponibilidad", icon: CalendarClock, title: "Disponibilidad", text: `${prefs?.availability.length ?? 0} franjas` },
    { to: "/profesional/perfil/preferencias", icon: Sparkles, title: "Preferencias de trabajo", text: prefs?.openToOpportunities ? "Abierta a oportunidades" : "Entorno, empleo y turnos" },
  ];
  return (
    <RequireProfile>
      <h1 className="font-display text-[length:var(--text-h1)] leading-tight text-[var(--color-text-primary)]">Perfil</h1>
      <ProfilePhotoEditor name={profile?.displayName ?? "Mi perfil"} />
      <ul className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)]">
        {items.map(({ to, icon: Icon, title, text }) => (
          <li key={to} className="border-t border-[var(--color-border)] first:border-t-0">
            <Link to={to} className="flex min-h-[64px] items-center gap-3 px-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-ivory-100)] text-[var(--color-navy-800)]"><Icon size={20} aria-hidden /></span>
              <span className="flex-1"><span className="block font-medium text-[var(--color-text-primary)]">{title}</span><span className="block text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{text}</span></span>
              <ChevronRight size={18} aria-hidden className="text-[var(--color-text-muted)]" />
            </Link>
          </li>
        ))}
      </ul>
      <PrivacyNote />
    </RequireProfile>
  );
}

/** /profesional/perfil/datos — nombre, municipio, puesto, años, idiomas, presentación y teléfono privado (P4). */
export function ProfessionalDetailsPage() {
  const { profile, setProfile } = useProfessional();
  const { show } = useToast();
  const [form, setForm] = useState(() => ({
    displayName: profile?.displayName ?? "", residenceMunicipality: profile?.residenceMunicipality ?? "", headlineRole: profile?.headlineRole ?? "",
    experienceBand: profile?.experienceBand ?? "", languages: profile?.languages ?? [], bio: profile?.bio ?? "", contactPhone: profile?.contactPhone ?? "",
  }));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true); setProblem(null);
    try {
      const p = await updateProfile(tokenOrThrow(), {
        displayName: form.displayName.trim(), residenceMunicipality: form.residenceMunicipality, headlineRole: form.headlineRole || null,
        experienceBand: form.experienceBand || null, languages: form.languages, bio: form.bio.trim() || null, contactPhone: form.contactPhone.trim() || null,
      });
      setProfile(p); show("Guardado", "success");
    } catch (e) { setProblem(professionalErrorMessage(e)); } finally { setSaving(false); }
  }
  return (
    <RequireProfile>
      <SubpageHeader title="Datos y presentación" />
      <form onSubmit={save} className="flex flex-col gap-4">
        <ProfessionalCard className="flex flex-col gap-4">
          <div className="flex flex-col gap-4">
            <Input label="Nombre y apellidos" required maxLength={80} value={form.displayName} onChange={(e) => set("displayName", e.target.value)} />
            <Select label="Municipio de residencia" required value={form.residenceMunicipality} onChange={(e) => set("residenceMunicipality", e.target.value)}>
              {PUERTO_RICO_MUNICIPALITIES.map((m) => <option key={m} value={m}>{m}</option>)}
            </Select>
            <Select label="Puesto" value={form.headlineRole} onChange={(e) => set("headlineRole", e.target.value)}>
              <option value="">Elige uno</option>{HEADLINE_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </Select>
            <Select label="Años de experiencia" value={form.experienceBand} onChange={(e) => set("experienceBand", e.target.value)}>
              <option value="">Elige uno</option>{EXPERIENCE_BANDS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
            </Select>
            <ChipGroup legend="Idiomas" options={LANGUAGES} value={form.languages} onChange={(v) => set("languages", v)} />
            <Textarea label="Presentación" maxLength={280} value={form.bio} onChange={(e) => set("bio", e.target.value)} hint={`${form.bio.length}/280 · sin teléfonos, correos ni datos de pacientes`} />
          </div>
        </ProfessionalCard>
        <ProfessionalCard title="Teléfono de contacto" description="Opcional. Solo tú lo ves; no sirve para entrar.">
          <Input label="Teléfono" type="tel" inputMode="tel" autoComplete="tel" maxLength={24} value={form.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} placeholder="(787) 555-0101" />
        </ProfessionalCard>
        {problem && <p role="alert" className="text-[length:var(--text-small)] text-[var(--color-danger-700)]">{problem}</p>}
        <Button type="submit" size="lg" fullWidth loading={saving}>Guardar</Button>
      </form>
    </RequireProfile>
  );
}

/** /profesional/perfil/experiencia — hasta 20 experiencias autodeclaradas. */
export function ProfessionalExperiencePage() {
  const { experience, setExperience } = useProfessional();
  const { show } = useToast();
  const year = new Date().getFullYear();
  const empty = { settingType: "HOGAR_ENVEJECIENTES", roleLabel: "", placeName: "", startYear: String(year - 1), endYear: "" };
  const [form, setForm] = useState(empty);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const label = (v: string) => SETTING_TYPES.find((s) => s.value === v)?.label ?? v;
  async function add(event: FormEvent) {
    event.preventDefault();
    setSaving(true); setProblem(null);
    try {
      const created = await createExperience(tokenOrThrow(), { settingType: form.settingType, roleLabel: form.roleLabel.trim(), placeName: form.placeName.trim() || null, startYear: Number(form.startYear), endYear: form.endYear ? Number(form.endYear) : null });
      setExperience([created, ...experience]); setForm(empty); setAdding(false); show("Experiencia añadida", "success");
    } catch (e) { setProblem(professionalErrorMessage(e)); } finally { setSaving(false); }
  }
  async function remove(id: string) {
    try { await deleteExperience(tokenOrThrow(), id); setExperience(experience.filter((x) => x.id !== id)); }
    catch (e) { show(professionalErrorMessage(e), "danger"); }
  }
  return (
    <RequireProfile>
      <SubpageHeader title="Experiencia" description="Autodeclarada: tú la escribes. No es una verificación." />
      {experience.length === 0 && !adding && <ProfessionalCard><p className="text-[var(--color-text-secondary)]">Aún no añadiste experiencias.</p></ProfessionalCard>}
      <ul className="flex flex-col gap-3">
        {experience.map((x) => (
          <li key={x.id} className="flex items-start gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <div className="flex-1">
              <p className="font-medium text-[var(--color-text-primary)]">{x.roleLabel}</p>
              <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">{label(x.settingType)}{x.placeName ? ` · ${x.placeName}` : ""}</p>
              <p className="text-[length:var(--text-caption)] text-[var(--color-text-muted)]">{x.startYear} – {x.endYear ?? "actualidad"}</p>
            </div>
            <button type="button" onClick={() => void remove(x.id)} aria-label={`Borrar ${x.roleLabel}`} className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-danger-700)] hover:bg-[var(--color-danger-100)]"><Trash2 size={18} aria-hidden /></button>
          </li>
        ))}
      </ul>
      {adding ? (
        <form onSubmit={add} className="flex flex-col gap-4">
          <ProfessionalCard title="Nueva experiencia">
            <div className="flex flex-col gap-4">
              <Select label="Tipo de lugar" value={form.settingType} onChange={(e) => setForm({ ...form, settingType: e.target.value })}>
                {SETTING_TYPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </Select>
              <Input label="Puesto" required maxLength={60} value={form.roleLabel} onChange={(e) => setForm({ ...form, roleLabel: e.target.value })} />
              <Input label="Lugar (opcional)" maxLength={80} value={form.placeName} onChange={(e) => setForm({ ...form, placeName: e.target.value })} />
              <div className="grid grid-cols-2 gap-3">
                <Input label="Desde" type="number" inputMode="numeric" min={1960} max={year} required value={form.startYear} onChange={(e) => setForm({ ...form, startYear: e.target.value })} />
                <Input label="Hasta" type="number" inputMode="numeric" min={1960} max={year} value={form.endYear} onChange={(e) => setForm({ ...form, endYear: e.target.value })} hint="Vacío = actualidad" />
              </div>
            </div>
          </ProfessionalCard>
          {problem && <p role="alert" className="text-[length:var(--text-small)] text-[var(--color-danger-700)]">{problem}</p>}
          <div className="grid grid-cols-2 gap-3"><Button type="button" variant="secondary" size="lg" onClick={() => setAdding(false)}>Cancelar</Button><Button type="submit" size="lg" loading={saving}>Añadir</Button></div>
        </form>
      ) : experience.length < MAX_EXPERIENCE && <Button size="lg" variant="secondary" fullWidth icon={<Plus size={18} aria-hidden />} onClick={() => setAdding(true)}>Añadir experiencia</Button>}
    </RequireProfile>
  );
}

/** Guarda solo una parte de las preferencias, conservando el resto tal como está en el servidor. */
function usePreferencesSaver() {
  const { prefs, setPrefs } = useProfessional();
  const { show } = useToast();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const save = async (patch: Partial<Preferences>) => {
    if (!prefs) return;
    setSaving(true); setProblem(null);
    try { setPrefs(await updatePreferences(tokenOrThrow(), toPreferencesUpdate({ ...prefs, ...patch }))); show("Guardado", "success"); }
    catch (e) { setProblem(professionalErrorMessage(e)); } finally { setSaving(false); }
  };
  return { prefs, save, saving, problem };
}

/** /profesional/perfil/municipios — hasta 10 municipios donde desea trabajar. */
export function ProfessionalMunicipalitiesPage() {
  const { profile } = useProfessional();
  const { prefs, save, saving, problem } = usePreferencesSaver();
  const [value, setValue] = useState<string[]>(prefs?.preferredMunicipalities ?? []);
  return (
    <RequireProfile>
      <SubpageHeader title="¿Dónde quieres trabajar?" description={profile ? `Vives en ${profile.residenceMunicipality}. Elige hasta ${MAX_MUNICIPALITIES} municipios.` : undefined} />
      <ProfessionalCard><MunicipalityPicker value={value} onChange={setValue} max={MAX_MUNICIPALITIES} /></ProfessionalCard>
      {problem && <p role="alert" className="text-[length:var(--text-small)] text-[var(--color-danger-700)]">{problem}</p>}
      <Button size="lg" fullWidth loading={saving} onClick={() => void save({ preferredMunicipalities: value })}>Guardar</Button>
      <PrivacyNote />
    </RequireProfile>
  );
}

/** /profesional/perfil/disponibilidad — rejilla semanal (hasta 14 franjas). */
export function ProfessionalAvailabilityPage() {
  const { prefs, save, saving, problem } = usePreferencesSaver();
  const [value, setValue] = useState(prefs?.availability ?? []);
  return (
    <RequireProfile>
      <SubpageHeader title="Tu disponibilidad" description="Toca las franjas en que puedes trabajar." />
      <ProfessionalCard><AvailabilityGrid value={value} onChange={setValue} max={MAX_AVAILABILITY_SLOTS} /></ProfessionalCard>
      {problem && <p role="alert" className="text-[length:var(--text-small)] text-[var(--color-danger-700)]">{problem}</p>}
      <Button size="lg" fullWidth loading={saving} onClick={() => void save({ availability: value })}>Guardar</Button>
      <PrivacyNote />
    </RequireProfile>
  );
}

/** /profesional/perfil/preferencias — P3: entornos, empleo, disponibilidad, emergencias y oportunidades. */
export function ProfessionalPreferencesPage() {
  const { prefs, save, saving, problem } = usePreferencesSaver();
  const [form, setForm] = useState(() => ({
    careSettings: prefs?.careSettings ?? [], employmentTypes: prefs?.employmentTypes ?? [], availabilityPeriods: prefs?.availabilityPeriods ?? [],
    emergencyShifts: prefs?.emergencyShifts ?? false, openToOpportunities: prefs?.openToOpportunities ?? false,
  }));
  return (
    <RequireProfile>
      <SubpageHeader title="Preferencias de trabajo" description="Te ayudan a encontrar oportunidades más adelante. No cambian tu elegibilidad en ninguna organización." />
      <ProfessionalCard className="flex flex-col gap-6">
        <div className="flex flex-col gap-6">
          <ChipGroup legend="Dónde prefieres trabajar" options={CARE_SETTINGS} value={form.careSettings} onChange={(v) => setForm({ ...form, careSettings: v })} />
          <ChipGroup legend="Tipo de empleo" options={EMPLOYMENT_TYPES} value={form.employmentTypes} onChange={(v) => setForm({ ...form, employmentTypes: v })} />
          <ChipGroup legend="Disponibilidad" options={AVAILABILITY_PERIODS} value={form.availabilityPeriods} onChange={(v) => setForm({ ...form, availabilityPeriods: v })} />
        </div>
      </ProfessionalCard>
      <ProfessionalCard className="flex flex-col gap-2">
        <div className="flex flex-col gap-3">
          <Switch label="Turnos de emergencia" description="Puedo cubrir turnos con poco aviso." checked={form.emergencyShifts} onChange={(v) => setForm({ ...form, emergencyShifts: v })} />
          <Switch label="Disponible para nuevas oportunidades" description="Me interesa recibir ofertas cuando estén disponibles." checked={form.openToOpportunities} onChange={(v) => setForm({ ...form, openToOpportunities: v })} />
        </div>
      </ProfessionalCard>
      {problem && <p role="alert" className="text-[length:var(--text-small)] text-[var(--color-danger-700)]">{problem}</p>}
      <Button size="lg" fullWidth loading={saving} onClick={() => void save(form)}>Guardar</Button>
      <PrivacyNote />
    </RequireProfile>
  );
}

/** /profesional/privacidad — versiones aceptadas, novedades, exportar mis datos (P5). */
export function ProfessionalPrivacyPage() {
  const { profile } = useProfessional();
  const { prefs, save, saving, problem } = usePreferencesSaver();
  const { show } = useToast();
  const [exporting, setExporting] = useState(false);
  async function download() {
    setExporting(true);
    try {
      const blob = await exportMyData(tokenOrThrow());
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement("a"), { href: url, download: "etnara-mis-datos.json" });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { show(professionalErrorMessage(e), "danger"); }
    finally { setExporting(false); }
  }
  return (
    <RequireProfile>
      <h1 className="font-display text-[length:var(--text-h1)] leading-tight text-[var(--color-text-primary)]">Privacidad</h1>
      <ProfessionalCard title="Tus datos son tuyos" description="Ninguna agencia, hogar ni ETNARA publica tu perfil, tu teléfono ni tus credenciales.">
        <dl className="grid gap-2 text-[length:var(--text-small)]">
          <div className="flex justify-between gap-3"><dt className="text-[var(--color-text-secondary)]">Términos aceptados</dt><dd className="text-[var(--color-text-primary)]">{profile?.termsVersion}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[var(--color-text-secondary)]">Privacidad aceptada</dt><dd className="text-[var(--color-text-primary)]">{profile?.privacyVersion}</dd></div>
        </dl>
      </ProfessionalCard>
      <ProfessionalCard title="Novedades por correo" description="Opcional. Puedes retirarlas cuando quieras.">
        <Switch label="Recibir novedades de ETNARA" checked={prefs?.marketingOptIn ?? false}
          onChange={(v) => void save(v ? { marketingOptIn: true, marketingConsentVersion: prefs?.marketingConsentVersion ?? null } : { marketingOptIn: false })} />
        {saving && <p className="mt-2 text-[length:var(--text-caption)] text-[var(--color-text-muted)]">Guardando…</p>}
        {problem && <p role="alert" className="mt-2 text-[length:var(--text-small)] text-[var(--color-danger-700)]">{problem}</p>}
      </ProfessionalCard>
      <ProfessionalCard title="Descargar mis datos" description="Un archivo con tu cuenta, perfil, experiencia, preferencias y consentimientos. No incluye datos de otras personas ni notas internas de organizaciones.">
        <Button variant="secondary" fullWidth icon={<Download size={18} aria-hidden />} loading={exporting} onClick={() => void download()}>Descargar mis datos</Button>
      </ProfessionalCard>
    </RequireProfile>
  );
}

/** /profesional/crear — alta del perfil para quien ya es cuidadora (P1, interruptor CAREGIVER_PROFILE_EXISTING). */
export function ProfessionalCreatePage() {
  const { status, reload } = useProfessional();
  const navigate = useNavigate();
  const [versions, setVersions] = useState<LegalVersions | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [municipality, setMunicipality] = useState("");
  const [accept, setAccept] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (!status?.canCreateFromAccount) return;
    getExistingLegalVersions(tokenOrThrow()).then(setVersions).catch(() => setUnavailable(true));
  }, [status?.canCreateFromAccount]);
  if (status?.hasProfile) return <Navigate to="/profesional" replace />;
  if (!status?.canCreateFromAccount || unavailable) return <RequireProfile>{null}</RequireProfile>;
  const legalOk = legalReady(versions);
  async function create(event: FormEvent) {
    event.preventDefault();
    if (!versions?.terms || !versions.privacy) return;
    setSaving(true); setProblem(null);
    try { await createProfileFromAccount(tokenOrThrow(), { residenceMunicipality: municipality, termsVersion: versions.terms, privacyVersion: versions.privacy }); await reload(); navigate("/profesional", { replace: true }); }
    catch (e) { setProblem(professionalErrorMessage(e)); } finally { setSaving(false); }
  }
  return (
    <>
      <div>
        <h1 className="font-display text-[length:var(--text-h1)] leading-tight text-[var(--color-text-primary)]">Crea tu perfil profesional</h1>
        <p className="mt-1 text-[var(--color-text-secondary)]">Es gratis y es tuyo. Usa la misma cuenta: no cambia nada de tu trabajo con tu agencia u hogar.</p>
      </div>
      <form onSubmit={create} className="flex flex-col gap-4">
        <ProfessionalCard>
          <div className="flex flex-col gap-4">
            <Select label="Municipio de residencia" required value={municipality} onChange={(e) => setMunicipality(e.target.value)} hint="Solo el municipio, nunca tu dirección.">
              <option value="">Elige tu municipio</option>{PUERTO_RICO_MUNICIPALITIES.map((m) => <option key={m} value={m}>{m}</option>)}
            </Select>
            <label className="flex min-h-11 cursor-pointer items-start gap-3 text-[length:var(--text-small)] text-[var(--color-text-primary)]">
              <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-navy-800)]" checked={accept} disabled={!legalOk} onChange={(e) => setAccept(e.target.checked)} />
              <LegalAcceptText versions={versions} />
            </label>
          </div>
        </ProfessionalCard>
        {!legalOk && versions && <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">Los documentos legales todavía no están aprobados y publicados.</p>}
        {problem && <p role="alert" className="text-[length:var(--text-small)] text-[var(--color-danger-700)]">{problem}</p>}
        <Button type="submit" size="lg" fullWidth loading={saving} disabled={!municipality || !accept || !legalOk}>Crear mi perfil</Button>
        <PrivacyNote />
      </form>
    </>
  );
}
