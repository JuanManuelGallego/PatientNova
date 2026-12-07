"use client";

import Link from "next/link";
import { CheckCircle } from "lucide-react";
import { useFetchBookingRequests } from "@/src/api/booking-requests/useFetchBookingRequests";
import { usePendingRequests } from "@/src/providers/PendingRequestsContext";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { fmtDateTime, fmtRelative } from "@/src/utils/TimeUtils";
import { useTranslations } from "next-intl";

const FILTERS = { status: "pending" as const, page: 1, pageSize: 5 };

/** Dashboard card for admins: the next pending booking requests. */
export function PendingRequestsCard() {
  const t = useTranslations("Dashboard");
  const { enabled, pending } = usePendingRequests();
  const timezone = useDisplayTimezone();
  const { requests, loading } = useFetchBookingRequests(FILTERS, enabled);
  if (!enabled) return null;

  return (
    <div className="dash-card" data-testid="dashboard-pending-requests">
      <div className="dash-card__header">
        <div>
          <h2 className="dash-card__title">{t("pendingRequests")}</h2>
          <p className="dash-card__sub">{t("awaitingReply", { count: pending })}</p>
        </div>
        <Link href="/requests" className="dash-card__link">
          {t("seeAll")}
        </Link>
      </div>
      <div className="dash-card__body">
        {loading && requests.length === 0 ? (
          <div className="dash-skeleton-list">
            {[ 1, 2 ].map((i) => (
              <div key={i} className="dash-skeleton-row">
                <div className="skeleton-bar" style={{ width: "100%" }} />
              </div>
            ))}
          </div>
        ) : requests.length === 0 ? (
          <div className="dash-empty">
            <span className="dash-empty__icon" role="img" aria-label={t("done")}>
              <CheckCircle size={24} />
            </span>
            <span className="dash-empty__text">{t("noPendingRequests")}</span>
          </div>
        ) : (
          <div className="dash-list">
            {requests.map((r) => (
              <Link key={r.id} href="/requests" className="dash-list-item dash-list-item-link">
                <div className="dash-list-item__left">
                  <div>
                    <div className="dash-list-item__name">{r.name} {r.lastName}</div>
                    <div className="dash-list-item__meta">
                      {fmtDateTime(r.startAt, timezone)} · {r.type.name}
                    </div>
                  </div>
                </div>
                <div className="dash-list-item__right">
                  <span className="dash-list-item__meta" title={fmtDateTime(r.holdExpiresAt, timezone)}>
                    {t("expires", { when: fmtRelative(r.holdExpiresAt) })}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
