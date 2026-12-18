import { apiClient } from "./client";

/**
 * 219 · Foto de perfil profesional (una por persona, la misma en Care y Network). Opcional: sin foto se muestran las
 * iniciales. Las imágenes se piden con la sesión y llegan como Blob (nunca hay una URL del almacenamiento). Con el
 * interruptor CAREGIVER_PROFILE_PHOTO apagado todas las rutas responden 404 {error:"NOT_AVAILABLE"}: la interfaz no
 * muestra nada de la foto. Una foto que no existe o que no se puede ver también responde 404: se muestran las iniciales.
 */
const enc = encodeURIComponent;

export interface ProfilePhotoStatus { hasPhoto: boolean; version: number | null; updatedAt: string | null }

export const getProfilePhotoStatus = (token: string) => apiClient.get<ProfilePhotoStatus>("/me/profile-photo/status", token);
export const getMyProfilePhoto = (token: string) => apiClient.getBinary("/me/profile-photo", token);
/** La imagen ya recortada en el teléfono (JPEG). El servidor vuelve a validar su contenido y quita todos los metadatos. */
export const uploadProfilePhoto = (token: string, image: Blob) =>
  apiClient.postBinary<{ version: number }>("/me/profile-photo", image, image.type || "image/jpeg", token);
export const deleteProfilePhoto = (token: string) => apiClient.delete<null>("/me/profile-photo", token);

export const listPhotoShares = async (token: string) =>
  (await apiClient.get<{ applicationIds: string[] }>("/me/network/photo-shares", token)).applicationIds;
export const setApplicationPhotoShare = (token: string, applicationId: string, share: boolean) =>
  apiClient.post<{ status: "SHARED" | "REVOKED" }>(`/me/network/applications/${enc(applicationId)}/photo`, { share }, token);

// FOTO-219-A · Care: la cuidadora autoriza o revoca su foto en cada agencia donde trabaja (independiente de Network).
export interface CarePhotoGrant { organizationId: string; organizationName: string; granted: boolean; grantedAt: string | null }
export const listCarePhotoGrants = async (token: string) =>
  (await apiClient.get<{ agencies: CarePhotoGrant[] }>("/me/care/photo-grants", token)).agencies;
export const setCarePhotoGrant = (token: string, organizationId: string, grant: boolean) =>
  apiClient.post<{ status: "GRANTED" | "REVOKED" }>("/me/care/photo-grants", { organizationId, grant }, token);

export const getNetworkApplicationPhoto = (token: string, organizationId: string, applicationId: string) =>
  apiClient.getBinary(`/organizations/${enc(organizationId)}/network/applications/${enc(applicationId)}/photo`, token);
export const getCareWorkerPhoto = (token: string, organizationId: string, membershipId: string) =>
  apiClient.getBinary(`/organizations/${enc(organizationId)}/workers/${enc(membershipId)}/profile-photo`, token);

export function photoErrorCode(err: unknown): string | undefined {
  return err && typeof err === "object" && "code" in err && typeof (err as { code: unknown }).code === "string" ? (err as { code: string }).code : undefined;
}
export const isPhotoOff = (err: unknown) => photoErrorCode(err) === "NOT_AVAILABLE";

export function photoErrorMessage(err: unknown): string {
  const status = err && typeof err === "object" && "status" in err ? (err as { status: unknown }).status : undefined;
  if (err && typeof err === "object" && "isNetworkError" in err) return "Sin conexión. Inténtalo de nuevo cuando tengas señal.";
  switch (photoErrorCode(err)) {
    case "PROFILE_PHOTO_UNSUPPORTED_TYPE": return "Ese archivo no es una imagen admitida. Usa una foto JPG, PNG, HEIC o WebP.";
    case "PROFILE_PHOTO_UNREADABLE": return "No pudimos leer la imagen. Prueba con otra foto.";
    case "PROFILE_PHOTO_TOO_SMALL": return "La imagen es muy pequeña. Usa una de al menos 128 × 128 píxeles.";
    case "PROFILE_PHOTO_TOO_LARGE": return "La imagen pesa más de 8 MB. Prueba con otra.";
    case "PROFILE_PHOTO_RATE_LIMITED": return "Cambiaste tu foto muchas veces hoy. Podrás hacerlo de nuevo mañana.";
    case "PROFILE_PHOTO_NOT_FOUND": return "No tienes foto de perfil.";
    case "PROFILE_PHOTO_WORKER_REQUIRED": return "La foto de perfil es para cuentas de cuidadora.";
    case "PROFILE_PHOTO_BUSY": return "Estamos procesando muchas fotos. Inténtalo en un minuto.";
    case "NETWORK_APPLICATION_STATE": return "Esta solicitud ya no está activa.";
    case "PROFILE_PHOTO_CARE_RELATIONSHIP_REQUIRED": return "Ya no trabajas con esa agencia.";
    default: return status === 401 ? "Tu sesión terminó. Vuelve a entrar." : "No se pudo completar. Inténtalo de nuevo.";
  }
}
