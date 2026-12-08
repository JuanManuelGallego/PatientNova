import { DateTimeField } from "@/src/components/Pickers/DateTimeField";
import { Reminder, ReminderStatus } from "@/src/types/Reminder";
import { useState } from "react";
import { RequiredField } from "../Info/Required";
import { useUpdateReminder } from "@/src/api/reminders/useUpdateReminder";
import { ACTION_ICONS, STATUS_ICONS } from "@/src/config/icons";
import { useFocusTrap } from "@/src/hooks/useFocusTrap";
import { useEnumLabels } from "@/src/i18n/enumLabels";
import { useTranslations } from "next-intl";

export function EditScheduledReminderModal({
  reminder,
  onClose,
  onSaved,
}: {
  reminder: Reminder;
  onClose: () => void;
  onSaved: () => void;
}) {
  const tCommon = useTranslations("Common");
  const t = useTranslations("Modals");
  const labels = useEnumLabels();
  const [sendAt, setsendAt] = useState(reminder.sendAt);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { updateReminder } = useUpdateReminder();
  const { ref, handleKeyDown } = useFocusTrap<HTMLDivElement>(onClose);

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      await updateReminder(reminder.id, {
        sendAt,
        status: ReminderStatus.PENDING,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("error"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose} onKeyDown={handleKeyDown}>
      <div
        ref={ref}
        className="modal-panel modal-panel--sm"
        onClick={(e) => e.stopPropagation()}
        data-testid="edit-reminder-modal-panel"
      >
        <div className="modal-header">
          <h2 className="modal-title modal-title--sm">
            {t("editReminder.title")}
          </h2>
          <button onClick={onClose} className="btn-close">
            <ACTION_ICONS.close size={16} />
          </button>
        </div>
        <div className="summary-card" style={{ marginBottom: 20 }}>
          <div className="summary-row">
            <span className="summary-row__key">{t("editReminder.channel")}</span>
            <span className="summary-row__value">
              {labels.channel(reminder.channel)}
            </span>
          </div>
          <div className="summary-row">
            <span className="summary-row__key">{t("editReminder.recipient")}</span>
            <span className="summary-row__value">
              {reminder.patient?.name ?? "—"}{" "}
              {reminder.patient?.lastName ?? "—"}
            </span>
          </div>
        </div>
        {error && (
          <div className="error-inline" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <STATUS_ICONS.warning size={14} /> {error}
          </div>
        )}
        <DateTimeField
          label={<RequiredField label={t("editReminder.when")} />}
          when="future"
          value={sendAt}
          onChange={setsendAt}
          testId="edit-reminder-send-at-picker"
        />
        <div className="modal-footer modal-footer--stretch">
          <button
            onClick={onClose}
            className="btn-secondary btn-block"
            disabled={saving}
            data-testid="edit-reminder-cancel-button"
          >
            {tCommon("cancel")}
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="btn-primary btn-block"
            data-testid="edit-reminder-save-button"
          >
            {saving ? tCommon("saving") : t("editReminder.reschedule")}
          </button>
        </div>
      </div>
    </div>
  );
}
