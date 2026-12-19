import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, KeyRound, ShieldCheck } from "lucide-react";
import { Button, Card, Input, Select } from "@/components/ui";
import { getToken } from "@/auth/token";
import * as authApi from "@/api/auth";
import type { ApiError } from "@/api/client";
import { createPasskey, passkeysSupported, promptErrorOf, signWithPasskey } from "@/features/auth/webauthn";
import { RecoveryCodesList } from "@/features/auth/RecoveryCodesList";
import type esAuth from "@/i18n/locales/es/auth.json";

/**
 * 3B-P · Security: the account's own passkeys, and (for approvers) pending first-key approvals.
 *
 * - Adding the first key asks for the password; adding another, or removing one, asks for a fresh check with an
 *   existing key (or a recovery code). The backend decides every rule (pilot list, approvals, last key…).
 * - Approvers approve other people's first keys only after verifying with their own passkey in the last 10
 *   minutes (finding B); the identity check (phone, video, in person) is recorded.
 * - Everything is read from the backend on every visit; nothing is cached or stored in the browser.
 * With a backend that has no passkeys (404) the page says so and offers nothing.
 */
type Load = { kind: "loading" } | { kind: "unavailable" } | { kind: "error" } | { kind: "ready"; status: authApi.MyMfaStatus; keys: authApi.MyPasskey[] };

export function SecurityPage() {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const token = getToken() ?? "";
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [password, setPassword] = useState("");
  const [label, setLabel] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [needStepUp, setNeedStepUp] = useState<null | (() => Promise<void>)>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [approvals, setApprovals] = useState<authApi.PendingApproval[] | "hidden" | "locked">("hidden");
  const [method, setMethod] = useState<authApi.ApprovalMethod>("video");

  const refresh = useCallback(async () => {
    try {
      const status = await authApi.getMyMfa(token);
      if (!status.passkeys) { setLoad({ kind: "unavailable" }); return; }
      const { passkeys } = await authApi.listMyPasskeys(token);
      setLoad({ kind: "ready", status, keys: passkeys });
    } catch (err) {
      setLoad((err as ApiError).status === 404 ? { kind: "unavailable" } : { kind: "error" });
    }
    try {
      setApprovals((await authApi.listPendingApprovals(token)).pending);
    } catch (err) {
      const e = err as ApiError;
      // 401: an approver who has not verified with a passkey in the last 10 minutes. 403/404: not an approver.
      setApprovals(e.status === 401 ? "locked" : "hidden");
    }
  }, [token]);

  useEffect(() => { void refresh(); }, [refresh]);

  function explain(err: unknown): string {
    const e = err as ApiError;
    const known: Record<string, `passkey.errors.${keyof typeof esAuth.passkey.errors}` | "errors.invalidCredentials"> = {
      MFA_ENROLLMENT_NOT_OPEN: "passkey.errors.notOpen",
      MFA_LAST_FACTOR: "passkey.errors.lastKey",
      MFA_FIRST_KEY_COOLDOWN: "passkey.errors.cooldown",
      MFA_TOO_MANY_KEYS: "passkey.errors.tooMany",
      INVALID_CREDENTIALS: "errors.invalidCredentials",
      INVALID_MFA_CODE: "passkey.errors.rejected",
      WEBAUTHN_CHALLENGE_INVALID: "passkey.errors.challenge",
      MFA_SELF_APPROVAL: "passkey.errors.selfApproval",
      MFA_APPROVER_WITHOUT_KEY: "passkey.errors.approverWithoutKey",
      MFA_NOT_APPROVER: "passkey.errors.notApprover",
      MFA_APPROVAL_NOT_PENDING: "passkey.errors.notPending",
      MFA_APPROVAL_NOT_FOUND: "passkey.errors.notPending",
      MFA_KEY_NOT_FOUND: "passkey.errors.keyGone",
      MFA_PASSKEYS_NOT_CONFIGURED: "passkey.errors.notConfigured",
    };
    if (e?.code && known[e.code]) return t(known[e.code]);
    if (e?.status === 429) return t("mfa.errors.locked");
    if (e?.isNetworkError || e?.status === 0) return t("errors.network");
    const prompt = promptErrorOf(err);
    if (!e?.status && prompt === "cancelled") return t("passkey.errors.cancelled");
    if (!e?.status && prompt === "already_registered") return t("passkey.errors.alreadyRegistered");
    return t("errors.unexpected");
  }

  /** Runs an action; if the backend asks for a fresh check (401 MFA_STEP_UP_REQUIRED), asks for it and retries. */
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } catch (err) {
      if ((err as ApiError).code === "MFA_STEP_UP_REQUIRED") setNeedStepUp(() => action);
      else setMessage({ tone: "error", text: explain(err) });
    } finally {
      setBusy(false);
    }
  }

  async function stepUpWithKey() {
    const retry = needStepUp;
    await run(async () => {
      const options = await authApi.stepUpOptions(token);
      await authApi.stepUpWithPasskey(token, await signWithPasskey(options));
      setNeedStepUp(null);
      if (retry) await retry();
      await refresh();
    });
  }

  async function stepUpWithCode(e: FormEvent) {
    e.preventDefault();
    const retry = needStepUp;
    await run(async () => {
      await authApi.stepUpWithRecoveryCode(token, recoveryCode.trim());
      setRecoveryCode("");
      setNeedStepUp(null);
      if (retry) await retry();
      await refresh();
    });
  }

  async function addKey(e: FormEvent) {
    e.preventDefault();
    if (load.kind !== "ready") return;
    const hasKey = load.keys.some((k) => k.status === "active");
    await run(async () => {
      const options = await authApi.passkeyRegisterOptions(token, hasKey ? undefined : password);
      const result = await authApi.passkeyRegisterVerify(token, await createPasskey(options), label.trim() || t("passkey.defaultLabel"));
      setPassword("");
      setLabel("");
      if (result.recoveryCodes?.length) setCodes(result.recoveryCodes);
      setMessage({ tone: "ok", text: result.status === "pending_approval" ? t("passkey.pending.body") : t("passkey.security.added") });
      await refresh();
    });
  }

  async function removeKey(id: string) {
    await run(async () => {
      await authApi.deleteMyPasskey(token, id);
      setMessage({ tone: "ok", text: t("passkey.security.removed") });
      await refresh();
    });
  }

  async function decide(credentialId: string, approve: boolean) {
    await run(async () => {
      const { status } = await authApi.decideApproval(token, credentialId, approve, method);
      const text = !approve ? t("passkey.approvals.rejected") : status === "waiting_other_approver" ? t("passkey.approvals.waitingOther") : t("passkey.approvals.approved");
      setMessage({ tone: "ok", text });
      await refresh();
    });
  }

  const back = (
    <button type="button" onClick={() => navigate(-1)} className="inline-flex min-h-11 items-center gap-2 text-[var(--text-small)] text-[var(--color-text-secondary)] hover:underline">
      <ArrowLeft size={16} aria-hidden /> {t("passkey.security.back")}
    </button>
  );

  return (
    <main className="mx-auto flex w-full max-w-[720px] flex-col gap-[var(--spacing-md)] px-[var(--spacing-md)] py-8" data-ui="security-page">
      {back}
      <h1 className="font-display text-2xl text-[var(--color-text-primary)]">{t("passkey.security.title")}</h1>
      {load.kind === "loading" && <p aria-live="polite" className="text-[var(--color-text-secondary)]">{t("passkey.preparing")}</p>}
      {load.kind === "unavailable" && <Card className="p-5"><p className="text-[var(--color-text-secondary)]">{t("passkey.security.unavailable")}</p></Card>}
      {load.kind === "error" && <Card className="p-5"><p role="alert" className="text-[var(--color-danger-700)]">{t("errors.unexpected")}</p></Card>}
      {message && <p role={message.tone === "error" ? "alert" : "status"} className={`text-[var(--text-small)] ${message.tone === "error" ? "text-[var(--color-danger-700)]" : "text-[var(--color-text-primary)]"}`}>{message.text}</p>}

      {codes && (
        <Card className="flex flex-col gap-3 p-5" data-ui="security-recovery-codes">
          <RecoveryCodesList codes={codes} />
          <Button variant="secondary" onClick={() => setCodes(null)}>{t("passkey.security.codesSaved")}</Button>
        </Card>
      )}

      {needStepUp && (
        <Card className="flex flex-col gap-3 p-5" data-ui="security-step-up">
          <h2 className="font-display text-lg">{t("passkey.stepUp.title")}</h2>
          <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{t("passkey.stepUp.body")}</p>
          <Button loading={busy} disabled={!passkeysSupported()} onClick={() => void stepUpWithKey()} icon={<KeyRound size={16} aria-hidden />}>{t("passkey.verify.submit")}</Button>
          <form className="flex flex-col gap-2" onSubmit={(e) => void stepUpWithCode(e)}>
            <Input label={t("mfa.recoveryCode")} name="step-up-recovery" autoComplete="off" maxLength={20} value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)} />
            <Button type="submit" variant="secondary" loading={busy} disabled={!recoveryCode.trim()}>{t("passkey.stepUp.useCode")}</Button>
          </form>
          <Button variant="ghost" onClick={() => setNeedStepUp(null)}>{t("passkey.stepUp.cancel")}</Button>
        </Card>
      )}

      {load.kind === "ready" && (
        <>
          <Card className="flex flex-col gap-3 p-5" data-ui="security-passkeys">
            <h2 className="flex items-center gap-2 font-display text-lg"><ShieldCheck size={18} aria-hidden /> {t("passkey.security.keys")}</h2>
            <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{t("passkey.security.explain")}</p>
            {load.keys.length === 0 && <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{t("passkey.security.none")}</p>}
            <ul className="flex flex-col divide-y divide-[var(--color-border)]">
              {load.keys.map((k) => (
                <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-[var(--color-text-primary)]">{k.label}</span>
                    <span className="block text-[var(--text-caption)] text-[var(--color-text-secondary)]">
                      {k.status === "pending_approval" ? t("passkey.security.pending") : k.synced ? t("passkey.security.synced") : t("passkey.security.deviceOnly")}
                      {k.lastUsedAt ? ` · ${t("passkey.security.lastUsed", { date: new Date(k.lastUsedAt).toLocaleDateString() })}` : ""}
                    </span>
                  </span>
                  {k.status === "active" && <Button variant="secondary" size="sm" loading={busy} onClick={() => void removeKey(k.id)}>{t("passkey.security.remove")}</Button>}
                </li>
              ))}
            </ul>
            <p className="text-[var(--text-caption)] text-[var(--color-text-secondary)]">{t("passkey.security.recoveryLeft", { count: load.status.recoveryCodesRemaining })}</p>
          </Card>

          <Card className="flex flex-col gap-3 p-5" data-ui="security-add-passkey">
            <h2 className="font-display text-lg">{t("passkey.security.add")}</h2>
            {!passkeysSupported() && <p role="alert" className="text-[var(--text-small)] text-[var(--color-danger-700)]">{t("passkey.errors.unsupportedBrowser")}</p>}
            <form className="flex flex-col gap-3" onSubmit={(e) => void addKey(e)}>
              {!load.keys.some((k) => k.status === "active") && (
                <Input label={t("passkey.security.password")} name="current-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              )}
              <Input label={t("passkey.label")} name="passkey-label" autoComplete="off" maxLength={60} placeholder={t("passkey.labelHint")} value={label} onChange={(e) => setLabel(e.target.value)} />
              <Button type="submit" loading={busy} disabled={!passkeysSupported()} icon={<KeyRound size={16} aria-hidden />}>{t("passkey.security.addSubmit")}</Button>
            </form>
            <p className="text-[var(--text-caption)] text-[var(--color-text-secondary)]">{t("passkey.security.promotionNotice")}</p>
          </Card>
        </>
      )}

      {approvals !== "hidden" && (
        <Card className="flex flex-col gap-3 p-5" data-ui="security-approvals">
          <h2 className="font-display text-lg">{t("passkey.approvals.title")}</h2>
          <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{t("passkey.approvals.body")}</p>
          {approvals === "locked" ? (
            <Button loading={busy} onClick={() => setNeedStepUp(() => refresh)}>{t("passkey.approvals.unlock")}</Button>
          ) : approvals.length === 0 ? (
            <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{t("passkey.approvals.none")}</p>
          ) : (
            <>
              <Select label={t("passkey.approvals.method")} value={method} onChange={(e) => setMethod(e.target.value as authApi.ApprovalMethod)}>
                <option value="video">{t("passkey.approvals.methods.video")}</option>
                <option value="phone">{t("passkey.approvals.methods.phone")}</option>
                <option value="in_person">{t("passkey.approvals.methods.in_person")}</option>
              </Select>
              <ul className="flex flex-col divide-y divide-[var(--color-border)]">
                {approvals.map((p) => (
                  <li key={p.credentialId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span className="min-w-0 text-[var(--text-small)]">
                      <span className="block font-medium">{p.label}</span>
                      <span className="block text-[var(--color-text-secondary)]">{t("passkey.approvals.requested", { date: new Date(p.requestedAt).toLocaleString() })}</span>
                    </span>
                    <span className="flex gap-2">
                      <Button size="sm" loading={busy} onClick={() => void decide(p.credentialId, true)}>{t("passkey.approvals.approve")}</Button>
                      <Button size="sm" variant="secondary" loading={busy} onClick={() => void decide(p.credentialId, false)}>{t("passkey.approvals.reject")}</Button>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      )}
    </main>
  );
}
