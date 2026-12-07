"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuthContext } from "@/src/providers/AuthContext";
import { STATUS_ICONS } from "@/src/config/icons";
import { sameOriginPath } from "@/src/utils/sameOriginPath";
import { Eye, EyeOff } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { CookieLanguageSwitcher } from "@/src/components/LanguageSwitcher";

function LoginForm() {
  const t = useTranslations("Login");
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, loading, error, isAuthenticated, initializing, verifySession } =
    useAuthContext();

  const [ email, setEmail ] = useState("");
  const [ password, setPassword ] = useState("");
  const [ showPassword, setShowPassword ] = useState(false);

  const redirectTo = sameOriginPath(searchParams.get("from")) ?? "/dashboard";

  // The remembered user may outlive the session (the layout survives a proxy redirect here), and
  // trusting it would send the user straight back into that redirect, so confirm the session first.
  useEffect(() => {
    if (initializing || !isAuthenticated) return;
    let cancelled = false;
    void verifySession().then((valid) => {
      if (valid && !cancelled) router.replace(redirectTo);
    });
    return () => { cancelled = true; };
  }, [ initializing, isAuthenticated, router, redirectTo, verifySession ]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await login(email, password);
      router.push(redirectTo);
    } catch { }
  }

  if (initializing) return null;

  return (
    <div className="login-shell">
      <div className="login-card fade-in">
        <div className="login-card__header">
          <Image
            src="/favicon.ico"
            alt="Patient Nova"
            width={76}
            height={76}
            style={{ borderRadius: "var(--r-lg)" }}
          />
          <h1 className="login-card__title">PatientNova</h1>
          <p className="login-card__subtitle">{t("subtitle")}</p>
        </div>

        <form className="login-card__form" onSubmit={handleSubmit} noValidate>
          <label className="form-label">
            {t("email")}
            <input
              className="form-input"
              type="email"
              name="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              data-testid="login-email-input"
            />
          </label>

          <label className="form-label">
            {t("password")}
            <div className="password-wrapper">
              <input
                className="form-input"
                type={showPassword ? "text" : "password"}
                name="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                data-testid="login-password-input"
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={
                  showPassword ? t("hidePassword") : t("showPassword")
                }
                tabIndex={-1}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </label>

          {error && (
            <div className="login-card__error" role="alert" style={{ display: "flex", alignItems: "center", gap: 6 }} data-testid="login-error-alert">
              <STATUS_ICONS.warning size={14} />{" "}
              {t("wrong")}
            </div>
          )}

          <button
            type="submit"
            className="btn-primary login-card__submit"
            disabled={loading || !email || !password}
            data-testid="login-submit-button"
          >
            {loading ? t("signingIn") : t("signIn")}
          </button>

          <button
            type="button"
            className="btn-secondary login-card__submit"
            onClick={() => router.push("/")}
          >
            {t("backHome")}
          </button>
        </form>
        <CookieLanguageSwitcher testId="login-language-switcher" />
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
