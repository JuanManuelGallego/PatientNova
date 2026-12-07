"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Mail, MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { ApiClientError } from "@/src/api/base/apiClients";
import { useReleaseBooking } from "@/src/api/portal/useBookingConfirmation";
import type { BookingPending } from "@/src/types/PortalBooking";
import type { PublicProvider } from "@/src/types/PublicBooking";
import { appointmentsPath, fmtContact } from "@/src/utils/publicBooking";
import { StateHeader } from "./PublicChrome";
import styles from "./BookingFlow.module.css";
import portal from "./Portal.module.css";

interface BookingResultProps {
    slug: string;
    provider: PublicProvider;
    pending: BookingPending;
    onCorrect: () => void;
}

export function BookingResult({ slug, provider, pending, onCorrect }: BookingResultProps) {
    const t = useTranslations("PublicBooking");
    const heading = useRef<HTMLHeadingElement>(null);
    const { release, loading, error } = useReleaseBooking();
    useEffect(() => {
        window.scrollTo(0, 0);
        heading.current?.focus({ preventScroll: true });
    }, []);

    const byEmail = pending.channel === "EMAIL";

    const correct = async () => {
        if (loading) return;
        try {
            await release(pending.releaseToken);
        } catch (err) {
            // 404: the hold is already gone (expired, released or confirmed), so the time is free to choose again.
            // Anything else may have left it live, and a new submit would collide with the patient's own hold.
            if (!(err instanceof ApiClientError && err.status === 404)) return;
        }
        onCorrect();
    };

    return (
        <section className={`${styles.main} ${styles.result}`} aria-labelledby="booking-pending" data-testid="booking-pending">
            <StateHeader icon={byEmail ? Mail : MessageCircle}>
                <h2 id="booking-pending" ref={heading} tabIndex={-1} className={styles.title}>{t(byEmail ? "result.checkEmail" : "result.checkWhatsapp")}</h2>
            </StateHeader>
            <p className={styles.resultLead} data-testid="pending-instructions">
                {t.rich("result.instructions", {
                    kind: pending.approvalRequired ? "request" : "appointment",
                    contact: fmtContact(pending.contact, pending.channel),
                    b: (chunks) => <strong>{chunks}</strong>,
                })}
            </p>
            {byEmail && <p className={styles.quiet}>{t("result.spam")}</p>}
            {provider.selfServe && <Link href={appointmentsPath(slug)} className={`btn-secondary ${styles.resultAction}`}>{t("viewAppointments")}</Link>}
            {error && <p className={`error-inline ${portal.error}`} role="alert">{error}</p>}
            <button type="button" className={styles.resultLink} disabled={loading} aria-busy={loading || undefined} onClick={correct}>
                {t("result.correct")}
            </button>
        </section>
    );
}
