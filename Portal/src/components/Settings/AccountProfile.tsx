import { useAutoSaveProfile } from "@/src/api/users/useUpdateProfile";
import { SaveStatusIndicator } from "@/src/components/Info/SaveStatusIndicator";
import { InlineError } from "@/src/components/Info/InlineError";
import { TextField } from "@/src/components/Form/TextField";
import { ImageField } from "@/src/components/Form/ImageField";
import { User } from "@/src/types/User";
import { getInitials } from "@/src/utils/AvatarHelper";
import { COMMON_TIMEZONES, timezoneLabel } from "@/src/utils/TimeUtils";
import { useState } from "react";
import { useAuthContext } from "@/src/providers/AuthContext";
import { CustomSelect } from "@/src/components/CustomSelect";
import { DEFAULT_LANGUAGE, LANGUAGE_NAMES, UI_LANGUAGES, type Language } from "@/src/i18n/languages";
import { SettingsSection } from "./SettingsSection";
import { useTranslations } from "next-intl";

type AccountFields = {
  firstName: string;
  lastName: string;
  displayName: string;
  jobTitle: string;
};

type AccountSection = "photo" | "personal";

function AvatarFallback({ initials }: { initials: string }) {
  return (
    <div
      style={{
        width: 100,
        height: 100,
        aspectRatio: "1",
        flexShrink: 0,
        borderRadius: "50%",
        background: "var(--c-brand-accent)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 30,
        fontWeight: 700,
        color: "#fff",
        border: "3px solid var(--c-gray-200)",
      }}
    >
      {initials}
    </div>
  );
}

export function AccountProfile() {
  const t = useTranslations("Settings.account");
  const { user } = useAuthContext();

  const [ fields, setFields ] = useState<AccountFields>(() => ({
    firstName: user?.firstName ?? "",
    lastName: user?.lastName ?? "",
    displayName: user?.displayName ?? "",
    jobTitle: user?.jobTitle ?? "",
  }));
  const [ timezone, setTimezone ] = useState(user?.timezone ?? "America/Bogota");
  const [ language, setLanguage ] = useState<Language>(user?.language ?? DEFAULT_LANGUAGE);
  const [ avatar, setAvatar ] = useState<string | null>(user?.avatar ?? null);

  const autosave = useAutoSaveProfile();
  const [ activeSection, setActiveSection ] = useState<AccountSection | null>(null);
  const [ imageError, setImageError ] = useState<string | null>(null);

  const initials = getInitials(
    user?.firstName?.[ 0 ] ?? "?",
    user?.lastName?.[ 0 ] ?? "?",
  );

  function saveIndicator(section: AccountSection) {
    if (activeSection !== section) return null;
    return <SaveStatusIndicator saving={autosave.saving} status={autosave.status} error={autosave.error} testId="profile-save-state" />;
  }

  function sectionError(section: AccountSection) {
    const message = section === "photo" && imageError
      ? imageError
      : activeSection === section ? autosave.error : null;
    if (!message) return null;
    return <div style={{ marginTop: 12 }}><InlineError message={message} /></div>;
  }

  function scheduleSave(section: AccountSection, overrides: Partial<User> = {}) {
    setImageError(null);
    setActiveSection(section);
    autosave.schedule({
      firstName: (overrides.firstName ?? fields.firstName).trim() || undefined,
      lastName: (overrides.lastName ?? fields.lastName).trim() || undefined,
      displayName: (overrides.displayName ?? fields.displayName).trim() || undefined,
      jobTitle: (overrides.jobTitle ?? fields.jobTitle).trim() || undefined,
      avatar: (overrides.avatar ?? avatar) || undefined,
      timezone: (overrides.timezone ?? timezone) || undefined,
      ...overrides,
    });
  }

  function setField<K extends keyof AccountFields>(key: K, value: string) {
    setFields((prev) => ({ ...prev, [ key ]: value }));
    scheduleSave("personal", { [ key ]: value } as Partial<User>);
  }

  function handleLanguageChange(value: string) {
    setLanguage(value as Language);
    scheduleSave("personal", { language: value as Language });
    autosave.flush();
  }

  function handleTimezoneChange(value: string) {
    setTimezone(value);
    scheduleSave("personal", { timezone: value });
    autosave.flush();
  }

  return (
    <div className="settings-stack">
      <SettingsSection title={t("photo")} status={saveIndicator("photo")}>
        <div style={{ display: "flex", justifyContent: "center" }}>
          <ImageField
            variant="circle"
            value={avatar}
            fallback={<AvatarFallback initials={initials} />}
            onChange={(value) => {
              setAvatar(value);
              scheduleSave("photo", { avatar: value ?? undefined });
            }}
            onError={(message) => setImageError(message || null)}
            maxSide={256}
            format="image/jpeg"
            selectLabel={t("pickImage")}
            removeLabel={t("removePhoto")}
          />
        </div>
        {sectionError("photo")}
      </SettingsSection>

      <SettingsSection title={t("personal")} status={saveIndicator("personal")}>
        <div className="form-stack">
          <div className="form-grid-2">
            <TextField
              testId="profile-first-name-input"
              label={t("firstName")}
              value={fields.firstName}
              onChange={(v) => setField("firstName", v)}
            />
            <TextField
              testId="profile-last-name-input"
              label={t("lastName")}
              value={fields.lastName}
              onChange={(v) => setField("lastName", v)}
            />
          </div>
          <TextField
            label={t("displayName")}
            value={fields.displayName}
            onChange={(v) => setField("displayName", v)}
            placeholder={`${fields.firstName.trim()} ${fields.lastName.trim()}`.trim() || undefined}
            hint={t("displayNameHint")}
          />
          <TextField
            label={t("jobTitle")}
            value={fields.jobTitle}
            onChange={(v) => setField("jobTitle", v)}
          />
          <label className="form-label">
            {t("email")}
            <input
              className="form-input"
              type="email"
              value={user?.email ?? ""}
              disabled
              readOnly
              data-testid="profile-email"
            />
          </label>
          <label className="form-label">
            {t("language")}
            <CustomSelect
              value={language}
              onChange={handleLanguageChange}
              options={UI_LANGUAGES.map((l) => ({ value: l, label: LANGUAGE_NAMES[ l ] }))}
              data-testid="profile-language-select"
            />
            <span className="form-input-hint">{t("languageHint")}</span>
          </label>
          <label className="form-label">
            {t("timezone")}
            <CustomSelect
              value={timezone}
              onChange={handleTimezoneChange}
              options={COMMON_TIMEZONES.map((tz) => ({
                value: tz,
                label: timezoneLabel(tz),
              }))}
            />
            <span className="form-input-hint">
              {t("timezoneHint")}
            </span>
          </label>
        </div>
        {sectionError("personal")}
      </SettingsSection>
    </div>
  );
}
