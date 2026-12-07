import { ConfirmDialog } from "@/src/components/Modals/ConfirmDialog";
import { STATUS_ICONS } from "@/src/config/icons";
import { useUpdateAppointment } from "@/src/api/appointments/useUpdateAppointment";
import { useUpdateReminder } from "@/src/api/reminders/useUpdateReminder";
import { Appointment, AppointmentStatus } from "@/src/types/Appointment";
import { ReminderStatus } from "@/src/types/Reminder";
import { fmtDate } from "@/src/utils/TimeUtils";
import { useState } from "react";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useTranslations } from "next-intl";

export function CancelAppointmentModal({
  appt,
  onClose,
  onCanceled,
}: {
  appt: Appointment;
  onClose: () => void;
  onCanceled: () => void;
}) {
  const t = useTranslations("Modals");
  const timezone = useDisplayTimezone();
  const { updateAppointment, loading: cancelingAppt } = useUpdateAppointment();
  const { updateReminder, loading: cancelingReminder } = useUpdateReminder();
  const [error, setError] = useState<string | null>(null);
  const loading = cancelingAppt || cancelingReminder;

  async function handleCancel() {
    setError(null);
    try {
      await updateAppointment(appt.id, { status: AppointmentStatus.CANCELLED });
      if (appt.reminder && appt.reminder.id)
        await updateReminder(appt.reminder.id, {
          status: ReminderStatus.CANCELLED,
        });
      onCanceled();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("error"));
    }
  }

  return (
    <ConfirmDialog
      icon={STATUS_ICONS.ban}
      title={t("cancelAppointment.title")}
      confirmLabel={t("yesCancel")}
      loadingLabel={t("cancelling")}
      loading={loading}
      error={error}
      nested
      testId="cancel-appointment"
      onClose={onClose}
      onConfirm={handleCancel}
    >
      <p className="modal-confirm__text">
        {t.rich("cancelAppointment.body", {
          name: `${appt.patient.name} ${appt.patient.lastName}`,
          date: fmtDate(appt.startAt, timezone),
          br: () => <br />,
          b: (chunks) => <strong>{chunks}</strong>,
        })}
      </p>
    </ConfirmDialog>
  );
}
