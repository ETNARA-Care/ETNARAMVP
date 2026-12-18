import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import { Button, Input } from "@/components/ui";
import { useAuth } from "@/auth/AuthProvider";
import * as authApi from "@/api/auth";
import type { ApiError } from "@/api/client";
import { MfaStep } from "@/features/auth/MfaStep";
import { createPasskey, passkeysSupported, promptErrorOf, signWithPasskey } from "@/features/auth/webauthn";
import { RecoveryCodesList } from "@/features/auth/RecoveryCodesList";

/**
 * 3B-P: second step of login. Tries the passkey routes first and falls back to the TOTP step (MfaStep) when the
 * backend does not offer passkeys (404: backend without them; 503: not configured) or this account has no key.
 *
 * - "verify": the backend prepares a passkey challenge; the person taps "Use my passkey" (Face ID, Touch ID,
 *   fingerprint, Windows Hello or the device PIN). A recovery code is the fallback for a lost device.
 * - "enroll": first key. An 8-digit code goes to the account's address (proof of the mailbox). The first key of a
 *   privileged account then waits for an independent approver: no session until it is approved.
 * Nothing (codes, options, keys) is stored in the browser.
 */
type Mode =
  | { kind: "probing" }
  | { kind: "totp" }
  | { kind: "verify"; options: PublicKeyCredentialRequestOptionsJSON }
  | { kind: "enroll"; enroll: authApi.PasskeyEnrollOptions }
  | { kind: "pending" }
  | { kind: "codes"; session: authApi.LoginResult; recoveryCodes: string[] };

function fallsBackToTotp(err: unknown): boolean {
  const e = err as ApiError;
  // 404: backend without passkeys. 503: not configured. MFA_CHALLENGE_INVALID: this account has no passkey (or the
  // challenge ended; the TOTP step then says so). Enrollment not open / no email: the account keeps the current step.
  return e.status === 404 || e.status === 503 || ["MFA_CHALLENGE_INVALID", "MFA_PASSKEYS_NOT_CONFIGURED", "MFA_ENROLLMENT_NOT_OPEN", "MFA_EMAIL_REQUIRED"].includes(e.code ?? "");
}

export function SecondFactorStep() {
  const { pendingMfa, completeMfaLogin, cancelMfa } = useAuth();
  const { t } = useTranslation("auth");
  const [mode, setMode] = useState<Mode>({ kind: "probing" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [useRecovery, setUseRecovery] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [label, setLabel] = useState("");
  const challenge = pendingMfa;

  useEffect(() => {
    if (!challenge) return;
    let cancelled = false;
    const probe = challenge.mfa === "verify"
      ? authApi.passkeyLoginOptions(challenge.challengeToken).then((options) => ({ kind: "verify", options }) as Mode)
      : authApi.passkeyEnrollOptions(challenge.challengeToken).then((enroll) => ({ kind: "enroll", enroll }) as Mode);
    probe
      .then((next) => { if (!cancelled) setMode(next); })
      .catch((err) => {
        if (cancelled) return;
        if (fallsBackToTotp(err)) setMode({ kind: "totp" });
        else { setMode({ kind: "totp" }); setError(explain(err)); }
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challenge]);

  function explain(err: unknown): string {
    const e = err as ApiError;
    if (e.code === "MFA_CHALLENGE_INVALID") return t("mfa.errors.expired");
    if (e.code === "WEBAUTHN_CHALLENGE_INVALID") return t("passkey.errors.challenge");
    if (e.code === "INVALID_MFA_CODE") return t("passkey.errors.rejected");
    if (e.code === "INVALID_EMAIL_CODE") return t("mfa.errors.wrongEmailCode");
    if (e.code === "MFA_EMAIL_CODE_EXPIRED") return t("mfa.errors.emailExpired");
    if (e.code === "MFA_FIRST_KEY_COOLDOWN") return t("passkey.errors.cooldown");
    if (e.status === 429) return t("mfa.errors.locked");
    if (e.isNetworkError || e.status === 0) return t("errors.network");
    return t("errors.unexpected");
  }

  function explainPrompt(err: unknown): string {
    const kind = promptErrorOf(err);
    return kind === "cancelled" ? t("passkey.errors.cancelled") : kind === "already_registered" ? t("passkey.errors.alreadyRegistered") : t("passkey.errors.device");
  }

  if (!challenge) return null;
  if (mode.kind === "totp") return <>{error && <p role="alert" className="mb-3 text-[var(--text-small)] text-[var(--color-danger-700)]">{error}</p>}<MfaStep /></>;
  if (mode.kind === "probing") return <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]" aria-live="polite">{t("passkey.preparing")}</p>;

  async function verifyWithPasskey() {
    if (!challenge || mode.kind !== "verify") return;
    setBusy(true);
    setError(null);
    let response;
    try {
      response = await signWithPasskey(mode.options);
    } catch (err) {
      setError(explainPrompt(err));
      setBusy(false);
      // A new challenge for the next try (the used one may be consumed).
      authApi.passkeyLoginOptions(challenge.challengeToken).then((options) => setMode({ kind: "verify", options })).catch(() => undefined);
      return;
    }
    try {
      const result = await authApi.passkeyLoginVerify(challenge.challengeToken, response);
      if (result.recoveryCodes?.length) setMode({ kind: "codes", session: result, recoveryCodes: result.recoveryCodes });
      else await completeMfaLogin(result);
    } catch (err) {
      setError(explain(err));
      authApi.passkeyLoginOptions(challenge.challengeToken).then((options) => setMode({ kind: "verify", options })).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  async function verifyWithRecovery(e: FormEvent) {
    e.preventDefault();
    if (!challenge) return;
    setBusy(true);
    setError(null);
    try {
      await completeMfaLogin(await authApi.verifyMfa(challenge.challengeToken, { recoveryCode: recoveryCode.trim() }));
    } catch (err) {
      setError(explain(err));
    } finally {
      setBusy(false);
    }
  }

  async function enroll(e: FormEvent) {
    e.preventDefault();
    if (!challenge || mode.kind !== "enroll") return;
    setBusy(true);
    setError(null);
    let response;
    try {
      response = await createPasskey(mode.enroll.options);
    } catch (err) {
      setError(explainPrompt(err));
      setBusy(false);
      return;
    }
    try {
      const result = await authApi.passkeyEnrollVerify(challenge.challengeToken, emailCode.replace(/\s/g, ""), response, label.trim() || t("passkey.defaultLabel"));
      if (result.status === "pending_approval" || !result.token) setMode({ kind: "pending" });
      else setMode({ kind: "codes", session: result as authApi.LoginResult, recoveryCodes: result.recoveryCodes ?? [] });
    } catch (err) {
      setError(explain(err));
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    if (mode.kind !== "codes") return;
    setBusy(true);
    try {
      await completeMfaLogin(mode.session);
    } catch (err) {
      setError(explain(err));
      setBusy(false);
    }
  }

  const back = (
    <button type="button" className="min-h-11 text-[var(--text-small)] text-[var(--color-text-secondary)] underline-offset-4 hover:underline" onClick={cancelMfa}>
      {t("mfa.back")}
    </button>
  );
  const errorLine = error && <p role="alert" className="text-[var(--text-small)] text-[var(--color-danger-700)]">{error}</p>;

  if (mode.kind === "codes") {
    return (
      <div className="flex flex-col gap-4" data-ui="passkey-recovery-codes">
        <RecoveryCodesList codes={mode.recoveryCodes} />
        {errorLine}
        <Button size="lg" fullWidth loading={busy} onClick={() => void finish()}>{t("mfa.recovery.saved")}</Button>
      </div>
    );
  }

  if (mode.kind === "pending") {
    return (
      <div className="flex flex-col gap-4" data-ui="passkey-pending-approval">
        <h2 className="font-display text-lg text-[var(--color-text-primary)]">{t("passkey.pending.title")}</h2>
        <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{t("passkey.pending.body")}</p>
        {back}
      </div>
    );
  }

  if (mode.kind === "enroll") {
    return (
      <form className="flex flex-col gap-4" onSubmit={(e) => void enroll(e)} data-ui="passkey-enroll">
        <h2 className="font-display text-lg text-[var(--color-text-primary)]">{t("passkey.enroll.title")}</h2>
        <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{t("passkey.enroll.body")}</p>
        {!passkeysSupported() && <p role="alert" className="text-[var(--text-small)] text-[var(--color-danger-700)]">{t("passkey.errors.unsupportedBrowser")}</p>}
        <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{t("mfa.enroll.emailSent", { email: mode.enroll.emailCodeSentTo })}</p>
        <Input label={t("mfa.emailCode")} name="email-code" autoComplete="off" inputMode="numeric" pattern={"\\d{8}"} maxLength={8} required value={emailCode} onChange={(e) => setEmailCode(e.target.value)} />
        <Input label={t("passkey.label")} name="passkey-label" autoComplete="off" maxLength={60} placeholder={t("passkey.labelHint")} value={label} onChange={(e) => setLabel(e.target.value)} />
        {errorLine}
        <Button type="submit" size="lg" fullWidth loading={busy} disabled={!passkeysSupported()}>{t("passkey.enroll.submit")}</Button>
        {back}
      </form>
    );
  }

  // verify
  return (
    <div className="flex flex-col gap-4" data-ui="passkey-verify">
      <h2 className="font-display text-lg text-[var(--color-text-primary)]">{t("mfa.verify.title")}</h2>
      {!useRecovery ? (
        <>
          <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{t("passkey.verify.body")}</p>
          {!passkeysSupported() && <p role="alert" className="text-[var(--text-small)] text-[var(--color-danger-700)]">{t("passkey.errors.unsupportedBrowser")}</p>}
          {errorLine}
          <Button size="lg" fullWidth loading={busy} disabled={!passkeysSupported()} onClick={() => void verifyWithPasskey()}>{t("passkey.verify.submit")}</Button>
        </>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={(e) => void verifyWithRecovery(e)}>
          <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{t("mfa.verify.recoveryBody")}</p>
          <Input label={t("mfa.recoveryCode")} name="recovery-code" autoComplete="off" maxLength={20} required value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)} />
          {errorLine}
          <Button type="submit" size="lg" fullWidth loading={busy}>{t("mfa.verify.submit")}</Button>
        </form>
      )}
      <button type="button" className="min-h-11 text-[var(--text-small)] font-medium text-[var(--color-navy-700)] underline-offset-4 hover:underline" onClick={() => { setUseRecovery(!useRecovery); setRecoveryCode(""); setError(null); }}>
        {useRecovery ? t("passkey.verify.useKey") : t("passkey.verify.useRecovery")}
      </button>
      {back}
    </div>
  );
}
