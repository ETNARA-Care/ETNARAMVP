import { useTranslation } from "react-i18next";

/** The 10 one-time recovery codes, shown once. Never stored in the browser. */
export function RecoveryCodesList({ codes }: { codes: string[] }) {
  const { t } = useTranslation("auth");
  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-display text-lg text-[var(--color-text-primary)]">{t("mfa.recovery.title")}</h2>
      <p className="text-[var(--text-small)] text-[var(--color-text-secondary)]">{t("passkey.recovery.body")}</p>
      <ul className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--color-border)] p-3 font-mono text-sm">
        {codes.map((c) => <li key={c}>{c}</li>)}
      </ul>
    </div>
  );
}
