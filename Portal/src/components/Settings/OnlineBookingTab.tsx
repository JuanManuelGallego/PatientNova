"use client";

import { useEffect, useState } from "react";
import { useFetchBookingSettings } from "@/src/api/booking/useFetchBookingSettings";
import { useUpdateBookingSettings } from "@/src/api/booking/useUpdateBookingSettings";
import { BookingSettings } from "@/src/types/Booking";
import { InlineError } from "@/src/components/Info/InlineError";
import { useSettingsAttention } from "@/src/providers/SettingsAttentionContext";
import { OverviewSection } from "./OnlineBooking/OverviewSection";
import { ApprovalSection } from "./OnlineBooking/ApprovalSection";
import { AvailabilitySection } from "./OnlineBooking/AvailabilitySection";
import { PublicProfileSection } from "./OnlineBooking/PublicProfileSection";
import { RulesSection } from "./OnlineBooking/RulesSection";
import { useTranslations } from "next-intl";

export function OnlineBookingTab() {
    const tCommon = useTranslations("Common");
    const t = useTranslations("Booking");
    const { settings, loading, error, fetchSettings } = useFetchBookingSettings();
    const { updateSettings } = useUpdateBookingSettings();

    const [ latest, setCurrent ] = useState<BookingSettings | undefined>(undefined);
    const current = latest ?? settings;

    const [ statusError, setStatusError ] = useState<string | null>(null);

    const { report } = useSettingsAttention();
    const needsAttention = current ? current.bookingEnabled && !current.live : undefined;
    useEffect(() => {
        if (needsAttention !== undefined) report({ booking: needsAttention });
    }, [ needsAttention, report ]);

    if (!current) {
        if (error) return <InlineError message={error || tCommon("loadError")} />;
        return <p className="form-input-hint">{loading ? tCommon("loading") : ""}</p>;
    }

    return (
        <div className="settings-stack" data-testid="online-booking-tab">
            <OverviewSection
                settings={current}
                save={updateSettings}
                onSaved={setCurrent}
                onToggle={async (enabled) => {
                    setStatusError(null);
                    try {
                        setCurrent(await updateSettings({ bookingEnabled: enabled }));
                    } catch (err) {
                        setStatusError(err instanceof Error ? err.message : tCommon("saveError"));
                    }
                }}
                error={statusError}
            />
            <span className="form-input-hint" style={{ marginTop: -8 }} data-testid="online-booking-autosave-hint">
                {t("autosave")}
            </span>
            <AvailabilitySection
                onSaved={async () => {
                    const fresh = await fetchSettings();
                    if (fresh) setCurrent(fresh);
                    else setStatusError(tCommon("loadError"));
                }}
            />
            <RulesSection settings={current} save={updateSettings} onSaved={setCurrent} />
            <ApprovalSection settings={current} save={updateSettings} onSaved={setCurrent} />
            <PublicProfileSection settings={current} save={updateSettings} onSaved={setCurrent} />
        </div>
    );
}
