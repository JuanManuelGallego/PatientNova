"use client";

import { useId, useState } from "react";
import {
    BookingSettings,
    BookingSettingsUpdate,
    MAX_BIO_LENGTH,
    MAX_CONTACT_HOURS_LENGTH,
    MAX_LEGAL_TEXT_LENGTH,
    MAX_SPECIALTY_LENGTH,
} from "@/src/types/Booking";
import { isE164, normalizePhone } from "@/src/utils/publicBooking";
import { CountryCodeInput } from "@/src/components/CountryCodeInput";
import { SaveStatusIndicator } from "@/src/components/Info/SaveStatusIndicator";
import { FieldError, InlineError } from "@/src/components/Info/InlineError";
import { useDebouncedSave } from "@/src/hooks/useDebouncedSave";
import { Switch } from "@/src/components/Form/Switch";
import { PROFILE_SECTION_ID, type SaveFn } from "./shared";
import { SettingsSection } from "../SettingsSection";
import { useTranslations } from "next-intl";

type ProfileForm = {
    specialty: string;
    bio: string;
    publicPhone: string;
    publicWhatsapp: string;
    legalName: string;
    privacyContact: string;
    contactHours: string;
};

function profileFormOf(s: BookingSettings): ProfileForm {
    return {
        specialty: s.specialty ?? "",
        bio: s.bio ?? "",
        publicPhone: s.publicPhone ?? "",
        publicWhatsapp: s.publicWhatsapp ?? "",
        legalName: s.legalName ?? "",
        privacyContact: s.privacyContact ?? "",
        contactHours: s.contactHours ?? "",
    };
}

const PHONE_FORMAT_ERROR = "phoneFormat" as const;

function parseProfile(form: ProfileForm) {
    const publicPhone = normalizePhone(form.publicPhone);
    const publicWhatsapp = normalizePhone(form.publicWhatsapp);
    const errors = {
        publicPhone: publicPhone && !isE164(publicPhone) ? PHONE_FORMAT_ERROR : null,
        publicWhatsapp: publicWhatsapp && !isE164(publicWhatsapp) ? PHONE_FORMAT_ERROR : null,
    };
    const body = {
        specialty: form.specialty.trim() || null,
        bio: form.bio.trim() || null,
        publicPhone: publicPhone || null,
        publicWhatsapp: publicWhatsapp || null,
        legalName: form.legalName.trim() || null,
        privacyContact: form.privacyContact.trim() || null,
        contactHours: form.contactHours.trim() || null,
    } satisfies BookingSettingsUpdate;
    return { body, errors, invalid: Object.values(errors).some(Boolean) };
}

function SearchVisibilityToggle({ settings, save, onSaved }: { settings: BookingSettings; save: SaveFn; onSaved: (s: BookingSettings) => void }) {
    const t = useTranslations("Booking.profile");
    const [ saving, setSaving ] = useState(false);
    const [ error, setError ] = useState<string | null>(null);

    async function handleChange(searchIndexable: boolean) {
        setSaving(true);
        setError(null);
        try {
            onSaved(await save({ searchIndexable }));
        } catch {
            setError(t("saveFailed"));
        } finally {
            setSaving(false);
        }
    }

    return (
        <div style={{ borderBottom: "1px solid var(--c-gray-100)", paddingBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <span style={{ fontWeight: 600, color: "var(--c-gray-900)" }}>{t("searchIndexable")}</span>
                <Switch
                    checked={settings.searchIndexable}
                    disabled={saving}
                    onChange={handleChange}
                    label={t("searchIndexable")}
                    testId="online-booking-search-indexable"
                />
            </div>
            <span className="form-input-hint" style={{ display: "block", marginTop: 8 }}>
                {t("searchHint")}
            </span>
            {error && <InlineError message={error} />}
        </div>
    );
}

export function PublicProfileSection({ settings, save, onSaved }: { settings: BookingSettings; save: SaveFn; onSaved: (s: BookingSettings) => void }) {
    const tProblems = useTranslations("Booking.problems");
    const t = useTranslations("Booking.profile");
    const [ form, setForm ] = useState<ProfileForm>(() => profileFormOf(settings));
    const [ initial ] = useState(() => parseProfile(profileFormOf(settings)).body);
    const autosave = useDebouncedSave<BookingSettingsUpdate>(async (body) => onSaved(await save(body)), { initial });
    const { errors } = parseProfile(form);
    const ids = useId();

    function change(patch: Partial<ProfileForm>) {
        const next = { ...form, ...patch };
        setForm(next);
        const parsed = parseProfile(next);
        if (parsed.invalid) autosave.cancel();
        else autosave.schedule(parsed.body);
    }

    function phoneField(field: keyof typeof errors, label: string, hint: string, testId: string) {
        const err = errors[ field ];
        const errId = `${ids}-${field}-error`;
        return (
            <label className="form-label">
                {label}
                <CountryCodeInput
                    value={form[ field ] || undefined}
                    onChange={(v) => change({ [ field ]: v })}
                    aria-invalid={!!err}
                    aria-describedby={err ? errId : undefined}
                    data-testid={testId}
                />
                {err ? <FieldError id={errId} message={tProblems(err)} /> : <span className="form-input-hint">{hint}</span>}
            </label>
        );
    }

    return (
        <SettingsSection title={t("title")} status={<SaveStatusIndicator saving={autosave.saving} status={autosave.status} error={autosave.error} testId="online-booking-profile-save-state" />} id={PROFILE_SECTION_ID}>
            <div className="form-stack" data-testid="online-booking-profile">
                <span className="form-input-hint" style={{ alignSelf: "flex-start" }}>
                    {t("visible")}
                </span>
                <SearchVisibilityToggle settings={settings} save={save} onSaved={onSaved} />
                <label className="form-label">
                    {t("specialty")}
                    <input className="form-input" maxLength={MAX_SPECIALTY_LENGTH}
                        value={form.specialty} onChange={(e) => change({ specialty: e.target.value })} data-testid="online-booking-specialty" />
                </label>
                <label className="form-label">
                    {t("bio")}
                    <textarea className="form-input form-input--textarea" rows={4} maxLength={MAX_BIO_LENGTH}
                        value={form.bio} onChange={(e) => change({ bio: e.target.value })} data-testid="online-booking-bio" />
                    <span className="form-input-hint">{t("bioHint")}</span>
                    <span className="form-input-hint">{t("bioCount", { count: form.bio.length, max: MAX_BIO_LENGTH })}</span>
                </label>
                <div className="form-grid-2">
                    {phoneField("publicPhone", t("publicPhone"), t("publicPhoneHint"), "online-booking-public-phone")}
                    {phoneField("publicWhatsapp", t("publicWhatsapp"), t("publicWhatsappHint"), "online-booking-public-whatsapp")}
                </div>
                <span className="form-input-hint" style={{ alignSelf: "flex-start" }}>
                    {t("legalHint")}
                </span>
                <label className="form-label">
                    {t("legalName")}
                    <input className="form-input" maxLength={MAX_LEGAL_TEXT_LENGTH}
                        value={form.legalName} onChange={(e) => change({ legalName: e.target.value })} data-testid="online-booking-legal-name" />
                    <span className="form-input-hint">{t("legalNameHint")}</span>
                </label>
                <label className="form-label">
                    {t("privacyContact")}
                    <input className="form-input" maxLength={MAX_LEGAL_TEXT_LENGTH}
                        value={form.privacyContact} onChange={(e) => change({ privacyContact: e.target.value })} data-testid="online-booking-privacy-contact" />
                    <span className="form-input-hint">{t("privacyContactHint")}</span>
                </label>
                <label className="form-label">
                    {t("contactHours")}
                    <input className="form-input" maxLength={MAX_CONTACT_HOURS_LENGTH}
                        value={form.contactHours} onChange={(e) => change({ contactHours: e.target.value })} data-testid="online-booking-contact-hours" />
                    <span className="form-input-hint">{t("contactHoursHint")}</span>
                </label>
                {autosave.error && <InlineError message={autosave.error} />}
            </div>
        </SettingsSection>
    );
}
