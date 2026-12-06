"use client";

import { useCallback, useEffect, useState } from "react";
import { useFetchGoogleConnection } from "@/src/api/google/useFetchGoogleConnection";
import { useStartGoogleOAuth } from "@/src/api/google/useStartGoogleOAuth";
import { useDisconnectGoogle } from "@/src/api/google/useDisconnectGoogle";
import { mutationErrorMessage } from "@/src/api/base/useApiMutation";
import { settingsHref } from "@/src/config/navigation";
import { useSettingsAttention } from "@/src/providers/SettingsAttentionContext";
import { useVerifyGoogleConnection } from "@/src/api/google/useVerifyGoogleConnection";
import { DETAIL_ICONS, STATUS_ICONS } from "@/src/config/icons";
import { InlineError } from "@/src/components/Info/InlineError";
import { ConfirmDialog } from "@/src/components/Modals/ConfirmDialog";
import { SettingsSection } from "./SettingsSection";
import { fmtDate, fmtTime } from "@/src/utils/TimeUtils";
import { useGoogleOAuthPopup } from "@/src/hooks/useGoogleOAuthPopup";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useTranslations } from "next-intl";

export function GoogleIntegrationTab() {
  const t = useTranslations("Settings.google");
  const timezone = useDisplayTimezone();
  const { fetchConnection, loading: loadingConnection, error: connectionError, data } = useFetchGoogleConnection();
  const { startOAuth, loading: startingOAuth, error: oauthStartError } = useStartGoogleOAuth();
  const { disconnect, loading: disconnecting } = useDisconnectGoogle();
  const { verifyConnection, loading: verifying, error: verifyError } = useVerifyGoogleConnection();

  const [ actionError, setActionError ] = useState<string | null>(null);
  const [ verifiedNotice, setVerifiedNotice ] = useState<string | null>(null);
  const [ confirmingDisconnect, setConfirmingDisconnect ] = useState(false);
  const [ dialogError, setDialogError ] = useState<string | null>(null);
  const [ disconnectPending, setDisconnectPending ] = useState(false);
  const connection = data;

  const { report } = useSettingsAttention();
  const status = connection?.status;
  useEffect(() => {
    if (status) report({ integrations: status === "expired" });
  }, [ status, report ]);

  const { openOAuth, waiting: waitingForOAuth, error: popupError } = useGoogleOAuthPopup(
    useCallback(async (result) => {
      if (result.success) {
        setActionError(null);
        await fetchConnection();
      } else {
        setActionError(result.error ?? t("connectFailed"));
      }
    }, [ fetchConnection, t ]),
  );

  const handleConnect = useCallback(async (isReconnect = false) => {
    setActionError(null);
    await openOAuth(() => startOAuth(settingsHref("integrations"), isReconnect));
  }, [ openOAuth, startOAuth ]);

  const handleDisconnect = useCallback(async () => {
    setDialogError(null);
    setDisconnectPending(true);
    try {
      await disconnect();
    } catch (cause) {
      setDialogError(mutationErrorMessage(cause, t("disconnectFailed")));
      return;
    } finally {
      setDisconnectPending(false);
    }
    setConfirmingDisconnect(false);
    await fetchConnection();
  }, [ disconnect, fetchConnection, t ]);

  const handleVerify = useCallback(async () => {
    setActionError(null);
    setVerifiedNotice(null);
    try {
      const result = await verifyConnection();
      if (result.status === "connected") setVerifiedNotice(t("verified"));
    } catch { }
    await fetchConnection();
  }, [ verifyConnection, fetchConnection, t ]);

  const isConnected = connection?.status === "connected";
  const isExpired = connection?.status === "expired";
  const connectedAt = connection?.connectedAt;
  const lastUsedAt = connection?.lastUsedAt;
  const lastCheckedAt = connection?.lastCheckedAt;
  const disconnectedAt = connection?.disconnectedAt;
  const isUnknown = !connection && !connectionError;
  const notConnected = !isUnknown && !isConnected && !isExpired && !connectionError;
  const isLoading = loadingConnection || startingOAuth || waitingForOAuth || disconnecting || verifying;
  const displayedError = actionError || popupError || oauthStartError || connectionError || verifyError;
  const at = (iso: string) => t("at", { date: fmtDate(iso, timezone), time: fmtTime(iso, timezone) });

  const heading = isUnknown
    ? t("checking")
    : connectionError
      ? t("checkFailed")
      : isConnected
        ? t("connected")
        : isExpired
          ? t("expired")
          : t("notConnected");

  const detail = isUnknown
    ? t("checkingDetail")
    : isConnected && connectedAt
      ? t("connectedOn", { when: at(connectedAt) })
      : isConnected
        ? t("connectedDetail")
        : isExpired
          ? `${t("expiredDetail")}${disconnectedAt ? t("expiredSince", { when: at(disconnectedAt) }) : ""}`
          : t("connectDetail");

  return (
    <div className="settings-stack">
      <SettingsSection
        title={t("title")}
        description={t("description")}
      >
        <div aria-live="polite" style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 24 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 12,
              background: isConnected ? "var(--c-success-bg)" : isExpired ? "var(--c-warning-surface)" : "var(--c-gray-100)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {isConnected ? (
              <STATUS_ICONS.success size={28} style={{ color: "var(--c-success)" }} />
            ) : notConnected ? (
              <STATUS_ICONS.info size={28} style={{ color: "var(--c-gray-400)" }} />
            ) : (
              <STATUS_ICONS.warning size={28} style={{ color: isExpired ? "var(--c-warning-dark)" : "var(--c-gray-400)" }} />
            )}
          </div>
          <div>
            <h4 style={{ marginBottom: 4 }} data-testid="google-connection-heading">{heading}</h4>
            <p style={{ color: "var(--c-gray-500)", fontSize: 14 }}>{detail}</p>
          </div>
        </div>

        {isConnected && (
          <div style={{ marginBottom: 16, padding: 12, background: "var(--c-gray-50)", borderRadius: 8, fontSize: 13 }}>
            <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
              <div>
                <span style={{ color: "var(--c-gray-500)" }}>{t("lastUsed")}</span>
                <strong>{lastUsedAt ? at(lastUsedAt) : t("never")}</strong>
              </div>
              <div>
                <span style={{ color: "var(--c-gray-500)" }}>{t("lastChecked")}</span>
                <strong data-testid="google-last-checked">{lastCheckedAt ? at(lastCheckedAt) : t("notChecked")}</strong>
                <button
                  type="button"
                  className="btn-text"
                  style={{ marginLeft: 10 }}
                  onClick={handleVerify}
                  disabled={isLoading}
                  data-testid="google-verify-button"
                >
                  {verifying ? t("verifying") : t("verify")}
                </button>
              </div>
            </div>
            <p aria-live="polite" data-testid="google-verified-notice" style={{ marginTop: verifiedNotice ? 6 : 0, color: "var(--c-success)" }}>
              {verifiedNotice}
            </p>
          </div>
        )}

        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          {!isUnknown && !isConnected && !isExpired && (
            <button
              className="btn-primary"
              onClick={() => handleConnect(false)}
              disabled={isLoading}
              data-testid="google-connect-button"
            >
              {startingOAuth ? t("connecting") : t("connect")}
            </button>
          )}

          {(isConnected || isExpired) && (
            <>
              <button
                className={isExpired ? "btn-primary" : "btn-secondary"}
                onClick={() => handleConnect(true)}
                disabled={isLoading}
                data-testid="google-reconnect-button"
              >
                {startingOAuth ? t("reconnecting") : t("reconnect")}
              </button>
              <button
                className="btn-danger"
                onClick={() => { setDialogError(null); setConfirmingDisconnect(true); }}
                disabled={isLoading}
                data-testid="google-disconnect-button"
              >
                {disconnecting ? t("disconnecting") : t("disconnect")}
              </button>
            </>
          )}
        </div>

        {isExpired && (
          <p style={{ marginTop: 12, color: "var(--c-gray-500)", fontSize: 13 }}>
            {t("noMeet")}
          </p>
        )}

        {displayedError && (
          <div style={{ marginTop: 12 }}><InlineError message={displayedError} /></div>
        )}
      </SettingsSection>

      {confirmingDisconnect && (
        <ConfirmDialog
          icon={DETAIL_ICONS.link}
          title={t("disconnectTitle")}
          confirmLabel={t("disconnectConfirm")}
          loadingLabel={t("disconnecting")}
          loading={disconnecting || disconnectPending}
          error={dialogError}
          testId="google-disconnect-dialog"
          onClose={() => {
            if (disconnectPending) return;
            setConfirmingDisconnect(false);
            setDialogError(null);
          }}
          onConfirm={handleDisconnect}
        >
          <p className="modal-confirm__text">
            {t("disconnectBody")}
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
