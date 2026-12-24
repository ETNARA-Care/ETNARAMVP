import type { ApiError } from "@/api/client";
import i18n from "@/i18n";

/**
 * Messages by status/code. The backend sends no readable text (only
 * `{ error: "CODE" }`), so the text lives here, in the auth catalog (es / en).
 */
export function loginErrorMessage(err: ApiError): string {
  if (err.isNetworkError || err.status === 0) return i18n.t("auth:errors.network");
  if (err.status === 401) return i18n.t("auth:errors.invalidCredentials");
  // 3B-P: correct password, but the account's first passkey is still waiting for an independent approver.
  if (err.status === 403 && err.code === "MFA_KEY_PENDING_APPROVAL") return i18n.t("auth:passkey.pending.login");
  if (err.status === 403) return i18n.t("auth:errors.forbidden");
  if (err.status === 429) return i18n.t("auth:errors.tooManyAttempts");
  if (err.status >= 500) return i18n.t("auth:errors.unavailable");
  return i18n.t("auth:errors.unexpected");
}

export function bootstrapErrorMessage(err: ApiError): string {
  if (err.isNetworkError || err.status === 0) return i18n.t("auth:errors.network");
  if (err.status >= 500) return i18n.t("auth:errors.unavailable");
  return i18n.t("auth:errors.sessionLost");
}
