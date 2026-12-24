import { apiClient } from "./client";
import { deviceHeaders, rememberDeviceToken } from "./deviceToken";
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/browser";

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

/** 3B-P: the device header is added only when the backend gave this device a token before (see deviceToken.ts). */
export async function login(payload: LoginPayload): Promise<LoginResponse> {
  const result = await apiClient.postWithHeaders<LoginResponse & { deviceToken?: string }>("/auth/login", payload, deviceHeaders());
  rememberDeviceToken(result.deviceToken);
  return result;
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
/**
 * C-1 (DUET, pregunta 2): el backend comprueba el código de recuperación al empezar el cambio de app y lo GASTA al
 * confirmarlo (IC-1), así que la confirmación también lo exige. Sin él respondía 400 y no se podía recuperar el acceso.
 */
export function confirmMfaReplacement(challengeToken: string, code: string, emailCode: string, recoveryCode: string): Promise<LoginResult & { recoveryCodes: string[] }> {
  return apiClient.post("/auth/mfa/replace/confirm", { challengeToken, code, emailCode, recoveryCode });
}

export interface MyMfaStatus {
  enabled: boolean;
  required: boolean;
  recoveryCodesRemaining: number;
  /** 3B-P (backend #357): only present when the backend supports passkeys. */
  available?: boolean;
  enrollmentOpen?: boolean;
  passkeys?: { active: number; pendingApproval: boolean };
  totpEnabled?: boolean;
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

// ------------------------------------------------------------------------------------------------- 3B-P · passkeys
/** Login second step with a passkey. 404 (backend without passkeys) or 503 (not configured) → the TOTP step is used. */
export function passkeyLoginOptions(challengeToken: string): Promise<PublicKeyCredentialRequestOptionsJSON> {
  return apiClient.post("/auth/mfa/passkey/options", { challengeToken });
}

export async function passkeyLoginVerify(challengeToken: string, response: AuthenticationResponseJSON): Promise<LoginResult & { recoveryCodes?: string[] }> {
  const result = await apiClient.post<LoginResult & { recoveryCodes?: string[]; deviceToken?: string }>("/auth/mfa/passkey/verify", { challengeToken, response });
  rememberDeviceToken(result.deviceToken);
  return result;
}

export interface PasskeyEnrollOptions {
  options: PublicKeyCredentialCreationOptionsJSON;
  /** Masked account address that received the 8-digit code. */
  emailCodeSentTo: string;
  emailDelivery: "sent" | "unconfirmed";
}

/** Forced first key at login: sends the 8-digit email code and returns the browser options. */
export function passkeyEnrollOptions(challengeToken: string): Promise<PasskeyEnrollOptions> {
  return apiClient.post("/auth/mfa/enroll/passkey/options", { challengeToken });
}

/** 202 `{status:"pending_approval"}` (first key of a privileged account: waits for an independent approver) or 200 with a session. */
export async function passkeyEnrollVerify(challengeToken: string, emailCode: string, response: RegistrationResponseJSON, label: string): Promise<{ status: string } & Partial<LoginResult> & { recoveryCodes?: string[] }> {
  const result = await apiClient.post<{ status: string; deviceToken?: string } & Partial<LoginResult> & { recoveryCodes?: string[] }>("/auth/mfa/enroll/passkey/verify", { challengeToken, emailCode, response, label });
  rememberDeviceToken(result.deviceToken);
  return result;
}

export interface MyPasskey { id: string; label: string; status: "active" | "pending_approval"; createdAt: string; lastUsedAt: string | null; synced: boolean }

export function listMyPasskeys(token: string): Promise<{ passkeys: MyPasskey[] }> {
  return apiClient.get("/me/mfa/passkeys", token);
}

/** Password when the account has no key yet; otherwise a recent step-up (401 MFA_STEP_UP_REQUIRED). */
export function passkeyRegisterOptions(token: string, password?: string): Promise<PublicKeyCredentialCreationOptionsJSON> {
  return apiClient.post("/me/mfa/passkeys/options", password ? { password } : {}, token);
}

export function passkeyRegisterVerify(token: string, response: RegistrationResponseJSON, label: string): Promise<{ status: string; recoveryCodes?: string[] }> {
  return apiClient.post("/me/mfa/passkeys/verify", { response, label }, token);
}

export function deleteMyPasskey(token: string, id: string): Promise<void> {
  return apiClient.delete(`/me/mfa/passkeys/${encodeURIComponent(id)}`, token);
}

export function stepUpOptions(token: string): Promise<PublicKeyCredentialRequestOptionsJSON> {
  return apiClient.post("/me/mfa/stepup/options", {}, token);
}

export function stepUpWithPasskey(token: string, response: AuthenticationResponseJSON): Promise<void> {
  return apiClient.post("/me/mfa/stepup/verify", { response }, token);
}

export function stepUpWithRecoveryCode(token: string, recoveryCode: string): Promise<void> {
  return apiClient.post("/me/mfa/stepup/verify", { recoveryCode }, token);
}

export interface PendingApproval { credentialId: string; userId: string; label: string; requestedAt: string; expiresAt: string }
export type ApprovalMethod = "phone" | "video" | "in_person";

/** Approvers only; needs a passkey step-up in the last 10 minutes (finding B). */
export function listPendingApprovals(token: string): Promise<{ pending: PendingApproval[] }> {
  return apiClient.get("/platform/mfa/approvals", token);
}

export function decideApproval(token: string, credentialId: string, approve: boolean, method: ApprovalMethod): Promise<{ status: string }> {
  return apiClient.post(`/platform/mfa/approvals/${encodeURIComponent(credentialId)}`, { approve, method }, token);
}

/** One-time bootstrap ceremony: sign with your OWN pending key, then vote for the other approver's pending key. */
export function bootstrapOptions(token: string): Promise<PublicKeyCredentialRequestOptionsJSON> {
  return apiClient.post("/platform/mfa/bootstrap/options", {}, token);
}

export function bootstrapVote(token: string, response: AuthenticationResponseJSON, targetCredentialId: string, method: ApprovalMethod): Promise<{ status: string }> {
  return apiClient.post("/platform/mfa/bootstrap/vote", { response, targetCredentialId, method }, token);
}
