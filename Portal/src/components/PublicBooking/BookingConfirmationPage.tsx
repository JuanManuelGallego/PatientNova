"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarCheck, CalendarX, Clock, Send, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { ApiClientError } from "@/src/api/base/apiClients";
import { useConfirmBooking, useConfirmationView } from "@/src/api/portal/useBookingConfirmation";
import type { BookingConfirmationView, PortalAppointment } from "@/src/types/PortalBooking";
import { downloadAppointmentIcs } from "@/src/utils/appointmentCalendar";
import { fmtLongDayTime } from "@/src/utils/publicBooking";
import { browserTimezone } from "@/src/utils/TimeUtils";
import { useCalendarFileText } from "./calendarFile";
import { ProviderContactNotice } from "./ProviderContactNotice";
import { useProviderLanguage } from "./ProviderLanguage";
import { StateHeader } from "./PublicChrome";
import { ErrorState, PublicPageShell, Unavailable } from "./PublicStates";
import styles from "./Portal.module.css";

const placeOf = ({ location }: BookingConfirmationView) =>
    location.address && !location.isVirtual ? `${location.name}, ${location.address}` : location.name;

function calendarEntry(view: BookingConfirmationView): PortalAppointment {
    const end = new Date(new Date(view.startUtc).getTime() + view.durationMinutes * 60_000).toISOString();
    return {
        id: `cita-${view.startUtc}`,
        startUtc: view.startUtc,
        endUtc: end,
        durationMinutes: view.durationMinutes,
        status: "CONFIRMED",
        price: 0,
        type: { name: view.typeName },
        location: { name: view.location.name, address: view.location.address, instructions: null, isVirtual: view.location.isVirtual },
        meeting: null,
        canCancel: false,
        canReschedule: false,
    };
}

export function BookingConfirmationPage({ token }: { token: string }) {
    const t = useTranslations("PublicBooking");
    const { view: loadView } = useConfirmationView();
    const { confirm, loading: confirming } = useConfirmBooking();
    const [ view, setView ] = useState<BookingConfirmationView | null>(null);
    const [ error, setError ] = useState<ApiClientError | null>(null);
    const [ gone, setGone ] = useState(false);
    const [ attempt, setAttempt ] = useState(0);
    const loadError = t("confirmation.loadError");
    useProviderLanguage(view?.language);

    useEffect(() => {
        let cancelled = false;
        loadView(token).then(
            (v) => { if (!cancelled) setView(v); },
            (err) => {
                if (cancelled) return;
                if (err instanceof ApiClientError && err.status === 404) setGone(true);
                else setError(err instanceof ApiClientError ? err : new ApiClientError(loadError, 0));
            },
        );
        return () => { cancelled = true; };
    }, [ token, attempt, loadView, loadError ]);

    const onConfirm = async () => {
        if (!view || confirming) return;
        setError(null);
        try {
            setView(await confirm(token));
        } catch (err) {
            if (!(err instanceof ApiClientError)) return;
            if (err.status === 409 || err.status === 404) setView({ ...view, state: "unavailable" });
            else setError(err);
        }
    };

    let body: React.ReactNode;
    if (gone) body = <Unavailable />;
    else if (error && !view) body = <ErrorState error={error} onRetry={() => { setError(null); setAttempt((n) => n + 1); }} />;
    else if (!view) {
        body = (
            <section className={`dash-card ${styles.card}`} aria-busy="true" aria-label={t("loading")}>
                <div className="skeleton-bar" style={{ width: "40%", height: 24 }} />
                <div className="skeleton-bar" style={{ width: "90%" }} />
                <div className="skeleton-bar" style={{ width: "100%", height: 44 }} />
            </section>
        );
    } else body = <ConfirmationBody view={view} busy={confirming} error={error?.message ?? null} onConfirm={onConfirm} />;

    return <PublicPageShell>{body}</PublicPageShell>;
}

interface BodyProps {
    view: BookingConfirmationView;
    busy: boolean;
    error: string | null;
    onConfirm: () => void;
}

function ConfirmationBody({ view, busy, error, onConfirm }: BodyProps) {
    const t = useTranslations("PublicBooking.confirmation");
    const calendarText = useCalendarFileText(view.providerName);
    const heading = useRef<HTMLHeadingElement>(null);
    useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [ view.state ]);

    const zone = browserTimezone();
    const contact = { displayName: view.providerName, phone: view.providerContact.phone, whatsapp: view.providerContact.whatsapp };
    const summary = (
        <div className={styles.lead}>
            <p>{view.providerName}</p>
            <p data-testid="confirmation-time">{fmtLongDayTime(view.startUtc, zone)}</p>
            <p>{placeOf(view)}</p>
        </div>
    );
    const title = (text: string, icon?: LucideIcon) => {
        const h1 = <h1 id="confirmation-title" ref={heading} tabIndex={-1} className={styles.title}>{text}</h1>;
        return icon ? <StateHeader icon={icon}>{h1}</StateHeader> : h1;
    };
    const card = (testId: string, children: React.ReactNode) => (
        <section className={`dash-card ${styles.card}`} aria-labelledby="confirmation-title" data-testid={testId}>{children}</section>
    );

    switch (view.state) {
        case "unconfirmed":
            return card("confirmation-unconfirmed", (
                <>
                    {title(t(view.approvalRequired ? "confirmRequest" : "confirmAppointment"))}
                    {summary}
                    {error && <p className={`error-inline ${styles.error}`} role="alert">{error}</p>}
                    <button type="button" className={`btn-primary ${styles.submit}`} disabled={busy} aria-busy={busy || undefined} onClick={onConfirm}>
                        {t(busy ? "confirming" : "confirm")}
                    </button>
                    <ProviderContactNotice provider={contact} />
                </>
            ));
        case "confirmed":
            return card("confirmation-confirmed", (
                <>
                    {title(t("confirmed"), CalendarCheck)}
                    {summary}
                    <button type="button" className="btn-secondary" onClick={() => downloadAppointmentIcs(calendarEntry(view), calendarText, zone)}>
                        {t("addToCalendar")}
                    </button>
                    <ProviderContactNotice provider={contact} />
                </>
            ));
        case "requested":
            return card("confirmation-requested", (
                <>
                    {title(t("requested"), Send)}
                    <p className={styles.lead}>{t("requestedLead", { name: view.providerName })}</p>
                    {summary}
                    <ProviderContactNotice provider={contact} />
                </>
            ));
        case "expired":
            return card("confirmation-expired", (
                <>
                    {title(t("expired"), Clock)}
                    <p className={styles.lead}>{t("expiredLead")}</p>
                    {view.providerSlug && (
                        <Link href={`/book/${encodeURIComponent(view.providerSlug)}`} className={`btn-primary ${styles.submit} ${styles.linkCta}`}>
                            {t("bookAgain")}
                        </Link>
                    )}
                    <ProviderContactNotice provider={contact} />
                </>
            ));
        case "unavailable":
            return card("confirmation-unavailable", (
                <>
                    {title(t("unavailable"), CalendarX)}
                    <p className={styles.lead}>{t("unavailableLead", { name: view.providerName })}</p>
                    <ProviderContactNotice provider={contact} />
                </>
            ));
    }
}
