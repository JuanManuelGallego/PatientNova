import { useState } from "react";
import { useDeleteAppointmentType } from "@/src/api/appointment-types/useDeleteAppointmentType";
import { AppointmentType } from "@/src/types/Appointment";
import { ConfirmDialog } from "./ConfirmDialog";
import { STATUS_ICONS } from "@/src/config/icons";
import { useTranslations } from "next-intl";

export function DeleteAppointmentTypeModal({
  appointmentType,
  onClose,
  onDelete,
}: {
  appointmentType: AppointmentType;
  onClose: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("Modals");
  const { deleteAppointmentType, loading } = useDeleteAppointmentType();
  const [ error, setError ] = useState<string | null>(null);

  async function handleConfirm() {
    setError(null);
    try {
      await deleteAppointmentType(appointmentType.id);
      onDelete();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("deleteFailed"));
    }
  }

  return (
    <ConfirmDialog
      icon={STATUS_ICONS.calendar}
      title={t("deleteAppointmentType.title")}
      confirmLabel={t("yesDelete")}
      loadingLabel={t("deactivating")}
      loading={loading}
      error={error}
      testId="delete-appointment-type-dialog"
      onClose={onClose}
      onConfirm={handleConfirm}
    >
      <p className="modal-confirm__text">
        {t.rich("deleteAppointmentType.body", { name: appointmentType.name, b: (chunks) => <strong>{chunks}</strong> })}
      </p>
    </ConfirmDialog>
  );
}
