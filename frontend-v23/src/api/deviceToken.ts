/**
 * 3B-P (A2): "recognized device" token for the persistent login limits.
 *
 * The backend (PR #357) returns `deviceToken` after a full login; this device then sends it back in the
 * `X-ETNARA-Device` header on later logins, so an attack on the account does not make its owner wait here.
 *
 * Safety with the backend that does not support it yet: the header is sent ONLY if a token was stored, and a token is
 * stored ONLY if the backend returned one. The current backend never returns it, so nothing is sent (its CORS rules
 * would refuse an unknown header). The token is not a credential: alone it opens nothing (the password is still
 * required), so localStorage is acceptable. Never logged.
 */
const KEY = "etnara.deviceToken";
const FORMAT = /^[A-Za-z0-9_-]{43}$/;

export function storedDeviceToken(): string | null {
  try {
    const value = window.localStorage.getItem(KEY);
    return value && FORMAT.test(value) ? value : null;
  } catch {
    return null;
  }
}

export function rememberDeviceToken(value: unknown): void {
  if (typeof value !== "string" || !FORMAT.test(value)) return;
  try {
    window.localStorage.setItem(KEY, value);
  } catch {
    /* private mode or storage full: the device just stays unrecognized */
  }
}

export function forgetDeviceToken(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* nothing to do */
  }
}

/** Headers for POST /auth/login: empty unless this device holds a token the backend issued. */
export function deviceHeaders(): Record<string, string> {
  const token = storedDeviceToken();
  return token ? { "X-ETNARA-Device": token } : {};
}
