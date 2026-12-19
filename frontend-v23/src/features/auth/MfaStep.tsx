import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import QRCode from "qrcode";
import { Button, Input } from "@/components/ui";
import { useAuth } from "@/auth/AuthProvider";
import * as authApi from "@/api/auth";
import type { ApiError } from "@/api/client";

/**
 * DUET-B-004: segundo paso del inicio de sesión.
 * - "verify": código de 6 dígitos de la app autenticadora, o un código de recuperación.
 * - "enroll": cuentas de plataforma o de administración de agencia que aún no tienen app:
 *   QR + clave, el código de 8 dígitos que llega al correo de la cuenta (prueba de que es la
 *   dueña, verificación A O-1), primer código de la app, y los 10 códigos de recuperación
 *   (se muestran UNA vez).
 * - Teléfono perdido: en "verify", con un código de recuperación y la casilla "Perdí el teléfono",
 *   se configura una app nueva (mismo QR + código del correo); los códigos viejos dejan de valer.
 * Nada de esto se guarda en el navegador: el secreto y los códigos viven solo en memoria.
 */
export function MfaStep() {
  const { pendingMfa, completeMfaLogin, cancelMfa } = useAuth();
  const { t } = useTranslation("auth");
  const [code, setCode] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [lostPhone, setLostPhone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<authApi.MfaEnrollment | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [issued, setIssued] = useState<{ session: authApi.LoginResult; recoveryCodes: string[] } | null>(null);
  // C-1: el código de recuperación con el que empezó el cambio de app; la confirmación lo vuelve a enviar.
  const [replacementRecoveryCode, setReplacementRecoveryCode] = useState("");

  const challenge = pendingMfa;
  const purpose = challenge?.mfa;
  // "replace": cambio de app tras un código de recuperación; se ve como la inscripción.
  const replacing = purpose === "verify" && lostPhone && !!enrollment;
  const enrollView = purpose === "enroll" || replacing;

  function explain(err: unknown) {
    const e = err as ApiError;
    if (e.code === "MFA_CHALLENGE_INVALID") return t("mfa.errors.expired");
    if (e.code === "INVALID_MFA_CODE") return t("mfa.errors.wrongCode");
    if (e.code === "INVALID_EMAIL_CODE") return t("mfa.errors.wrongEmailCode");
    if (e.code === "MFA_EMAIL_CODE_EXPIRED" || e.code === "MFA_ENROLLMENT_NOT_STARTED") return t("mfa.errors.emailExpired");
    if (e.code === "MFA_EMAIL_UNAVAILABLE") return t("mfa.errors.emailUnavailable");
    if (e.code === "MFA_EMAIL_REQUIRED") return t("mfa.errors.emailRequired");
    if (e.status === 429) return t("mfa.errors.locked");
    if (e.status === 503) return t("mfa.errors.notConfigured");
    if (e.isNetworkError || e.status === 0) return t("errors.network");
    return t("errors.unexpected");
  }

  useEffect(() => {
    if (!challenge || purpose !== "enroll" || enrollment) return;
    let cancelled = false;
    authApi.startMfaEnrollment(challenge.challengeToken)
      .then(async (result) => {
        if (cancelled) return;
        setEnrollment(result);
        setQr(await QRCode.toDataURL(result.otpauthUri, { errorCorrectionLevel: "M", margin: 2, width: 240 }));
      })
      .catch((err) => { if (!cancelled) setError(explain(err)); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challenge, purpose]);

  if (!challenge) return null;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!challenge) return;
    setSubmitting(true);
    setError(null);
    try {
      if (replacing) {
        const result = await authApi.confirmMfaReplacement(challenge.challengeToken, code.replace(/\s/g, ""), emailCode.replace(/\s/g, ""), replacementRecoveryCode);
        setReplacementRecoveryCode("");
        setIssued({ session: result, recoveryCodes: result.recoveryCodes });
      } else if (purpose === "verify" && useRecovery && lostPhone) {
        const recoveryCode = code.trim();
        const result = await authApi.startMfaReplacement(challenge.challengeToken, recoveryCode);
        setReplacementRecoveryCode(recoveryCode);
        setEnrollment(result);
        setCode("");
        setQr(await QRCode.toDataURL(result.otpauthUri, { errorCorrectionLevel: "M", margin: 2, width: 240 }));
      } else if (purpose === "verify") {
        const proof = useRecovery ? { recoveryCode: code.trim() } : { code: code.replace(/\s/g, "") };
        const session = await authApi.verifyMfa(challenge.challengeToken, proof);
        await completeMfaLogin(session);
      } else {
        const result = await authApi.confirmMfaEnrollment(challenge.challengeToken, code.replace(/\s/g, ""), emailCode.replace(/\s/g, ""));
        setIssued({ session: result, recoveryCodes: result.recoveryCodes });
      }
    } catch (err) {
      setError(explain(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function finishEnrollment() {
    if (!issued) return;
    setSubmitting(true);
    try {
      await completeMfaLogin(issued.session);
    } catch (err) {
      setError(explain(err));
      setSubmitting(false);
    }
  }

  if (issued) {
    return (
      <div className="flex flex-col gap-4" data-ui="mfa-recovery-codes">
        <h2 className="font-display text-lg text-[var(--color-text-primary)]">{t("mfa.recovery.title")}</h2>
        <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{t("mfa.recovery.body")}</p>
        <ul className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--color-border)] p-3 font-mono text-sm">
          {issued.recoveryCodes.map((c) => <li key={c}>{c}</li>)}
        </ul>
        {error && <p role="alert" className="text-[var(--text-small)] text-[var(--color-danger-700)]">{error}</p>}
        <Button size="lg" fullWidth loading={submitting} onClick={() => void finishEnrollment()}>{t("mfa.recovery.saved")}</Button>
      </div>
    );
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={onSubmit} data-ui={`mfa-${replacing ? "replace" : purpose}`}>
      <h2 className="font-display text-lg text-[var(--color-text-primary)]">{replacing ? t("mfa.replace.title") : purpose === "enroll" ? t("mfa.enroll.title") : t("mfa.verify.title")}</h2>
      {enrollView ? (
        <>
          <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{replacing ? t("mfa.replace.body") : t("mfa.enroll.body")}</p>
          {qr && <img src={qr} alt={t("mfa.enroll.qrAlt")} width={200} height={200} className="mx-auto rounded-xl bg-white p-2" />}
          {enrollment && (
            <p className="text-center text-[var(--text-caption)] text-[var(--color-text-secondary)]">
              {t("mfa.enroll.manual")} <span className="break-all font-mono text-[var(--color-text-primary)]">{enrollment.secret.replace(/(.{4})/g, "$1 ").trim()}</span>
            </p>
          )}
          {enrollment && (
            <>
              <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{t("mfa.enroll.emailSent", { email: enrollment.emailCodeSentTo })}</p>
              <Input
                label={t("mfa.emailCode")}
                name="email-code"
                autoComplete="off"
                inputMode="numeric"
                pattern={"\\d{8}"}
                maxLength={8}
                required
                value={emailCode}
                onChange={(e) => setEmailCode(e.target.value)}
              />
            </>
          )}
        </>
      ) : (
        <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{useRecovery ? t("mfa.verify.recoveryBody") : t("mfa.verify.body")}</p>
      )}
      <Input
        label={useRecovery && !replacing ? t("mfa.recoveryCode") : t("mfa.code")}
        name="one-time-code"
        autoComplete="one-time-code"
        inputMode={useRecovery && !replacing ? "text" : "numeric"}
        pattern={useRecovery && !replacing ? undefined : "\\d{6}"}
        maxLength={useRecovery && !replacing ? 20 : 6}
        required
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />
      {purpose === "verify" && useRecovery && !replacing && (
        <label className="flex min-h-11 items-center gap-2 text-[var(--text-small)] text-[var(--color-text-secondary)]">
          <input type="checkbox" checked={lostPhone} onChange={(e) => setLostPhone(e.target.checked)} />
          {t("mfa.replace.lostPhone")}
        </label>
      )}
      {error && <p role="alert" className="text-[var(--text-small)] text-[var(--color-danger-700)]">{error}</p>}
      <Button type="submit" size="lg" fullWidth loading={submitting} disabled={purpose === "enroll" && !enrollment}>
        {enrollView ? t("mfa.enroll.submit") : useRecovery && lostPhone ? t("mfa.replace.start") : t("mfa.verify.submit")}
      </Button>
      {purpose === "verify" && !replacing && (
        <button type="button" className="min-h-11 text-[var(--text-small)] font-medium text-[var(--color-navy-700)] underline-offset-4 hover:underline" onClick={() => { setUseRecovery(!useRecovery); setLostPhone(false); setCode(""); setError(null); }}>
          {useRecovery ? t("mfa.verify.useApp") : t("mfa.verify.useRecovery")}
        </button>
      )}
      <button type="button" className="min-h-11 text-[var(--text-small)] text-[var(--color-text-secondary)] underline-offset-4 hover:underline" onClick={cancelMfa}>
        {t("mfa.back")}
      </button>
    </form>
  );
}
