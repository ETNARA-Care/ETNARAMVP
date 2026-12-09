import { apiClient, type ApiError } from "./client";

/**
 * ETNARA Perfil Profesional (backend 190 y 194). Registro gratuito del cuidador y su perfil profesional propio,
 * independiente de cualquier organización. Todo es privado: ninguna organización lee estos datos.
 *   Registro público: interruptor CAREGIVER_PROFILE_SIGNUP (apagado → 404 NOT_AVAILABLE).
 *   Alta desde una cuenta de cuidadora existente: interruptor CAREGIVER_PROFILE_EXISTING (apagado → 404).
 */

/** Versiones vigentes aprobadas y la dirección https de cada documento publicado (backend 196). */
export interface LegalVersions {
  terms: string | null; privacy: string | null; marketing: string | null;
  termsUrl: string | null; privacyUrl: string | null; marketingUrl: string | null;
}
/** Solo se puede aceptar si las dos versiones están aprobadas Y sus documentos publicados. */
export const legalReady = (v: LegalVersions | null | undefined) => Boolean(v?.terms && v.privacy && v.termsUrl && v.privacyUrl);
type SignupLegalResponse = { termsVersion: string | null; privacyVersion: string | null; marketingVersion: string | null; termsUrl?: string | null; privacyUrl?: string | null; marketingUrl?: string | null };
type ExistingLegalResponse = { terms: string | null; privacy: string | null; marketing: string | null; termsUrl?: string | null; privacyUrl?: string | null; marketingUrl?: string | null };

export const CARE_SETTINGS = [
  { value: "DOMICILIO", label: "Cuido a domicilio" },
  { value: "HOGAR_ENVEJECIENTES", label: "Hogares de envejecientes" },
  { value: "CENTRO_DIURNO", label: "Centros de cuido diurno" },
] as const;
export const EMPLOYMENT_TYPES = [
  { value: "TIEMPO_COMPLETO", label: "Tiempo completo" },
  { value: "TIEMPO_PARCIAL", label: "Tiempo parcial" },
  { value: "POR_TURNOS", label: "Por turnos" },
] as const;
export const AVAILABILITY_PERIODS = [
  { value: "DIURNA", label: "Diurna" },
  { value: "NOCTURNA", label: "Nocturna" },
  { value: "FINES_DE_SEMANA", label: "Fines de semana" },
] as const;
export const EXPERIENCE_BANDS = [
  { value: "MENOS_DE_1", label: "Menos de 1 año" },
  { value: "1_A_3", label: "1 a 3 años" },
  { value: "3_A_5", label: "3 a 5 años" },
  { value: "5_A_10", label: "5 a 10 años" },
  { value: "MAS_DE_10", label: "Más de 10 años" },
] as const;
export const HEADLINE_ROLES = ["Cuidador/a", "Acompañante", "Asistente de cuidado personal", "Cuidado nocturno", "Relevo (respiro familiar)"] as const;
export const LANGUAGES = [
  { value: "es", label: "Español" }, { value: "en", label: "Inglés" }, { value: "fr", label: "Francés" },
  { value: "ht", label: "Criollo haitiano" }, { value: "pt", label: "Portugués" },
] as const;
export const SETTING_TYPES = [
  { value: "HOGAR_ENVEJECIENTES", label: "Hogar de envejecientes" },
  { value: "AGENCIA", label: "Agencia de cuidado" },
  { value: "FAMILIA_PRIVADA", label: "Familia privada" },
  { value: "HOSPITAL", label: "Hospital" },
  { value: "OTRO", label: "Otro" },
] as const;
export const MAX_MUNICIPALITIES = 10;
/** 21 = mañana, tarde y noche × 7 días (backend 195; antes 14). */
export const MAX_AVAILABILITY_SLOTS = 21;
export const MAX_EXPERIENCE = 20;

export interface ProfileStatus { hasProfile: boolean; isCaregiver: boolean; canCreateFromAccount: boolean; signupOpen: boolean }
export interface ProfessionalProfile {
  displayName: string | null; residenceMunicipality: string; headlineRole: string | null; experienceBand: string | null;
  languages: string[]; bio: string | null; origin: "SELF_SIGNUP" | "EXISTING_ACCOUNT"; contactPhone: string | null;
  termsVersion: string; privacyVersion: string; createdAt: string; updatedAt: string;
}
export interface ProfileUpdate {
  displayName: string; residenceMunicipality: string; headlineRole: string | null; experienceBand: string | null;
  languages: string[]; bio: string | null; contactPhone?: string | null;
}
export interface ExperienceEntry { id: string; settingType: string; roleLabel: string; placeName: string | null; startYear: number; endYear: number | null; selfDeclared: true }
export type ExperienceInput = Omit<ExperienceEntry, "id" | "selfDeclared">;
export interface AvailabilitySlot { weekday: number; start: string; end: string }
export interface Preferences {
  preferredMunicipalities: string[]; opportunityAlerts: boolean; marketingOptIn: boolean; marketingConsentVersion: string | null;
  marketingConsentAt: string | null; marketingWithdrawnAt: string | null; availability: AvailabilitySlot[];
  careSettings: string[]; employmentTypes: string[]; availabilityPeriods: string[]; emergencyShifts: boolean; openToOpportunities: boolean;
}
export type PreferencesUpdate = Omit<Preferences, "marketingConsentAt" | "marketingWithdrawnAt">;

// ---- Registro público (sin sesión) ----
export const getSignupLegalVersions = async (): Promise<LegalVersions> => {
  const r = await apiClient.get<SignupLegalResponse>("/caregiver-signup/legal-versions");
  return { terms: r.termsVersion ?? null, privacy: r.privacyVersion ?? null, marketing: r.marketingVersion ?? null, termsUrl: r.termsUrl ?? null, privacyUrl: r.privacyUrl ?? null, marketingUrl: r.marketingUrl ?? null };
};
export const requestSignup = (email: string, turnstileToken: string | undefined, website: string) =>
  apiClient.post<{ ok: true }>("/caregiver-signup/request", { email, turnstileToken, website });
export const completeSignup = (body: { token: string; password: string; displayName: string; residenceMunicipality: string; termsVersion: string; privacyVersion: string }) =>
  apiClient.post<{ ok: true }>("/caregiver-signup/complete", body);

// ---- Perfil propio (con sesión) ----
export const getProfileStatus = (token: string) => apiClient.get<ProfileStatus>("/me/professional-profile/status", token);
export const getExistingLegalVersions = async (token: string): Promise<LegalVersions> => {
  const r = await apiClient.get<ExistingLegalResponse>("/me/professional-profile/legal-versions", token);
  return { terms: r.terms ?? null, privacy: r.privacy ?? null, marketing: r.marketing ?? null, termsUrl: r.termsUrl ?? null, privacyUrl: r.privacyUrl ?? null, marketingUrl: r.marketingUrl ?? null };
};
export const createProfileFromAccount = (token: string, body: { residenceMunicipality: string; termsVersion: string; privacyVersion: string }) =>
  apiClient.post<ProfessionalProfile>("/me/professional-profile", body, token);
export const getProfile = (token: string) => apiClient.get<ProfessionalProfile>("/me/professional-profile", token);
export const updateProfile = (token: string, body: ProfileUpdate) => apiClient.put<ProfessionalProfile>("/me/professional-profile", body, token);
export const listExperience = (token: string) => apiClient.get<{ items: ExperienceEntry[] }>("/me/experience", token);
export const createExperience = (token: string, body: ExperienceInput) => apiClient.post<ExperienceEntry>("/me/experience", body, token);
export const updateExperience = (token: string, id: string, body: ExperienceInput) => apiClient.put<ExperienceEntry>(`/me/experience/${id}`, body, token);
export const deleteExperience = (token: string, id: string) => apiClient.delete<void>(`/me/experience/${id}`, token);
export const getPreferences = (token: string) => apiClient.get<Preferences>("/me/preferences", token);
export const updatePreferences = (token: string, body: PreferencesUpdate) => apiClient.put<Preferences>("/me/preferences", body, token);
/** Exportación de mis datos: descarga autenticada, nunca un enlace público. */
export const exportMyData = (token: string) => apiClient.getBinary("/me/professional-profile/export", token);

/** Lleva un objeto de preferencias leído al cuerpo que acepta el servidor. */
export function toPreferencesUpdate(p: Preferences): PreferencesUpdate {
  return {
    preferredMunicipalities: p.preferredMunicipalities, opportunityAlerts: p.opportunityAlerts, marketingOptIn: p.marketingOptIn,
    marketingConsentVersion: p.marketingConsentVersion, availability: p.availability, careSettings: p.careSettings,
    employmentTypes: p.employmentTypes, availabilityPeriods: p.availabilityPeriods, emergencyShifts: p.emergencyShifts,
    openToOpportunities: p.openToOpportunities,
  };
}

/** Avance del perfil: datos básicos, municipios, experiencia, disponibilidad y preferencias. */
export function profileProgress(profile: ProfessionalProfile | null, prefs: Preferences | null, experienceCount: number) {
  const steps = [
    { key: "basic", label: "Datos básicos", done: Boolean(profile?.headlineRole && profile?.experienceBand) },
    { key: "municipalities", label: "Municipios", done: (prefs?.preferredMunicipalities.length ?? 0) > 0 },
    { key: "experience", label: "Experiencia", done: experienceCount > 0 },
    { key: "availability", label: "Disponibilidad", done: (prefs?.availability.length ?? 0) > 0 },
    { key: "preferences", label: "Preferencias", done: (prefs?.careSettings.length ?? 0) > 0 && (prefs?.employmentTypes.length ?? 0) > 0 },
  ];
  return { steps, percent: Math.round((steps.filter((s) => s.done).length / steps.length) * 100) };
}

/** Mensajes en lenguaje claro; nunca muestran códigos internos. */
export function professionalErrorMessage(error: unknown): string {
  const e = error as ApiError;
  if (e?.status === 0) return "No pudimos conectar con ETNARA. Verifica tu conexión.";
  switch (e?.code) {
    case "NOT_AVAILABLE": return "Esta función todavía no está disponible.";
    case "LEGAL_VERSION_MISMATCH": return "Los términos se actualizaron. Recarga la página para leer y aceptar la versión vigente.";
    case "PROFILE_EXISTS": return "Ya tienes un perfil profesional.";
    case "NOT_A_CAREGIVER": return "El perfil profesional es para cuentas de cuidador.";
    case "ACCOUNT_CLOSURE_PENDING": return "Tu cuenta tiene un cierre pendiente. Cancélalo antes de crear el perfil.";
    case "INVALID_OR_EXPIRED_SIGNUP_TOKEN": return "El enlace no es válido o ya venció. Pide uno nuevo.";
    case "ACCOUNT_EXISTS": return "Ya existe una cuenta con este correo. Inicia sesión.";
    case "PROFILE_LIMIT_REACHED": return "Llegaste al máximo permitido.";
    case "TOO_MANY_EXPORTS": return "Ya descargaste tus datos varias veces. Inténtalo en una hora.";
    case "INVALID_PAYLOAD": return "Revisa los datos marcados e inténtalo de nuevo.";
    default: break;
  }
  if (e?.status === 429) return "Demasiados intentos. Espera unos minutos.";
  if (e?.status === 401) return "Tu sesión terminó. Vuelve a iniciar sesión.";
  return "Algo no salió bien. Inténtalo de nuevo.";
}
