import { ConfirmDialog } from "@/src/components/Modals/ConfirmDialog";
import { ACTION_ICONS } from "@/src/config/icons";
import { Patient, PatientStatus } from "@/src/types/Patient";
import { useState } from "react";
import { useUpdatePatient } from "@/src/api/patients/useUpdatePatient";
import { useTranslations } from "next-intl";

export function TogglePatientModal({
  patient,
  onClose,
  onDone,
}: {
  patient: Patient;
  onClose: () => void;
  onDone: () => void;
}) {
  const tCommon = useTranslations("Common");
  const t = useTranslations("Modals");
  const { updatePatient, loading } = useUpdatePatient();
  const [error, setError] = useState<string | null>(null);

  const isActive = patient.status === PatientStatus.ACTIVE;

  async function handleToggle() {
    setError(null);
    try {
      await updatePatient(patient.id, {
        status: isActive ? PatientStatus.INACTIVE : PatientStatus.ACTIVE,
      });
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("unknownError"));
    }
  }

  return (
    <ConfirmDialog
      icon={isActive ? ACTION_ICONS.cancel : ACTION_ICONS.retry}
      title={isActive ? t("togglePatient.deactivate") : t("togglePatient.reactivate")}
      confirmLabel={isActive ? t("togglePatient.yesDeactivate") : t("togglePatient.yesReactivate")}
      confirmVariant={isActive ? "danger" : "success"}
      loadingLabel={isActive ? t("deactivating") : t("togglePatient.reactivating")}
      cancelLabel={tCommon("cancel")}
      loading={loading}
      error={error}
      testId="delete-patient"
      onClose={onClose}
      onConfirm={handleToggle}
    >
      <p className="modal-confirm__text">
        {t.rich(isActive ? "togglePatient.askDeactivate" : "togglePatient.askReactivate", {
          name: `${patient.name} ${patient.lastName}`,
          b: (chunks) => <strong>{chunks}</strong>,
        })}
      </p>
      <p className="modal-confirm__text">
        {isActive
          ? t("togglePatient.deactivateBody")
          : t("togglePatient.reactivateBody")}
      </p>
    </ConfirmDialog>
  );
}
