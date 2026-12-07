import { useAutoSaveProfile } from "@/src/api/users/useUpdateProfile";
import { SaveStatusIndicator } from "@/src/components/Info/SaveStatusIndicator";
import { InlineError } from "@/src/components/Info/InlineError";
import { TextField } from "@/src/components/Form/TextField";
import { ImageField } from "@/src/components/Form/ImageField";
import { User } from "@/src/types/User";
import { useState } from "react";
import { useAuthContext } from "@/src/providers/AuthContext";
import { SettingsSection } from "./SettingsSection";
import { useTranslations } from "next-intl";

type BankingFields = {
  bankName: string;
  accountNumber: string;
  nationalId: string;
  bankingKey: string;
};

type PracticeSection = "logos" | "banking";

export function PracticeProfile() {
  const tCommon = useTranslations("Common");
  const t = useTranslations("Settings.practice");
  const { user } = useAuthContext();

  const [ fields, setFields ] = useState<BankingFields>(() => ({
    bankName: user?.bankName ?? "",
    accountNumber: user?.accountNumber ?? "",
    nationalId: user?.nationalId ?? "",
    bankingKey: user?.bankingKey ?? "",
  }));
  const [ logo, setLogo ] = useState<string | null>(user?.logo ?? null);
  const [ altLogo, setAltLogo ] = useState<string | null>(user?.altLogo ?? null);

  const autosave = useAutoSaveProfile();
  const [ activeSection, setActiveSection ] = useState<PracticeSection | null>(null);
  const [ imageError, setImageError ] = useState<{ section: PracticeSection; message: string } | null>(null);

  function saveIndicator(section: PracticeSection) {
    if (activeSection !== section) return null;
    return <SaveStatusIndicator saving={autosave.saving} status={autosave.status} error={autosave.error} testId="profile-save-state" />;
  }

  function sectionError(section: PracticeSection) {
    const message = imageError?.section === section
      ? imageError.message
      : activeSection === section ? autosave.error : null;
    if (!message) return null;
    return <div style={{ marginTop: 12 }}><InlineError message={message} /></div>;
  }

  function scheduleSave(section: PracticeSection, overrides: Partial<User> = {}) {
    setImageError(null);
    setActiveSection(section);
    autosave.schedule({
      logo: (overrides.logo ?? logo) || undefined,
      altLogo: (overrides.altLogo ?? altLogo) || undefined,
      bankName: (overrides.bankName ?? fields.bankName).trim() || undefined,
      accountNumber: (overrides.accountNumber ?? fields.accountNumber).trim() || undefined,
      nationalId: (overrides.nationalId ?? fields.nationalId).trim() || undefined,
      bankingKey: (overrides.bankingKey ?? fields.bankingKey).trim() || undefined,
      ...overrides,
    });
  }

  function setField<K extends keyof BankingFields>(key: K, value: string) {
    setFields((prev) => ({ ...prev, [ key ]: value }));
    scheduleSave("banking", { [ key ]: value } as Partial<User>);
  }

  function imageErrorFor(section: PracticeSection) {
    return (message: string) => setImageError(message ? { section, message } : null);
  }

  return (
    <div className="settings-stack">
      <SettingsSection title={t("logos")} description={t("logosHint")} status={saveIndicator("logos")}>
        <div className="form-grid-2">
          <ImageField
            label={t("mainLogo")}
            hint={t("mainLogoHint")}
            value={logo}
            onChange={(value) => {
              setLogo(value);
              scheduleSave("logos", { logo: value ?? undefined });
            }}
            onError={imageErrorFor("logos")}
            maxSide={800}
            sizeErrorMessage={t("logoTooLarge")}
            selectLabel={tCommon("upload")}
            removeLabel={tCommon("delete")}
          />
          <ImageField
            label={t("altLogo")}
            hint={t("altLogoHint")}
            value={altLogo}
            onChange={(value) => {
              setAltLogo(value);
              scheduleSave("logos", { altLogo: value ?? undefined });
            }}
            onError={imageErrorFor("logos")}
            maxSide={800}
            sizeErrorMessage={t("logoTooLarge")}
            selectLabel={tCommon("upload")}
            removeLabel={tCommon("delete")}
          />
        </div>
        {sectionError("logos")}
      </SettingsSection>

      <SettingsSection
        title={t("banking")}
        description={t("bankingHint")}
        status={saveIndicator("banking")}
      >
        <div className="form-grid-2">
          <TextField
            testId="profile-bank-name-input"
            label={t("bankName")}
            value={fields.bankName}
            onChange={(v) => setField("bankName", v)}
          />
          <TextField
            label={t("accountNumber")}
            value={fields.accountNumber}
            onChange={(v) => setField("accountNumber", v)}
          />
          <TextField
            label={t("nationalId")}
            value={fields.nationalId}
            onChange={(v) => setField("nationalId", v)}
          />
          <TextField
            label={t("bankingKey")}
            value={fields.bankingKey}
            onChange={(v) => setField("bankingKey", v)}
          />
        </div>
        {sectionError("banking")}
      </SettingsSection>
    </div>
  );
}
