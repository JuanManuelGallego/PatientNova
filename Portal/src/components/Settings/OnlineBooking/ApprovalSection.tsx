"use client";

import { useId, useState } from "react";
import { BookingApprovalMode, BookingSettings } from "@/src/types/Booking";
import { SaveStatusIndicator } from "@/src/components/Info/SaveStatusIndicator";
import { InlineError } from "@/src/components/Info/InlineError";
import { useDebouncedSave } from "@/src/hooks/useDebouncedSave";
import { type SaveFn } from "./shared";
import { SettingsSection } from "../SettingsSection";
import { useTranslations } from "next-intl";

const APPROVAL_OPTIONS: BookingApprovalMode[] = [ "AUTO_CONFIRM", "REQUIRE_APPROVAL" ];

export function ApprovalSection({ settings, save, onSaved }: { settings: BookingSettings; save: SaveFn; onSaved: (s: BookingSettings) => void }) {
    const t = useTranslations("Booking.approval");
    const [ mode, setMode ] = useState<BookingApprovalMode>(settings.bookingApprovalMode);
    const autosave = useDebouncedSave<BookingApprovalMode>(
        async (bookingApprovalMode) => onSaved(await save({ bookingApprovalMode })),
        { initial: settings.bookingApprovalMode },
    );
    const name = useId();

    function handleChange(next: BookingApprovalMode) {
        setMode(next);
        autosave.schedule(next);
    }

    return (
        <SettingsSection title={t("title")} status={<SaveStatusIndicator saving={autosave.saving} status={autosave.status} error={autosave.error} testId="online-booking-approval-save-state" />} testId="online-booking-approval">
            <div className="form-stack">
                <fieldset className="form-stack form-fieldset-plain">
                    <legend className="sr-only">{t("legend")}</legend>
                    {APPROVAL_OPTIONS.map((value) => (
                        <label key={value} style={{ display: "flex", gap: 10, alignItems: "flex-start", cursor: "pointer" }}>
                            <input
                                type="radio"
                                name={name}
                                value={value}
                                checked={mode === value}
                                onChange={() => handleChange(value)}
                                className="radio"
                                data-testid={`online-booking-approval-${value.toLowerCase().replace("_", "-")}`}
                            />
                            <span>
                                <span style={{ fontWeight: 600, color: "var(--c-gray-900)" }}>{t(value)}</span>
                                <span className="form-input-hint" style={{ display: "block" }}>{t(`${value}_hint`)}</span>
                            </span>
                        </label>
                    ))}
                </fieldset>
                {settings.bookingApprovalMode === "REQUIRE_APPROVAL" && (
                    <span className="form-input-hint">
                        {t("backToAuto")}
                    </span>
                )}
                {autosave.error && <InlineError message={autosave.error} />}
            </div>
        </SettingsSection>
    );
}
