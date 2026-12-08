import { useAuthContext } from "@/src/providers/AuthContext";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { useFocusTrap } from "@/src/hooks/useFocusTrap";
import { ACTION_ICONS, STATUS_ICONS } from "@/src/config/icons";
import { useTranslations } from "next-intl";

export function LoginModal({ onClose }: { onClose: () => void }) {
  const tCommon = useTranslations("Common");
  const t = useTranslations("Modals");
  const { login, loading, error } = useAuthContext();
  const router = useRouter();
  const { ref: trapRef, handleKeyDown: trapKeyDown } =
    useFocusTrap<HTMLDivElement>(onClose);

  const [ email, setEmail ] = useState("");
  const [ password, setPassword ] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await login(email, password);
      router.push("/dashboard");
    } catch {
      // error is managed by AuthContext
    }
  }
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [ onClose ]);

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t("login.label")}
      ref={trapRef}
      onKeyDown={trapKeyDown}
      data-testid="login-modal-overlay"
    >
      <div
        className="modal-panel modal-panel--sm fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <div className="landing-modal-title">
              {t("login.title")}
            </div>
            <div className="landing-modal-subtitle">{t("login.welcomeBack")}</div>
          </div>
          <button className="btn-close" onClick={onClose} aria-label={tCommon("close")} data-testid="login-modal-close-button">
            <ACTION_ICONS.close size={16} />
          </button>
        </div>
        <form
          style={{ display: "flex", flexDirection: "column", gap: 16 }}
          onSubmit={handleSubmit}
          noValidate
        >
          <label className="form-label">
            {t("login.email")}
            <input
              className="form-input"
              type="email"
              name="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              autoFocus
              required
              data-testid="login-modal-email-input"
            />
          </label>

          <label className="form-label">
            {t("login.password")}
            <input
              className="form-input"
              type="password"
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              data-testid="login-modal-password-input"
            />
          </label>

          {error && (
            <div className="login-card__error" style={{ display: "flex", alignItems: "center", gap: 6 }} data-testid="login-modal-error-alert">
              <STATUS_ICONS.warning size={14} />{" "}
              {t("login.wrong")}
            </div>
          )}

          <button
            type="submit"
            className="btn-primary login-card__submit"
            style={{ marginTop: 4 }}
            disabled={loading || !email || !password}
            data-testid="login-modal-submit-button"
          >
            {loading ? t("login.signingIn") : t("login.label")}
          </button>
        </form>
      </div>
    </div>
  );
}
