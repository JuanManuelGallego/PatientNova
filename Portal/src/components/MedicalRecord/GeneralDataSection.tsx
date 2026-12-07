import { FormValues, Sex } from "@/src/types/MedicalRecord";
import { useEnumLabels } from "@/src/i18n/enumLabels";
import { DateTimePicker } from "../DateTimePicker";
import { CustomSelect } from "../CustomSelect";
import { getAge } from "@/src/utils/TimeUtils";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useTranslations } from "next-intl";

export type IdentityKey = "name" | "nationalId" | "sex" | "birthDate" | "birthPlace";

type GeneralDataSectionProps = {
  form: Pick<FormValues, IdentityKey>;
  onChange: (key: IdentityKey, value: string) => void;
};

export function GeneralDataSection({ form, onChange }: GeneralDataSectionProps) {
  const t = useTranslations("Records");
  const labels = useEnumLabels();
  const timezone = useDisplayTimezone();
  return (
    <>
      <label className="form-label">
        {t("fullName")}
        <input
          className="form-input"
          type="text"
          value={form.name}
          onChange={(e) => onChange("name", e.target.value)}
          data-testid="general-data-name-input"
        />
      </label>
      <label className="form-label">
        {t("nationalId")}
        <input
          className="form-input"
          type="text"
          value={form.nationalId}
          onChange={(e) => onChange("nationalId", e.target.value)}
          data-testid="general-data-national-id-input"
        />
      </label>
      <label className="form-label">
        {t("sex")}
        <CustomSelect
          value={form.sex}
          placeholder={t("pickSex")}
          options={Object.values(Sex).map((value) => ({ value, label: labels.sex(value) }))}
          onChange={(v) => onChange("sex", v)}
          data-testid="general-data-sex-select"
        />
      </label>
      <label className="form-label">
        {t("birthDate")}
        <DateTimePicker
          date={form.birthDate || undefined}
          mode="calendarDay"
          onChange={(date) => onChange("birthDate", date)}
          data-testid="general-data-birth-date-input"
        />
      </label>
      <label className="form-label">
        {t("age")}
        <input
          className="form-input"
          type="text"
          value={form.birthDate ? (getAge(form.birthDate, timezone) ?? "—") : "—"}
          readOnly
          disabled
          data-testid="general-data-birth-age-display"
        />
      </label>
      <label className="form-label">
        {t("birthPlace")}
        <input
          className="form-input"
          type="text"
          value={form.birthPlace}
          onChange={(e) => onChange("birthPlace", e.target.value)}
          data-testid="general-data-birth-place-input"
        />
        <span className="form-input-hint">{t("birthPlaceHint")}</span>
      </label>
    </>
  );
}