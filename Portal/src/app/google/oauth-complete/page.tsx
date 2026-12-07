"use client";

import { Suspense, useEffect, useState, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { STATUS_ICONS } from "@/src/config/icons";
import { settingsHref } from "@/src/config/navigation";
import { OAUTH_POPUP_CHANNEL_KEY, OAUTH_REDIRECT_KEY } from "@/src/hooks/useGoogleOAuthPopup";
import { OAUTH_RETURN_PATHS, type OAuthCompletionResult } from "@/src/types/Google";
import { useTranslations } from "next-intl";

function notifyCompletion(message: OAuthCompletionResult & { type: string }) {
  let notified = false;
  try {
    const name = sessionStorage.getItem(OAUTH_POPUP_CHANNEL_KEY);
    sessionStorage.removeItem(OAUTH_POPUP_CHANNEL_KEY);
    if (name && typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(name);
      channel.postMessage(message);
      channel.close();
      notified = true;
    }
  } catch { /* The opener remains the fallback when storage or channels are unavailable. */ }
  if (window.opener) {
    window.opener.postMessage(message, window.location.origin);
    notified = true;
  }
  // Defer close so the parent can process the message first.
  if (notified) setTimeout(() => window.close(), 150);
}

function GoogleOAuthCompleteContent() {
  const t = useTranslations("GoogleOAuth");
  const router = useRouter();
  const searchParams = useSearchParams();
  const [ status, setStatus ] = useState<"loading" | "success" | "error">("loading");
  const [ errorMessage, setErrorMessage ] = useState<string | null>(null);
  const notifiedRef = useRef(false);
  const [ redirectFlow, setRedirectFlow ] = useState(false);

  const success = searchParams.get("success");
  const error = searchParams.get("error");
  const requestedPath = searchParams.get("returnPath");
  const rp = requestedPath && OAUTH_RETURN_PATHS.includes(requestedPath) ? requestedPath : null;

  useEffect(() => {
    if (notifiedRef.current) return;

    const isResult = success === "true" || success === "false" || !!error;
    let wasRedirect = false;
    if (isResult) {
      try {
        wasRedirect = sessionStorage.getItem(OAUTH_REDIRECT_KEY) === "1";
        sessionStorage.removeItem(OAUTH_REDIRECT_KEY);
      } catch {}
    }
    const redirected = wasRedirect && !window.opener;
    if (redirected) setRedirectFlow(true);

    if (success === "true") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStatus("success");
      notifiedRef.current = true;
      const message = {
        type: "GOOGLE_OAUTH_COMPLETE",
        success: true,
        returnPath: rp ?? undefined,
      };
      if (redirected) {
        router.replace(rp ?? settingsHref("integrations"));
      } else {
        notifyCompletion(message);
      }
    } else if (success === "false" || error) {
      setStatus("error");
      notifiedRef.current = true;
      const key = `errors.${error ?? ""}`;
      const msg = t.has(key as "errors.callback_failed") ? t(key as "errors.callback_failed") : t("errors.callback_failed");
      setErrorMessage(msg);
      const message = {
        type: "GOOGLE_OAUTH_COMPLETE",
        success: false,
        error: msg,
      };
      notifyCompletion(message);
    }
  }, [ success, error, rp, router, t ]);

  if (status === "loading") {
    return (
      <div className="page-container" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "50vh" }}>
        <div className="card" style={{ textAlign: "center", padding: 40 }}>
          <div className="spinner" style={{ margin: "0 auto 16px" }} />
          <p style={{ color: "var(--c-gray-500)" }}>{t("connecting")}</p>
        </div>
      </div>
    );
  }

  if (status === "success") {
    return (
      <div className="page-container" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "50vh" }}>
        <div className="card" style={{ textAlign: "center", padding: 40, maxWidth: 400 }}>
          <STATUS_ICONS.success size={48} style={{ color: "var(--c-success)", marginBottom: 16 }} />
          <h2 style={{ marginBottom: 8 }}>{t("connected")}</h2>
          {redirectFlow ? (
            <p style={{ color: "var(--c-gray-500)" }}>{t("returning")}</p>
          ) : (
            <>
              <p style={{ color: "var(--c-gray-500)", marginBottom: 24 }}>
                {t("canClose")}
              </p>
              <button
                onClick={() => window.close()}
                className="btn-primary"
                style={{ width: "100%" }}
              >
                {t("closeWindow")}
              </button>
            </>
          )}
          {rp && !redirectFlow && (
            <p style={{ marginTop: 16, fontSize: 14, color: "var(--c-gray-400)" }}>
              {t.rich("returningTo", { path: rp, b: (chunks) => <strong>{chunks}</strong> })}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="page-container" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "50vh" }}>
      <div className="card" style={{ textAlign: "center", padding: 40, maxWidth: 400 }}>
        <STATUS_ICONS.danger size={48} style={{ color: "var(--c-error)", marginBottom: 16 }} />
        <h2 style={{ marginBottom: 8 }}>{t("failed")}</h2>
        <p style={{ color: "var(--c-gray-500)", marginBottom: 24 }}>
          {errorMessage}
        </p>
        <button
          onClick={() => {
            if (redirectFlow) {
              router.replace(rp ?? settingsHref("integrations"));
            } else if (rp) {
              router.push(rp);
            } else {
              window.close();
            }
          }}
          className="btn-primary"
          style={{ width: "100%", marginBottom: 12 }}
        >
          {rp || redirectFlow ? t("backToApp") : t("closeWindow")}
        </button>
        {!redirectFlow && (
          <button
            onClick={() => window.close()}
            className="btn-secondary"
            style={{ width: "100%" }}
          >
            {t("closeWindow")}
          </button>
        )}
      </div>
    </div>
  );
}

export default function GoogleOAuthCompletePage() {
  const t = useTranslations("GoogleOAuth");
  return (
    <Suspense fallback={(
      <div className="page-container" role="status" aria-live="polite" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "50vh" }}>
        <div className="card" style={{ textAlign: "center", padding: 40 }}>
          <div className="spinner" style={{ margin: "0 auto 16px" }} />
          <p style={{ color: "var(--c-gray-500)" }}>{t("connecting")}</p>
        </div>
      </div>
    )}>
      <GoogleOAuthCompleteContent />
    </Suspense>
  );
}
