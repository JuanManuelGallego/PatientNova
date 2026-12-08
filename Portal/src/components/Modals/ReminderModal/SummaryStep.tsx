import { Patient } from "@/src/types/Patient";
import {
  ReminderMode,
  Channel,
  ReminderForm,
} from "@/src/types/Reminder";
import { Appointment } from "@/src/types/Appointment";
import { fmtDateTime, fmtDate } from "@/src/utils/TimeUtils";
import { TwilioTemplate } from "@/src/utils/twilioConfig";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useEnumLabels } from "@/src/i18n/enumLabels";
import { useTranslations } from "next-intl";

export function SummaryStep({
  form,
  selectedPatient,
  sendMode,
  channel,
  selectedTemplate,
  preview,
  selectedAppointment,
}: {
  form: ReminderForm;
  selectedPatient: Patient | undefined;
  sendMode: ReminderMode;
  channel: Channel | undefined;
  selectedTemplate: TwilioTemplate;
  preview: string;
  selectedAppointment: Appointment | null | undefined;
}) {
  const t = useTranslations("ReminderModal");
  const labels = useEnumLabels();
  const timezone = useDisplayTimezone();
  const resolvedTo =
    channel === Channel.WHATSAPP
      ? (selectedPatient?.whatsappNumber ?? "—")
      : channel === Channel.SMS
        ? (selectedPatient?.smsNumber ?? "—")
        : (selectedPatient?.email ?? "—");

  return (
    <div className="form-stack">
      <div className="summary-card">
        <div className="summary-card__label">{t("summary")}</div>
        {[
          {
            k: t("patient"),
            v: selectedPatient
              ? `${selectedPatient.name} ${selectedPatient.lastName}`
              : "—",
          },
          { k: t("channel"), v: channel ? labels.channel(channel) : "—" },
          { k: t("template"), v: selectedTemplate.label },
          {
            k: t("linkedAppointment"),
            v: selectedAppointment
              ? t("appointmentOption", { date: fmtDate(selectedAppointment.startAt, timezone), type: selectedAppointment.appointmentType?.name ?? t("appointment") })
              : t("none"),
          },
          {
            k: t("sendsTo"),
            v: resolvedTo,
          },
          {
            k: t("scheduled"),
            v:
              sendMode === ReminderMode.IMMEDIATE
                ? t("immediately")
                : form.sendAt
                  ? fmtDateTime(form.sendAt, timezone)
                  : "—",
          },
        ].map(({ k, v }) => (
          <div key={k} className="summary-row">
            <span className="summary-row__key">{k}</span>
            <span className="summary-row__value">{v}</span>
          </div>
        ))}
        <div className="summary-card__divider">
          <div className="summary-card__sublabel">{t("message")}</div>
          <div className="summary-card__body">{preview || form.message || "—"}</div>
        </div>
      </div>
    </div>
  );
}
