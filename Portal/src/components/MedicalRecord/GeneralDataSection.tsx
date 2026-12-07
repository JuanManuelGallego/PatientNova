import { FormValues, Sex } from "@/src/types/MedicalRecord";
import { useEnumLabels } from "@/src/i18n/enumLabels";
import { DateTimePicker } from "../DateTimePicker";
import { CustomSelect } from "../CustomSelect";
import { getAge } from "@/src/utils/TimeUtils";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";

export type IdentityKey = "name" | "nationalId" | "sex" | "birthDate" | "birthPlace";

type GeneralDataSectionProps = {
  form: Pick<FormValues, IdentityKey>;
  onChange: (key: IdentityKey, value: string) => void;
};

export function GeneralDataSection({ form, onChange }: GeneralDataSectionProps) {
  const labels = useEnumLabels();
  const timezone = useDisplayTimezone();
  return (
    <>
      <label className="form-label">
        Nombre completo
        <input
          className="form-input"
          type="text"
          value={form.name}
          onChange={(e) => onChange("name", e.target.value)}
          data-testid="general-data-name-input"
        />
      </label>
      <label className="form-label">
        Cédula
        <input
          className="form-input"
          type="text"
          value={form.nationalId}
          onChange={(e) => onChange("nationalId", e.target.value)}
          data-testid="general-data-national-id-input"
        />
      </label>
      <label className="form-label">
        Sexo
        <CustomSelect
          value={form.sex}
          placeholder="Seleccionar sexo…"
          options={Object.values(Sex).map((value) => ({ value, label: labels.sex(value) }))}
          onChange={(v) => onChange("sex", v)}
          data-testid="general-data-sex-select"
        />
      </label>
      <label className="form-label">
        Fecha de nacimiento
        <DateTimePicker
          date={form.birthDate || undefined}
          mode="calendarDay"
          onChange={(date) => onChange("birthDate", date)}
          data-testid="general-data-birth-date-input"
        />
      </label>
      <label className="form-label">
        Edad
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
        Lugar de nacimiento
        <input
          className="form-input"
          type="text"
          value={form.birthPlace}
          onChange={(e) => onChange("birthPlace", e.target.value)}
          data-testid="general-data-birth-place-input"
        />
        <span className="form-input-hint">Ciudad y departamento.</span>
      </label>
    </>
  );
}