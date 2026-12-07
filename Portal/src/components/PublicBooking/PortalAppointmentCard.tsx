import { useId } from "react";
import { useTranslations } from "next-intl";
import type { PortalAppointment } from "@/src/types/PortalBooking";
import { fmtTime } from "@/src/utils/TimeUtils";
import { fmtLongDay, localDayOf, locationDetail, mapUrl } from "@/src/utils/publicBooking";
import styles from "./Portal.module.css";

interface PortalAppointmentCardProps {
    appointment: PortalAppointment;
    timezone: string;
    inset?: boolean;
    /** The next appointment: highlighted, and leading with what the patient needs to get there. */
    featured?: boolean;
    /** Buttons for the patient's actions, shown at the foot of the card. */
    actions?: React.ReactNode;
}

export function PortalAppointmentCard({ appointment: a, timezone, inset = false, featured = false, actions }: PortalAppointmentCardProps) {
    const t = useTranslations("PublicBooking");
    const videoCall = t("videoCall");
    const dayId = useId();
    const meetingReady = a.meeting?.status === "ready" ? a.meeting : null;
    const address = a.location && !a.location.isVirtual ? a.location.address : null;
    return (
        <article className={inset ? `${styles.appt} ${styles.inset}` : styles.appt} aria-labelledby={dayId} data-featured={featured || undefined}>
            {featured && <p className={styles.nextLabel}>{t("portal.next")}</p>}
            <div className={styles.apptHead}>
                <div>
                    <p id={dayId} className={styles.apptDay}>{fmtLongDay(localDayOf(a.startUtc, timezone))}</p>
                    <p className={styles.apptTime}>{fmtTime(a.startUtc, timezone)} – {fmtTime(a.endUtc, timezone)}</p>
                </div>
                <span className={styles.status} data-status={a.status}>{t(`portal.status.${a.status}`)}</span>
            </div>
            {a.type && <p className={styles.apptMeta}>{a.type.name} · {t("minutes", { count: a.durationMinutes })}</p>}
            {a.location && (
                <p className={styles.apptMeta}>
                    {a.location.name}
                    {locationDetail(a.location, videoCall) && <>, {locationDetail(a.location, videoCall)}</>}
                </p>
            )}
            {meetingReady && (
                <p className={styles.apptMeta}>
                    <a href={meetingReady.url} target="_blank" rel="noopener noreferrer" className={featured ? `btn-primary ${styles.mainAction}` : styles.apptLink}
                        data-testid="portal-appointment-meeting-link">
                        {t("portal.join")}
                    </a>
                </p>
            )}
            {featured && !meetingReady && address && (
                <p className={styles.apptMeta}>
                    <a href={mapUrl(address)} target="_blank" rel="noopener noreferrer" className={`btn-primary ${styles.mainAction}`}>{t("portal.directions")}</a>
                </p>
            )}
            {a.meeting?.status === "pending" && (
                <p className={styles.apptInstructions} data-testid="portal-appointment-meeting-pending">
                    {t("meetingPending")}
                </p>
            )}
            {a.location?.instructions && <p className={styles.apptInstructions}>{a.location.instructions}</p>}
            {actions && <div className={styles.apptActions}>{actions}</div>}
        </article>
    );
}
