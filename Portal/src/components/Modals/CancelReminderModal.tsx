import { ConfirmDialog } from "@/src/components/Modals/ConfirmDialog";
import { STATUS_ICONS } from "@/src/config/icons";
import { useUpdateReminder } from "@/src/api/reminders/useUpdateReminder";
import { Reminder, ReminderStatus } from "@/src/types/Reminder";
import { useState } from "react";
import { useTranslations } from "next-intl";

export function CancelReminderModal({
  reminder,
  onClose,
  onCanceled,
}: {
  reminder: Reminder;
  onClose: () => void;
  onCanceled: () => void;
}) {
  const t = useTranslations("Modals");
  const { updateReminder, loading } = useUpdateReminder();
  const [error, setError] = useState<string | null>(null);

  async function handleCancel() {
    setError(null);
    try {
      await updateReminder(reminder.id, { status: ReminderStatus.CANCELLED });
      onCanceled();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("unknownError"));
    }
  }

  return (
    <ConfirmDialog
      icon={STATUS_ICONS.ban}
      title={t("cancelReminder.title")}
      confirmLabel={t("yesCancel")}
      loadingLabel={t("cancelling")}
      loading={loading}
      error={error}
      testId="cancel-reminder"
      onClose={onClose}
      onConfirm={handleCancel}
    >
      <p className="modal-confirm__text">
        {t.rich("cancelReminder.body", {
          name: `${reminder.patient?.name ?? "—"} ${reminder.patient?.lastName ?? "—"}`,
          b: (chunks) => <strong>{chunks}</strong>,
        })}
      </p>
    </ConfirmDialog>
  );
}
