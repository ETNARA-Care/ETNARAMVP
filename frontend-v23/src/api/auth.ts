import { apiClient } from "./client";

/**
 * Contrato real confirmado en src/modules/auth/auth.routes.ts del backend
 * (etnara-care-backend-staging): acepta `email` XOR `phone` + `password`,
 * responde `{ token, expiresAt }` en éxito, o un desafío de segundo factor (DUET-B-004).
 */
export interface LoginPayload {
  email?: string;
  phone?: string;
  password: string;
}

export interface LoginResult {
  token: string;
  expiresAt: string;
  /** Phase 12.4: cuenta solo de cuidador/a; la sesión puede quedarse en el teléfono. */
  keepSignedIn?: boolean;
}

/**
 * DUET-B-004: con la contraseña correcta, una cuenta con segundo factor (o una cuenta de
 * plataforma o de administración de agencia que debe activarlo) NO recibe sesión: recibe un
 * desafío de 5 minutos para el código de la app autenticadora.
 */
export interface MfaChallenge {
  mfaRequired: true;
  /** "verify": pedir el código; "enroll": activar la app autenticadora ahora. */
  mfa: "verify" | "enroll";
  challengeToken: string;
  challengeExpiresAt: string;
}

export type LoginResponse = LoginResult | MfaChallenge;

export function isMfaChallenge(r: LoginResponse): r is MfaChallenge {
  return (r as MfaChallenge).mfaRequired === true;
}

export function login(payload: LoginPayload): Promise<LoginResponse> {
  return apiClient.post<LoginResponse>("/auth/login", payload);
}

/** Segundo paso del login: código de 6 dígitos o un código de recuperación de un solo uso. */
export function verifyMfa(challengeToken: string, proof: { code: string } | { recoveryCode: string }): Promise<LoginResult & { recoveryCodesRemaining: number }> {
  return apiClient.post("/auth/mfa/verify", { challengeToken, ...proof });
}

export interface MfaEnrollment {
  /** Clave en base32 para escribirla a mano si no se puede leer el QR. Nunca se guarda en el navegador. */
  secret: string;
  otpauthUri: string;
  /** Correo de la cuenta, enmascarado, al que se envió el código de 8 dígitos (verificación A, O-1). */
  emailCodeSentTo: string;
}

export function startMfaEnrollment(challengeToken: string): Promise<MfaEnrollment> {
  return apiClient.post("/auth/mfa/enroll/start", { challengeToken });
}

export function confirmMfaEnrollment(challengeToken: string, code: string, emailCode: string): Promise<LoginResult & { recoveryCodes: string[] }> {
  return apiClient.post("/auth/mfa/enroll/confirm", { challengeToken, code, emailCode });
}

/** Teléfono perdido: con la contraseña ya aceptada, un código de recuperación inicia el cambio de app (envía el código de correo). */
export function startMfaReplacement(challengeToken: string, recoveryCode: string): Promise<MfaEnrollment> {
  return apiClient.post("/auth/mfa/replace/start", { challengeToken, recoveryCode });
}

/** Confirma la app nueva con el código del correo y el primero de la app. Devuelve sesión y 10 códigos de recuperación nuevos. */
export function confirmMfaReplacement(challengeToken: string, code: string, emailCode: string): Promise<LoginResult & { recoveryCodes: string[] }> {
  return apiClient.post("/auth/mfa/replace/confirm", { challengeToken, code, emailCode });
}

export interface MyMfaStatus {
  enabled: boolean;
  required: boolean;
  recoveryCodesRemaining: number;
}

export function getMyMfa(token: string): Promise<MyMfaStatus> {
  return apiClient.get("/me/mfa", token);
}

export function startMyMfaEnrollment(password: string, token: string): Promise<MfaEnrollment> {
  return apiClient.post("/me/mfa/enroll/start", { password }, token);
}

export function confirmMyMfaEnrollment(code: string, emailCode: string, token: string): Promise<{ recoveryCodes: string[] }> {
  return apiClient.post("/me/mfa/enroll/confirm", { code, emailCode }, token);
}

export function regenerateMyRecoveryCodes(code: string, token: string): Promise<{ recoveryCodes: string[] }> {
  return apiClient.post("/me/mfa/recovery-codes", { code }, token);
}

export function disableMyMfa(code: string, token: string): Promise<{ ok: boolean }> {
  return apiClient.post("/me/mfa/disable", { code }, token);
}

export function logout(token: string): Promise<{ ok: boolean }> {
  return apiClient.post<{ ok: boolean }>("/auth/logout", undefined, token);
}

/**
 * Recuperación por correo (backend 072/111). La respuesta es SIEMPRE la misma,
 * exista o no la cuenta: la app nunca puede saberlo y nunca lo muestra.
 */
export function requestPasswordReset(email: string): Promise<{ ok: boolean }> {
  return apiClient.post<{ ok: boolean }>("/auth/password-reset/request", { email });
}

/** Enlace de un solo uso (30 min). Al usarlo, el servidor cierra todas las sesiones de la cuenta. */
export function confirmPasswordReset(token: string, password: string): Promise<{ ok: boolean }> {
  return apiClient.post<{ ok: boolean }>("/auth/password-reset/confirm", { token, password });
}
