import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// DUET-B-004: con la contraseña correcta, una cuenta privilegiada recibe un desafío, no una sesión.
test("login distinguishes a session from a second-factor challenge and never stores the challenge", () => {
  const api = read("src/api/auth.ts");
  const provider = read("src/auth/AuthProvider.tsx");
  assert.match(api, /export function isMfaChallenge\(r: LoginResponse\): r is MfaChallenge/);
  assert.match(api, /"\/auth\/mfa\/verify"/);
  assert.match(api, /"\/auth\/mfa\/enroll\/start"/);
  assert.match(api, /"\/auth\/mfa\/enroll\/confirm"/);
  // The challenge is kept only in React state: no token is saved before the code is accepted.
  assert.match(provider, /if \(authApi\.isMfaChallenge\(result\)\) \{\s*setPendingMfa\(result\);\s*throw new MfaRequiredError\(result\);\s*\}/);
  assert.ok(provider.indexOf("isMfaChallenge(result)") < provider.indexOf("await establishSession(result)"));
  assert.doesNotMatch(provider, /secureSet\([^)]*challenge/i);
});

test("the login page shows the second step and the secret and recovery codes stay in memory", () => {
  const page = read("src/pages/LoginPage.tsx");
  const step = read("src/features/auth/MfaStep.tsx");
  // 3B-P: the second step tries passkeys first and keeps this TOTP step as its fallback.
  assert.match(page, /\{pendingMfa \? <SecondFactorStep \/> : \(/);
  assert.match(read("src/features/auth/SecondFactorStep.tsx"), /<MfaStep \/>/);
  assert.match(page, /if \(err instanceof MfaRequiredError\)/);
  assert.match(step, /autoComplete="one-time-code"/);
  assert.match(step, /QRCode\.toDataURL\(result\.otpauthUri/);
  assert.doesNotMatch(step, /localStorage|sessionStorage|secureSet/);
  // Recovery codes are shown before the session opens, so they cannot be skipped by navigation.
  assert.match(step, /setIssued\(\{ session: result, recoveryCodes: result\.recoveryCodes \}\)/);
});

test("invitation pages explain the second step instead of a wrong-password message", () => {
  for (const path of ["src/pages/OrganizationAdminInvitationPage.tsx", "src/pages/ActivateInvitationPage.tsx"]) {
    assert.match(read(path), /instanceof MfaRequiredError\) setError\("Tu cuenta pide la verificación en dos pasos/);
  }
});

test("Spanish and English texts exist for every second-factor key", () => {
  const es = JSON.parse(read("src/i18n/locales/es/auth.json")).mfa;
  const en = JSON.parse(read("src/i18n/locales/en/auth.json")).mfa;
  const keys = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (typeof v === "object" ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
  assert.deepEqual(keys(es).sort(), keys(en).sort());
  const step = read("src/features/auth/MfaStep.tsx");
  for (const k of step.matchAll(/t\("mfa\.([a-zA-Z.]+)"\)/g)) assert.ok(keys(es).includes(k[1]), `missing mfa.${k[1]}`);
});

// Verificación A, O-1: con la contraseña sola ya no se puede inscribir una app; hace falta el código del correo de la cuenta.
test("forced enrollment asks for the code emailed to the account and sends it with the app code", () => {
  const api = read("src/api/auth.ts");
  const step = read("src/features/auth/MfaStep.tsx");
  assert.match(api, /"\/auth\/mfa\/enroll\/confirm", \{ challengeToken, code, emailCode \}/);
  assert.match(api, /"\/me\/mfa\/enroll\/confirm", \{ code, emailCode \}, token/);
  assert.match(step, /confirmMfaEnrollment\(challenge\.challengeToken, code\.replace\(\/\\s\/g, ""\), emailCode\.replace\(\/\\s\/g, ""\)\)/);
  assert.match(step, /t\("mfa\.enroll\.emailSent", \{ email: enrollment\.emailCodeSentTo \}\)/);
  assert.match(step, /e\.code === "INVALID_EMAIL_CODE"/);
  const es = JSON.parse(read("src/i18n/locales/es/auth.json")).mfa;
  assert.ok(es.enroll.emailSent.includes("{{email}}") && es.emailCode && es.errors.wrongEmailCode);
});

test("lost phone: a recovery code starts replacing the app, and the new app needs the emailed code", () => {
  const api = read("src/api/auth.ts");
  const step = read("src/features/auth/MfaStep.tsx");
  assert.match(api, /apiClient\.post\("\/auth\/mfa\/replace\/start", \{ challengeToken, recoveryCode \}\)/);
  // C-1 (DUET, pregunta 2): the confirm must also carry the recovery code (the backend spends it there, IC-1).
  assert.match(api, /apiClient\.post\("\/auth\/mfa\/replace\/confirm", \{ challengeToken, code, emailCode, recoveryCode \}\)/);
  // Only offered with a recovery code, and the confirm sends both codes.
  assert.match(step, /purpose === "verify" && useRecovery && !replacing && \(/);
  assert.match(step, /const recoveryCode = code\.trim\(\);\n\s+const result = await authApi\.startMfaReplacement\(challenge\.challengeToken, recoveryCode\);\n\s+setReplacementRecoveryCode\(recoveryCode\);/);
  assert.match(step, /authApi\.confirmMfaReplacement\(challenge\.challengeToken, code\.replace\(\/\\s\/g, ""\), emailCode\.replace\(\/\\s\/g, ""\), replacementRecoveryCode\)/);
  // The code typed to start is kept even though the field is cleared for the new app's code, and dropped once used.
  assert.ok(step.indexOf("setReplacementRecoveryCode(recoveryCode)") < step.indexOf('setCode("");', step.indexOf("startMfaReplacement")));
  assert.match(step, /replacementRecoveryCode\);\n\s+setReplacementRecoveryCode\(""\);/);
  for (const lang of ["es", "en"]) {
    const replace = JSON.parse(read(`src/i18n/locales/${lang}/auth.json`)).mfa.replace;
    for (const key of ["title", "body", "lostPhone", "start"]) assert.ok(replace?.[key], `${lang} mfa.replace.${key}`);
  }
});
