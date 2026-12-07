"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarX, ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { ApiClientError } from "@/src/api/base/apiClients";
import { useFetchPublicProvider } from "@/src/api/public-booking/useFetchPublicProvider";
import { usePortalSession } from "@/src/api/portal/usePortalSession";
import { useLogout } from "@/src/api/portal/usePortalAuth";
import { useCancelAppointment, useCancelRequest, usePortalAppointments } from "@/src/api/portal/usePortalBooking";
import type { PortalAppointment, PortalPendingRequest } from "@/src/types/PortalBooking";
import type { PublicProvider } from "@/src/types/PublicBooking";
import type { PortalSession } from "@/src/types/PortalSession";
import { browserTimezone } from "@/src/utils/TimeUtils";
import { downloadAppointmentIcs } from "@/src/utils/appointmentCalendar";
import { fmtContact, fmtLongDayTime } from "@/src/utils/publicBooking";
import { ConfirmDialog } from "@/src/components/Modals/ConfirmDialog";
import { FocusTrapProvider } from "@/src/hooks/useFocusTrap";
import { ErrorState, PublicPageShell, Unavailable } from "./PublicStates";
import { useCalendarFileText } from "./calendarFile";
import { useProviderLanguage } from "./ProviderLanguage";
import { PortalAppointmentCard } from "./PortalAppointmentCard";
import { PortalRequestCard } from "./PortalRequestCard";
import { PortalConsent } from "./PortalConsent";
import { ProviderAvatar } from "./ProviderAvatar";
import { RescheduleFlow } from "./RescheduleFlow";
import styles from "./Portal.module.css";

export function PortalAppointmentsPage({ slug }: { slug: string }) {
    const t = useTranslations("PublicBooking.portal");
    const { provider, loading, error, retry } = useFetchPublicProvider(slug);
    useProviderLanguage(provider?.language);

    let body: React.ReactNode;
    if (error?.status === 404 || provider?.selfServe === false) body = <Unavailable />;
    else if (error) body = <ErrorState error={error} onRetry={retry} />;
    else if (loading || !provider) body = <CardSkeleton />;
    else {
        body = (
            <>
                <header className={styles.header}>
                    <Link href={`/book/${encodeURIComponent(slug)}`} className={styles.back}>
                        <ChevronLeft size={18} aria-hidden="true" />
                        {t("availableTimes")}
                    </Link>
                    <div className={styles.identity}>
                        <ProviderAvatar slug={slug} provider={provider} className={styles.avatar} />
                        <div>
                            <p className={styles.providerName}>{provider.displayName}</p>
                            {provider.jobTitle && <p className={styles.jobTitle}>{provider.jobTitle}</p>}
                        </div>
                    </div>
                </header>
                <PortalArea slug={slug} provider={provider} />
            </>
        );
    }

    return <PublicPageShell>{body}</PublicPageShell>;
}

function PortalArea({ slug, provider }: { slug: string; provider: PublicProvider }) {
    const { session, loading, error, refetch, clear } = usePortalSession();
    const [ consentedFor, setConsentedFor ] = useState<string | null>(null);

    if (loading) return <CardSkeleton />;
    if (error) return <ErrorState error={error} onRetry={refetch} />;
    if (!session || session.providerSlug !== slug.trim().toLowerCase()) return <Unavailable />;

    const sessionKey = `${session.contact}|${session.expiresAt}`;
    if (session.consentRequired && consentedFor !== sessionKey) {
        const onSessionLost = () => clear();
        return (
            <>
                <PendingRequestsOnly onSessionLost={onSessionLost} />
                <PortalConsent provider={provider} onAccepted={() => setConsentedFor(sessionKey)} onSessionLost={onSessionLost} />
            </>
        );
    }
    return (
        <SignedIn
            slug={slug}
            provider={provider}
            session={session}
            onLoggedOut={clear}
            onSessionLost={clear}
        />
    );
}

interface SignedInProps {
    slug: string;
    provider: PublicProvider;
    session: PortalSession;
    onLoggedOut: () => void;
    onSessionLost: () => void;
}

function SignedIn({ slug, provider, session, onLoggedOut, onSessionLost }: SignedInProps) {
    const t = useTranslations("PublicBooking");
    const { logout, loading, error } = useLogout();

    const onLogout = async () => {
        try {
            await logout();
        } catch {
            return;
        }
        onLoggedOut();
    };

    return (
        <section className={`dash-card ${styles.card}`} aria-labelledby="portal-signed-in">
            <h1 id="portal-signed-in" className={styles.title}>{t("myAppointments")}</h1>
            <UpcomingAppointments slug={slug} provider={provider} onSessionLost={onSessionLost} />
            {provider.bookingOpen ? (
                <Link href={`/book/${encodeURIComponent(slug)}`} className={`btn-primary ${styles.submit} ${styles.linkCta}`}>
                    {t(provider.approvalRequired ? "flow.requestOne" : "flow.bookOne")}
                </Link>
            ) : (
                <p className={styles.muted} data-testid="portal-booking-paused">{t("portal.paused")}</p>
            )}
            {error && <p className={`error-inline ${styles.error}`} role="alert">{t("portal.logoutError", { error })}</p>}
            <div className={styles.account}>
                <span className={styles.muted}>
                    {t.rich("portal.signedInAs", {
                        contact: fmtContact(session.contact, session.contactChannel),
                        b: (chunks) => <strong className={styles.email}>{chunks}</strong>,
                    })}
                </span>
                <button type="button" className={styles.linkButton} disabled={loading} onClick={() => void onLogout()}>
                    {t(loading ? "portal.loggingOut" : "portal.logout")}
                </button>
            </div>
        </section>
    );
}

interface UpcomingAppointmentsProps {
    slug: string;
    provider: PublicProvider;
    onSessionLost: () => void;
}

function UpcomingAppointments({ slug, provider, onSessionLost }: UpcomingAppointmentsProps) {
    const t = useTranslations("PublicBooking.portal");
    const calendarText = useCalendarFileText(provider.displayName);
    const timezone = browserTimezone();
    const { appointments, requests, loading, error, retry } = usePortalAppointments();
    const [ rescheduling, setRescheduling ] = useState<PortalAppointment | null>(null);
    const [ cancelling, setCancelling ] = useState<PortalAppointment | null>(null);
    const [ cancellingRequest, setCancellingRequest ] = useState<PortalPendingRequest | null>(null);
    const [ status, setStatus ] = useState<string | null>(null);
    const statusRef = useRef<HTMLParagraphElement>(null);
    const sessionLost = error?.status === 401;

    useEffect(() => { if (sessionLost) onSessionLost(); }, [ sessionLost, onSessionLost ]);
    useEffect(() => { if (status) statusRef.current?.focus(); }, [ status ]);

    /** Shows a result and reloads the list: the server decides what remains. */
    const settle = (message: string) => {
        setRescheduling(null);
        setCancelling(null);
        setCancellingRequest(null);
        setStatus(message);
        retry();
    };

    if (rescheduling) {
        return (
            <RescheduleFlow
                slug={slug}
                provider={provider}
                appointment={rescheduling}
                timezone={timezone}
                onDone={() => settle(t("rescheduled"))}
                onBack={() => setRescheduling(null)}
                onGone={settle}
                onSessionLost={onSessionLost}
            />
        );
    }

    // The result line stays mounted (same position) while the list reloads behind it, so it keeps the
    // focus it was given; otherwise focus would drop to the page when the skeleton replaced it.
    const statusLine = status && (
        <p ref={statusRef} tabIndex={-1} className={styles.notice} role="status">{status}</p>
    );

    let body: React.ReactNode;
    if (loading || sessionLost) {
        body = <div className="skeleton-bar" style={{ width: "100%", height: 96 }} aria-busy="true" aria-label={t("loadingAppointments")} />;
    } else if (error) {
        body = <ErrorState error={error} onRetry={retry} inline />;
    } else if (!appointments?.length && !requests?.length) {
        body = <p className={styles.lead}>{t("none")}</p>;
    } else {
        const both = !!requests?.length && !!appointments?.length;
        body = (
            <>
                {both && <h2 className={styles.listHeading}>{t("upcoming")}</h2>}
                {!!appointments?.length && (
                <ul className={styles.appts} aria-label={t("upcoming")}>
                    {appointments.map((a, index) => (
                        <li key={a.id}>
                            <PortalAppointmentCard
                                appointment={a}
                                timezone={timezone}
                                featured={index === 0}
                                actions={(index === 0 || a.canReschedule || a.canCancel) && (
                                    <>
                                        {a.canReschedule && (
                                            <button type="button" className="btn-secondary" onClick={() => { setStatus(null); setRescheduling(a); }}>
                                                {t("reschedule")}
                                            </button>
                                        )}
                                        {index === 0 && (
                                            <button type="button" className="btn-secondary" onClick={() => downloadAppointmentIcs(a, calendarText, timezone)}>
                                                {t("calendar")}
                                            </button>
                                        )}
                                        {a.canCancel && (
                                            <button type="button" className={`${styles.linkButton} ${styles.dangerLink}`}
                                                onClick={() => { setStatus(null); setCancelling(a); }}>
                                                {t("cancelAppointment")}
                                            </button>
                                        )}
                                    </>
                                )}
                            />
                        </li>
                    ))}
                </ul>
                )}
                {!!requests?.length && (
                    <>
                        {both && <h2 className={styles.listHeading}>{t("pending")}</h2>}
                        <RequestList requests={requests} timezone={timezone} onCancel={(r) => { setStatus(null); setCancellingRequest(r); }} />
                    </>
                )}
                {cancellingRequest && (
                    <CancelRequestDialog
                        request={cancellingRequest}
                        timezone={timezone}
                        onClose={() => setCancellingRequest(null)}
                        onCancelled={() => settle(t("requestCancelled"))}
                        onGone={settle}
                        onSessionLost={onSessionLost}
                    />
                )}
                {cancelling && (
                    <CancelDialog
                        appointment={cancelling}
                        timezone={timezone}
                        onClose={() => setCancelling(null)}
                        onCancelled={() => settle(t("appointmentCancelled"))}
                        onGone={settle}
                        onSessionLost={onSessionLost}
                    />
                )}
            </>
        );
    }

    return <>{statusLine}{body}</>;
}

function RequestList({ requests, timezone, onCancel }: {
    requests: PortalPendingRequest[]; timezone: string; onCancel: (request: PortalPendingRequest) => void;
}) {
    const t = useTranslations("PublicBooking.portal");
    return (
        <ul className={styles.appts} aria-label={t("pending")}>
            {requests.map((r) => (
                <li key={r.id}>
                    <PortalRequestCard
                        request={r}
                        timezone={timezone}
                        actions={(
                            <button type="button" className={`${styles.linkButton} ${styles.dangerLink}`} onClick={() => onCancel(r)}>
                                {t("cancelRequest")}
                            </button>
                        )}
                    />
                </li>
            ))}
        </ul>
    );
}

function PendingRequestsOnly({ onSessionLost }: { onSessionLost: () => void }) {
    const t = useTranslations("PublicBooking.portal");
    const timezone = browserTimezone();
    const { requests, error, retry } = usePortalAppointments();
    const [ cancelling, setCancelling ] = useState<PortalPendingRequest | null>(null);
    const [ status, setStatus ] = useState<string | null>(null);
    const statusRef = useRef<HTMLParagraphElement>(null);
    const sessionLost = error?.status === 401;

    useEffect(() => { if (sessionLost) onSessionLost(); }, [ sessionLost, onSessionLost ]);
    useEffect(() => { if (status) statusRef.current?.focus(); }, [ status ]);

    const settle = (message: string) => {
        setCancelling(null);
        setStatus(message);
        retry();
    };

    if (!requests?.length && !status) return null;
    return (
        <section className={`dash-card ${styles.card}`} aria-labelledby="portal-pending-requests">
            <h2 id="portal-pending-requests" className={styles.title}>{t("pending")}</h2>
            {status && <p ref={statusRef} tabIndex={-1} className={styles.notice} role="status">{status}</p>}
            {!!requests?.length && (
                <>
                    <RequestList requests={requests} timezone={timezone} onCancel={(r) => { setStatus(null); setCancelling(r); }} />
                </>
            )}
            {cancelling && (
                <CancelRequestDialog
                    request={cancelling}
                    timezone={timezone}
                    onClose={() => setCancelling(null)}
                    onCancelled={() => settle(t("requestCancelled"))}
                    onGone={settle}
                    onSessionLost={onSessionLost}
                />
            )}
        </section>
    );
}

interface CancelDialogProps {
    appointment: PortalAppointment;
    timezone: string;
    onClose: () => void;
    onCancelled: () => void;
    onGone: (message: string) => void;
    onSessionLost: () => void;
}

/** In-app confirmation (never `window.confirm`). A failure other than "gone" keeps the dialog open with the error. */
function CancelDialog({ appointment, timezone, onClose, onCancelled, onGone, onSessionLost }: CancelDialogProps) {
    const t = useTranslations("PublicBooking.portal");
    const { cancelAppointment, loading, error } = useCancelAppointment();
    const when = fmtLongDayTime(appointment.startUtc, timezone);

    const confirm = async () => {
        try {
            await cancelAppointment(appointment.id);
        } catch (err) {
            if (!(err instanceof ApiClientError)) return;
            if (err.status === 401) onSessionLost();
            else if (err.status === 404) onGone(err.message);
            return;
        }
        onCancelled();
    };

    // Public pages sit outside the provider layout, so the dialog brings its own focus-trap registry.
    return (
        <FocusTrapProvider>
            <ConfirmDialog
                icon={CalendarX}
                title={t("cancelTitle")}
                cancelLabel={t("goBack")}
                confirmLabel={t("confirmCancel")}
                loadingLabel={t("cancelling")}
                loading={loading}
                error={error}
                onClose={() => { if (!loading) onClose(); }}
                onConfirm={() => void confirm()}
            >
                <p className={styles.lead}>{t("cancelBody", { when })}</p>
            </ConfirmDialog>
        </FocusTrapProvider>
    );
}

interface CancelRequestDialogProps {
    request: PortalPendingRequest;
    timezone: string;
    onClose: () => void;
    onCancelled: () => void;
    onGone: (message: string) => void;
    onSessionLost: () => void;
}

function CancelRequestDialog({ request, timezone, onClose, onCancelled, onGone, onSessionLost }: CancelRequestDialogProps) {
    const t = useTranslations("PublicBooking.portal");
    const { cancelRequest, loading, error } = useCancelRequest();
    const when = fmtLongDayTime(request.startUtc, timezone);

    const confirm = async () => {
        try {
            await cancelRequest(request.id);
        } catch (err) {
            if (!(err instanceof ApiClientError)) return;
            if (err.status === 401) onSessionLost();
            else if (err.status === 404) onGone(err.message);
            return;
        }
        onCancelled();
    };

    return (
        <FocusTrapProvider>
            <ConfirmDialog
                icon={CalendarX}
                title={t("cancelRequestTitle")}
                cancelLabel={t("goBack")}
                confirmLabel={t("confirmCancelRequest")}
                loadingLabel={t("cancelling")}
                loading={loading}
                error={error}
                onClose={() => { if (!loading) onClose(); }}
                onConfirm={() => void confirm()}
            >
                <p className={styles.lead}>{t("cancelRequestBody", { when })}</p>
            </ConfirmDialog>
        </FocusTrapProvider>
    );
}

function CardSkeleton() {
    const t = useTranslations("PublicBooking");
    return (
        <section className={`dash-card ${styles.card}`} aria-busy="true" aria-label={t("loading")}>
            <div className="skeleton-bar" style={{ width: "40%", height: 24 }} />
            <div className="skeleton-bar" style={{ width: "90%" }} />
            <div className="skeleton-bar" style={{ width: "100%", height: 44 }} />
        </section>
    );
}
