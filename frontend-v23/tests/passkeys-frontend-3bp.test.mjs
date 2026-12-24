import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const json = (path) => JSON.parse(read(path));

// 3B-P frontend (backend PR #357). Must work unchanged against the current backend, which has no passkey routes.

test("the device header is sent only when the backend issued a well-formed token", () => {
  const store = read("src/api/deviceToken.ts");
  const api = read("src/api/auth.ts");
  assert.match(store, /\^\[A-Za-z0-9_-\]\{43\}\$/);
  assert.match(store, /return token \? \{ "X-ETNARA-Device": token \} : \{\};/);
  assert.match(store, /if \(typeof value !== "string" \|\| !FORMAT\.test\(value\)\) return;/);
  // localStorage access always guarded (private mode, blocked storage).
  assert.equal((store.match(/window\.localStorage/g) ?? []).length, (store.match(/try \{/g) ?? []).length);
  assert.match(api, /postWithHeaders<[^>]+>\("\/auth\/login", payload, deviceHeaders\(\)\)/);
  assert.doesNotMatch(store, /console\./);
});

test("the shared client merges extra headers without letting them replace the JSON content type", () => {
  const client = read("src/api/client.ts");
  assert.match(client, /\{\.\.\.\(options\.headers\?\?\{\}\),"Content-Type":"application\/json"\}/);
  assert.match(client, /postWithHeaders:<T>\(path:string,body:unknown,headers:Record<string,string>,token\?:string\|null\)/);
});

test("the second step falls back to the TOTP step when the backend has no passkeys", () => {
  const step = read("src/features/auth/SecondFactorStep.tsx");
  assert.match(step, /e\.status === 404 \|\| e\.status === 503/);
  assert.match(step, /"MFA_CHALLENGE_INVALID", "MFA_PASSKEYS_NOT_CONFIGURED", "MFA_ENROLLMENT_NOT_OPEN", "MFA_EMAIL_REQUIRED"/);
  assert.match(step, /if \(mode\.kind === "totp"\) return .*<MfaStep \/>/);
  // A pending first key never yields a session.
  assert.match(step, /if \(result\.status === "pending_approval" \|\| !result\.token\) setMode\(\{ kind: "pending" \}\)/);
  // Nothing about the second factor is persisted in the browser.
  assert.doesNotMatch(step, /localStorage|sessionStorage|secureSet/);
});

test("the browser prompt runs only from a click, never on mount", () => {
  const step = read("src/features/auth/SecondFactorStep.tsx");
  const effect = step.slice(step.indexOf("useEffect("), step.indexOf("}, [challenge]);"));
  assert.doesNotMatch(effect, /signWithPasskey|createPasskey/);
  assert.match(step, /onClick=\{\(\) => void verifyWithPasskey\(\)\}/);
});

test("passkey routes match the backend contract of PR #357", () => {
  const api = read("src/api/auth.ts");
  for (const route of [
    '"/auth/mfa/passkey/options"', '"/auth/mfa/passkey/verify"', '"/auth/mfa/enroll/passkey/options"', '"/auth/mfa/enroll/passkey/verify"',
    '"/me/mfa/passkeys"', '"/me/mfa/passkeys/options"', '"/me/mfa/passkeys/verify"', "`/me/mfa/passkeys/${encodeURIComponent(id)}`",
    '"/me/mfa/stepup/options"', '"/me/mfa/stepup/verify"', '"/platform/mfa/approvals"',
    "`/platform/mfa/approvals/${encodeURIComponent(credentialId)}`", '"/platform/mfa/bootstrap/options"', '"/platform/mfa/bootstrap/vote"',
  ]) assert.ok(api.includes(route), route);
  assert.match(api, /\{ challengeToken, emailCode, response, label \}/);
  assert.match(api, /\{ approve, method \}/);
  assert.match(api, /export type ApprovalMethod = "phone" \| "video" \| "in_person";/);
});

test("security page and menu entry appear only when the backend reports passkeys", () => {
  const app = read("src/App.tsx");
  const menu = read("src/layouts/AccountMenu.tsx");
  const page = read("src/pages/SecurityPage.tsx");
  // Inside ProtectedRoute: the route is declared after `<Route element={<ProtectedRoute/>}>`.
  assert.ok(app.indexOf('<Route path="/seguridad"') > app.indexOf("<Route element={<ProtectedRoute/>}>"));
  assert.match(menu, /setPasskeysOffered\(Boolean\(s\.passkeys\)\)/);
  assert.match(menu, /\{passkeysOffered && \(/);
  assert.match(page, /if \(!status\.passkeys\) \{ setLoad\(\{ kind: "unavailable" \}\); return; \}/);
  // Approver section hidden unless the backend lets this account list approvals (401 → needs a passkey step-up).
  assert.match(page, /setApprovals\(e\.status === 401 \? "locked" : "hidden"\)/);
  assert.doesNotMatch(page, /localStorage|sessionStorage/);
});

test("login explains a first key waiting for approval", () => {
  const messages = read("src/auth/errorMessages.ts");
  assert.match(messages, /err\.status === 403 && err\.code === "MFA_KEY_PENDING_APPROVAL"/);
});

test("passkey texts exist in Spanish and English with the same keys", () => {
  const keys = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, `${p}${k}.`) : [`${p}${k}`])).sort();
  const es = json("src/i18n/locales/es/auth.json").passkey;
  const en = json("src/i18n/locales/en/auth.json").passkey;
  assert.ok(es && en);
  assert.deepEqual(keys(es), keys(en));
  assert.equal(json("src/i18n/locales/es/shell.json").account.security, "Seguridad");
  assert.equal(json("src/i18n/locales/en/shell.json").account.security, "Security");
});
