import { useState } from "react";
import { useDeleteLocation } from "@/src/api/locations/useDeleteLocation";
import { AppointmentLocation } from "@/src/types/Appointment";
import { ConfirmDialog } from "./ConfirmDialog";
import { STATUS_ICONS } from "@/src/config/icons";
import { useTranslations } from "next-intl";

export function DeleteLocationModal({
  location,
  onClose,
  onDelete,
}: {
  location: AppointmentLocation;
  onClose: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("Modals");
  const { deleteLocation, loading } = useDeleteLocation();
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setError(null);
    try {
      await deleteLocation(location.id);
      onDelete();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("deleteFailed"));
    }
  }

  return (
    <ConfirmDialog
      icon={STATUS_ICONS.mapPin}
      title={t("deleteLocation.title")}
      confirmLabel={t("yesDelete")}
      loadingLabel={t("deactivating")}
      loading={loading}
      error={error}
      testId="delete-location-dialog"
      onClose={onClose}
      onConfirm={handleConfirm}
    >
      <p className="modal-confirm__text">
        {t.rich("deleteLocation.body", { name: location.name, b: (chunks) => <strong>{chunks}</strong> })}
      </p>
    </ConfirmDialog>
  );
}
