import { Patient } from "@/src/types/Patient";
import { ReminderMode, ReminderForm } from "@/src/types/Reminder";
import { Appointment } from "@/src/types/Appointment";
import { ACTION_ICONS } from "@/src/config/icons";
import { fmtDate } from "@/src/utils/TimeUtils";
import { PatientAutocomplete } from "@/src/components/PatientAutocomplete";
import { CustomSelect } from "@/src/components/CustomSelect";
import { DateTimeField } from "@/src/components/Pickers/DateTimeField";
import { RequiredField } from "@/src/components/Info/Required";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useTranslations } from "next-intl";

export function SendModeAndPatientStep({
  sendMode,
  setMode,
  form,
  setForm,
  patients,
  patientAppointments,
  onPatientChange,
  onAppointmentChange,
}: {
  sendMode: ReminderMode;
  setMode: (m: ReminderMode) => void;
  form: ReminderForm;
  setForm: React.Dispatch<React.SetStateAction<ReminderForm>>;
  patients: Patient[];
  patientAppointments: Appointment[];
  onPatientChange: (patientId: string) => void;
  onAppointmentChange: (appointmentId: string) => void;
}) {
  const t = useTranslations("ReminderModal");
  const timezone = useDisplayTimezone();
  return (
    <div className="form-stack">
      <div>
        <div className="channel-section-label">
          <RequiredField label={t("sendType")} />
        </div>
        <div className="form-grid-2">
          {(
            [
              {
                key: ReminderMode.IMMEDIATE,
                title: t("sendNow"),
                sub: t("sendNowSub"),
              },
              {
                key: ReminderMode.SCHEDULED,
                title: t("schedule"),
                sub: t("scheduleSub"),
              },
            ]
          ).map((opt) => (
            <button
              key={opt.key}
              onClick={() => setMode(opt.key)}
              className={`selection-card selection-card--column${sendMode === opt.key ? " selection-card--active" : ""}`}
            >
              <span className="patient-preview__name">{opt.title}</span>
              <span className="patient-preview__detail">{opt.sub}</span>
              {sendMode === opt.key && (
                <span
                  style={{
                    marginLeft: "auto",
                    color: "var(--c-brand)",
                    fontSize: 16,
                    alignSelf: "flex-end",
                  }}
                >
                  <ACTION_ICONS.confirm size={16} />
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      {sendMode === ReminderMode.SCHEDULED && (
        <DateTimeField
          label={<RequiredField label={t("sendAt")} />}
          when="future"
          value={form.sendAt}
          onChange={(d) => setForm((f) => ({ ...f, sendAt: d }))}
          testId="reminder-send-at-picker"
        />
      )}
      <label className="form-label">
        <RequiredField label={t("patient")} />
        <PatientAutocomplete
          disabled={patients.length === 0}
          value={form.patientId}
          placeholder={t("pickPatient")}
          data-testid="reminder-patient"
          onChange={onPatientChange}
        />
      </label>
      {form.patientId && (
        <label className="form-label">
          {t("linkAppointment")}
          <CustomSelect
            disabled={!patientAppointments || patientAppointments.length === 0}
            value={form.appointmentId ?? ""}
            placeholder={
              patientAppointments && patientAppointments.length > 0
                ? t("noAppointmentLinked")
                : t("noAppointmentsForPatient")
            }
            options={
              patientAppointments && patientAppointments.length > 0
                ? [
                  { value: "", label: t("noAppointmentLinked") },
                  ...patientAppointments.map((a) => ({
                    value: a.id,
                    label: t("appointmentOption", { date: fmtDate(a.startAt, timezone), type: a.appointmentType?.name ?? t("appointment") }),
                  })),
                ]
                : [ { value: "", label: t("noAppointments") } ]
            }
            onChange={onAppointmentChange}
          />
          <span className="form-input-hint">
            {patientAppointments && patientAppointments.length > 0
              ? t("linkHint")
              : t("noUpcoming")}
          </span>
        </label>
      )}
    </div>
  );
}
