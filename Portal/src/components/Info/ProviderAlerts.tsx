"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useFormatLocale } from "@/src/i18n/LanguageProvider";
import { useAuthContext } from "@/src/providers/AuthContext";
import { isAdminRole } from "@/src/types/User";
import { useFetchGoogleConnection } from "@/src/api/google/useFetchGoogleConnection";
import { useStartGoogleOAuth } from "@/src/api/google/useStartGoogleOAuth";
import { useGoogleOAuthPopup } from "@/src/hooks/useGoogleOAuthPopup";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useFetchNeedsMeetingLink } from "@/src/api/appointments/useFetchNeedsMeetingLink";
import { fmtDate, fmtTime } from "@/src/utils/TimeUtils";
import { STATUS_ICONS } from "@/src/config/icons";
import { settingsHref } from "@/src/config/navigation";
import { useSettingsAttention } from "@/src/providers/SettingsAttentionContext";
import { usePendingRequests } from "@/src/providers/PendingRequestsContext";

export function ProviderAlerts() {
  const { user } = useAuthContext();
  const isAdmin = isAdminRole(user?.role);
  if (!isAdmin) return null;

  return (
    <>
      <GoogleExpiredAlert />
      <PendingRequestsAlert />
      <NeedsMeetingLinkAlert />
    </>
  );
}

function PendingRequestsAlert() {
  const t = useTranslations("Alerts");
  const { pending } = usePendingRequests();
  if (pending === 0) return null;
  return (
    <section className="warning-banner" aria-label={t("pendingRequestsLabel")} data-testid="pending-requests-banner">
      <STATUS_ICONS.pending size={18} aria-hidden="true" className="warning-banner__icon" />
      <div className="warning-banner__body">
        <p className="warning-banner__text">
          {t("pendingRequests", { count: pending })}
        </p>
      </div>
      <div className="warning-banner__actions">
        <Link href="/requests" className="warning-banner__link" data-testid="pending-requests-link">
          {t("reviewRequests")}
        </Link>
      </div>
    </section>
  );
}

function NeedsMeetingLinkAlert() {
  const t = useTranslations("Alerts");
  const locale = useFormatLocale();
  const timezone = useDisplayTimezone();
  const { data } = useFetchNeedsMeetingLink();
  if (!data || data.count === 0) return null;

  const next = data.appointments[ 0 ];

  return (
    <section className="warning-banner" aria-label={t("needsMeetingLinkLabel")} data-testid="needs-meeting-link-banner">
      <STATUS_ICONS.warning size={18} aria-hidden="true" className="warning-banner__icon" />
      <div className="warning-banner__body">
        <p className="warning-banner__text">
          {t("needsMeetingLink", { count: data.count })}
          {next && t("needsMeetingLinkNext", { time: fmtTime(next.startAt, timezone, locale), date: fmtDate(next.startAt, timezone, locale) })}
        </p>
      </div>
      <div className="warning-banner__actions">
        <Link href="/appointments" className="warning-banner__link" data-testid="needs-meeting-link-appointments">
          {t("seeAppointments")}
        </Link>
      </div>
    </section>
  );
}

const INTEGRATIONS_HREF = settingsHref("integrations");

function GoogleExpiredAlert() {
  const t = useTranslations("Alerts");
  const { data: connection, fetchConnection } = useFetchGoogleConnection();
  const { startOAuth, loading: startingOAuth, error: startError } = useStartGoogleOAuth();
  const [ resultError, setResultError ] = useState<string | null>(null);
  const { refresh: refreshAttention } = useSettingsAttention();

  const { openOAuth, waiting, error: popupError } = useGoogleOAuthPopup(
    useCallback(async (result) => {
      if (!result.success) {
        setResultError(result.error ?? t("googleReconnectFailed"));
        return;
      }
      setResultError(null);
      await fetchConnection();
      refreshAttention();
    }, [ fetchConnection, refreshAttention, t ]),
  );

  if (connection?.status !== "expired") return null;

  const error = resultError || popupError || startError;
  const busy = startingOAuth || waiting;

  return (
    <section className="warning-banner" aria-labelledby="google-expired-banner-text" data-testid="google-expired-banner">
      <STATUS_ICONS.warning size={18} aria-hidden="true" className="warning-banner__icon" />
      <div className="warning-banner__body">
        <p id="google-expired-banner-text" className="warning-banner__text">
          {t("googleExpired")}
        </p>
        {error && <p className="warning-banner__error" role="alert">{error}</p>}
      </div>
      <div className="warning-banner__actions">
        <Link href={INTEGRATIONS_HREF} className="warning-banner__link" data-testid="google-expired-settings-link">
          {t("noGoogleMeet")}
        </Link>
        <button
          type="button"
          className="warning-banner__action"
          disabled={busy}
          onClick={() => {
            setResultError(null);
            void openOAuth(() => startOAuth(INTEGRATIONS_HREF, true));
          }}
          data-testid="google-expired-reconnect"
        >
          {busy ? t("reconnecting") : t("reconnectGoogle")}
        </button>
      </div>
    </section>
  );
}
