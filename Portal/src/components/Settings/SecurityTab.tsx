import { useChangePassword } from "@/src/api/auth/useChangePassword";
import { mutationErrorMessage } from "@/src/api/base/useApiMutation";
import { SuccessBanner } from "@/src/components/Info/SuccessBanner";
import { FieldError, InlineError } from "@/src/components/Info/InlineError";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useAuthContext } from "@/src/providers/AuthContext";
import { fmtDateTime } from "@/src/utils/TimeUtils";
import { useState } from "react";
import { SettingsSection } from "./SettingsSection";
import { PasswordRules, meetsPasswordRules } from "./PasswordRules";
import { useTranslations } from "next-intl";
import { apiFallback } from "@/src/api/base/errorMessages";

export function SecurityTab() {
  const t = useTranslations("Settings.security");
  const { user, refreshUser } = useAuthContext();
  const timezone = useDisplayTimezone();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const { changePassword, loading: saving } = useChangePassword();
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rulesOk = meetsPasswordRules(next);
  const mismatch = confirm.length > 0 && next !== confirm;
  const canSubmit =
    current && next && confirm && rulesOk && !mismatch && !saving;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSuccess(false);
    setError(null);
    try {
      await changePassword(current, next);
      setCurrent("");
      setNext("");
      setConfirm("");
      setSuccess(true);
      setTimeout(() => setSuccess(false), 5000);
      void refreshUser();
    } catch (err) {
      setError(mutationErrorMessage(err, apiFallback("changePassword")));
    }
  }

  return (
    <div className="settings-stack">
      <SettingsSection
        title={t("password")}
        description={
          user?.lastPasswordChange ? (
            <span data-testid="security-last-password-change">
              {t("lastChange", { date: fmtDateTime(user.lastPasswordChange, timezone) })}
            </span>
          ) : undefined
        }
      >
        <form className="form-stack" onSubmit={handleSubmit}>
          <label className="form-label">
            {t("current")}
            <input
              className="form-input"
              type="password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              autoComplete="current-password"
              data-testid="security-current-password-input"
              required
            />
          </label>
          <label className="form-label">
            {t("new")}
            <input
              className="form-input"
              type="password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              autoComplete="new-password"
              aria-describedby={next.length > 0 ? "security-password-rules" : undefined}
              data-testid="security-new-password-input"
              required
            />
          </label>
          <label className="form-label">
            {t("confirm")}
            <input
              className="form-input"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              style={mismatch ? { borderColor: "var(--c-error)" } : undefined}
              aria-invalid={mismatch || undefined}
              aria-describedby={mismatch ? "security-confirm-error" : undefined}
              data-testid="security-confirm-password-input"
              required
            />
            {mismatch && <FieldError id="security-confirm-error" message={t("mismatch")} />}
          </label>
          {next.length > 0 && <PasswordRules password={next} id="security-password-rules" />}
          {error && <InlineError message={error} />}
          {success && (
            <SuccessBanner message={t("updated")} />
          )}
          <div
            style={{
              display: "flex",
              justifyContent: "flex-start",
              marginTop: 4,
            }}
          >
            <button
              type="submit"
              className="btn-primary"
              disabled={!canSubmit}
            >
              {saving ? t("updating") : t("change")}
            </button>
          </div>
        </form>
      </SettingsSection>
    </div>
  );
}
