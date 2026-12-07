import { useId } from "react";
import { useTranslations } from "next-intl";
import type { PortalPendingRequest } from "@/src/types/PortalBooking";
import { fmtTime } from "@/src/utils/TimeUtils";
import { fmtLongDay, fmtLongDayTime, localDayOf, locationDetail } from "@/src/utils/publicBooking";
import styles from "./Portal.module.css";

interface PortalRequestCardProps {
    request: PortalPendingRequest;
    timezone: string;
    inset?: boolean;
    actions?: React.ReactNode;
}

export function PortalRequestCard({ request: r, timezone, inset = false, actions }: PortalRequestCardProps) {
    const t = useTranslations("PublicBooking");
    const videoCall = t("videoCall");
    const dayId = useId();
    const className = [ styles.appt, styles.request, inset && styles.inset ].filter(Boolean).join(" ");
    return (
        <article className={className} aria-labelledby={dayId} data-testid="portal-request-card">
            <div className={styles.apptHead}>
                <div>
                    <p id={dayId} className={styles.apptDay}>{fmtLongDay(localDayOf(r.startUtc, timezone))}</p>
                    <p className={styles.apptTime}>{fmtTime(r.startUtc, timezone)} – {fmtTime(r.endUtc, timezone)}</p>
                </div>
                <span className={styles.status} data-status="PENDING">{t("portal.status.PENDING")}</span>
            </div>
            <p className={styles.apptMeta}>{r.type.name} · {t("minutes", { count: r.durationMinutes })}</p>
            <p className={styles.apptMeta}>
                {r.location.name}
                {locationDetail(r.location, videoCall) && <>, {locationDetail(r.location, videoCall)}</>}
            </p>
            <p className={styles.apptInstructions}>
                {t("portal.heldUntil", { when: fmtLongDayTime(r.holdExpiresAt, timezone) })} {t("approvalFollowUp")}
            </p>
            {actions && <div className={styles.apptActions}>{actions}</div>}
        </article>
    );
}
