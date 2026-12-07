"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useFetchSlugSuggestion } from "@/src/api/booking/useFetchSlugSuggestion";
import { BookingSettings } from "@/src/types/Booking";
import { Switch } from "@/src/components/Form/Switch";
import { SaveStatusIndicator, type SaveStatus } from "@/src/components/Info/SaveStatusIndicator";
import { InlineError } from "@/src/components/Info/InlineError";
import { saveFile } from "@/src/utils/saveFile";
import { settingsHref } from "@/src/config/navigation";
import { ACTION_ICONS, STATUS_ICONS } from "@/src/config/icons";
import { LINK_SECTION_ID, PROFILE_SECTION_ID, AVAILABILITY_SECTION_ID, type SaveFn } from "./shared";
import { SlugModal } from "./SlugModal";
import { SettingsSection } from "../SettingsSection";
import { useTranslations } from "next-intl";

// The link item has no fix: "Crear enlace" sits just below it in this card.
const READINESS_ITEMS: Array<{ key: keyof BookingSettings[ "readiness" ]; fix?: "hasLegalIdentity" | "hasAvailability" | "hasBookableType" | "hasBookableLocation"; href?: string }> = [
    { key: "hasSlug" },
    { key: "hasLegalIdentity", fix: "hasLegalIdentity", href: `#${PROFILE_SECTION_ID}` },
    { key: "hasAvailability", fix: "hasAvailability", href: `#${AVAILABILITY_SECTION_ID}` },
    { key: "hasBookableType", fix: "hasBookableType", href: settingsHref("services", "appointment-types") },
    { key: "hasBookableLocation", fix: "hasBookableLocation", href: settingsHref("services", "locations") },
];

/** Status, what is still missing, and the link with its QR: everything needed to start taking bookings. */
export function OverviewSection({ settings, save, onSaved, onToggle, error: toggleError }: {
    settings: BookingSettings;
    save: SaveFn;
    onSaved: (s: BookingSettings) => void;
    onToggle: (enabled: boolean) => Promise<void>;
    error: string | null;
}) {
    const t = useTranslations("Booking.overview");
    const [ toggling, setToggling ] = useState(false);
    const ready = READINESS_ITEMS.every((i) => settings.readiness[ i.key ]);
    const canToggle = settings.bookingEnabled || ready;

    async function handleToggle(enabled: boolean) {
        setToggling(true);
        try {
            await onToggle(enabled);
        } finally {
            setToggling(false);
        }
    }

    const summary = settings.bookingEnabled && settings.live
        ? { text: t("live"), bg: "var(--c-success-bg)", border: "var(--c-success-light)", Icon: STATUS_ICONS.success, iconColor: "var(--c-success)" }
        : settings.bookingEnabled
            ? { text: t("notLive"), bg: "var(--c-warning-light)", border: "var(--c-warning-light)", Icon: STATUS_ICONS.warning, iconColor: "var(--c-warning-dark)" }
            : { text: t("off"), bg: "var(--c-page-bg)", border: "var(--c-gray-100)", Icon: STATUS_ICONS.pending, iconColor: "var(--c-gray-500)" };

    const { suggestion } = useFetchSlugSuggestion(!settings.bookingSlug);
    const [ editing, setEditing ] = useState(false);
    const [ status, setStatus ] = useState<SaveStatus>("idle");
    const [ error, setError ] = useState<string | null>(null);
    const [ copied, setCopied ] = useState(false);
    const qrRef = useRef<HTMLDivElement>(null);
    const statusTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    useEffect(() => () => {
        clearTimeout(statusTimer.current);
        clearTimeout(copiedTimer.current);
    }, []);

    function handleSaved(next: BookingSettings) {
        onSaved(next);
        setEditing(false);
        setStatus("saved");
        clearTimeout(statusTimer.current);
        statusTimer.current = setTimeout(() => setStatus("idle"), 3000);
    }

    async function handleCopy() {
        if (!settings.bookingUrl) return;
        setError(null);
        try {
            await navigator.clipboard.writeText(settings.bookingUrl);
            setCopied(true);
            clearTimeout(copiedTimer.current);
            copiedTimer.current = setTimeout(() => setCopied(false), 2000);
        } catch {
            setError(t("copyFailed"));
        }
    }

    function handleDownloadQr() {
        const svg = qrRef.current?.querySelector("svg");
        if (!svg || !settings.bookingSlug) return;
        const blob = new Blob([ new XMLSerializer().serializeToString(svg) ], { type: "image/svg+xml" });
        void saveFile(blob, `reserva-${settings.bookingSlug}.svg`);
    }

    return (
        <SettingsSection
            title={t("toggle")}
            status={<SaveStatusIndicator saving={false} status={status} testId="online-booking-slug-save-state" />}
            id={LINK_SECTION_ID}
        >
            <div className="form-stack">
                <div
                    style={{
                        display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap",
                        background: summary.bg, border: `1px solid ${summary.border}`, borderRadius: "var(--r-lg)", padding: "14px 16px",
                    }}
                    data-testid={settings.bookingEnabled && !settings.live ? "online-booking-not-live" : "online-booking-status"}
                    aria-live="polite"
                >
                    <summary.Icon size={18} aria-hidden="true" style={{ color: summary.iconColor, flexShrink: 0 }} />
                    <span style={{ flex: 1, minWidth: 200, fontSize: 15, fontWeight: 600, color: "var(--c-gray-900)" }}>{summary.text}</span>
                    <Switch
                        checked={settings.bookingEnabled}
                        disabled={!canToggle || toggling}
                        onChange={handleToggle}
                        label={t("toggle")}
                        testId="online-booking-enabled-toggle"
                    />
                </div>
                <span className="form-input-hint" style={{ alignSelf: "flex-start" }} data-testid="online-booking-status-hint">
                    {settings.bookingEnabled
                        ? t("onHint")
                        : t("offHint")}
                </span>
                {toggleError && <InlineError message={toggleError} />}
                {!ready && (
                    <>
                        {!canToggle && (
                            <span style={{ fontSize: 13, color: "var(--c-gray-700)" }}>{t("completeFirst")}</span>
                        )}
                        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }} data-testid="online-booking-readiness">
                            {READINESS_ITEMS.map((item) => {
                                const ok = settings.readiness[ item.key ];
                                const Icon = ok ? STATUS_ICONS.success : STATUS_ICONS.pending;
                                return (
                                    <li key={item.key} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 13, color: ok ? "var(--c-gray-500)" : "var(--c-gray-900)" }}>
                                        <Icon size={14} aria-hidden="true" style={{ color: ok ? "var(--c-success)" : "var(--c-warning-dark)" }} />
                                        <span style={{ fontWeight: ok ? 400 : 600 }}>{t(`readiness.${item.key}`)}</span>
                                        <span className="sr-only">{ok ? t("ready") : t("pending")}</span>
                                        {!ok && item.fix && item.href && (
                                            <Link href={item.href} style={{ color: "var(--c-brand)", textDecoration: "underline" }}>{t(`fix.${item.fix}`)}</Link>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    </>
                )}
                {settings.bookingSlug && settings.bookingUrl ? (
                    <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "center" }}>
                        <div ref={qrRef} data-testid="online-booking-qr">
                            <QRCodeSVG value={settings.bookingUrl} size={128} marginSize={2} title={t("qrTitle")} />
                        </div>
                        <div className="form-stack" style={{ flex: 1, minWidth: 220 }}>
                            <a
                                href={settings.bookingUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ fontSize: 15, fontWeight: 600, color: "var(--c-brand)", textDecoration: "underline", wordBreak: "break-all", alignSelf: "flex-start" }}
                                data-testid="online-booking-url"
                            >
                                {settings.bookingUrl}
                            </a>
                            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                                <button type="button" style={{ display: "flex", gap: 6, alignItems: "center" }} className="btn-primary" onClick={handleCopy} data-testid="online-booking-copy">
                                    <ACTION_ICONS.copy size={14} /> <span aria-live="polite">{copied ? t("copied") : t("copy")}</span>
                                </button>
                                <button type="button" style={{ display: "flex", gap: 6, alignItems: "center" }} className="btn-secondary" onClick={handleDownloadQr} data-testid="online-booking-qr-download">
                                    <ACTION_ICONS.download size={14} /> {t("downloadQr")}
                                </button>
                                <button type="button" style={{ display: "flex", gap: 6, alignItems: "center" }} className="btn-secondary" onClick={() => setEditing(true)} data-testid="online-booking-slug-edit">
                                    <ACTION_ICONS.edit size={14} /> {t("changeLink")}
                                </button>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="form-stack" style={{ alignItems: "flex-start" }}>
                        <span className="form-input-hint">
                            {t("chooseLink")}
                        </span>
                        <button type="button" style={{ display: "flex", gap: 6, alignItems: "center" }} className="btn-primary" onClick={() => setEditing(true)} data-testid="online-booking-slug-create">
                            <ACTION_ICONS.plus size={14} /> {t("createLink")}
                        </button>
                    </div>
                )}
                {error && <InlineError message={error} />}
            </div>
            {editing && (
                <SlugModal
                    settings={settings}
                    suggestion={suggestion}
                    save={save}
                    onSaved={handleSaved}
                    onClose={() => setEditing(false)}
                />
            )}
        </SettingsSection>
    );
}
