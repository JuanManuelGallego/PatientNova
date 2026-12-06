import { useFetchAppointmentTypes } from "@/src/api/appointment-types/useFetchAppointmentTypes";
import { AppointmentTypeCard } from "@/src/components/AppointmentTypeCard";
import { SaveStatusIndicator } from "@/src/components/Info/SaveStatusIndicator";
import { AppointmentTypeModal } from "@/src/components/Modals/AppointmentTypeModal";
import { Brain } from "lucide-react";
import { DeleteAppointmentTypeModal } from "@/src/components/Modals/DeleteAppointmentTypeModal";
import { AppointmentType } from "@/src/types/Appointment";
import { useState } from "react";
import { useSavedFlash } from "@/src/hooks/useSavedFlash";
import { SettingsList } from "./SettingsList";
import { useSettingsAttention } from "@/src/providers/SettingsAttentionContext";
import { useTranslations } from "next-intl";

export function AppointmentTypesTab({ onReady }: { onReady?: () => void } = {}) {
  const t = useTranslations("Settings.appointmentTypes");
  const { data, loading, error, fetchAppointmentTypes } = useFetchAppointmentTypes();
  const saved = useSavedFlash();
  const { refresh: refreshAttention } = useSettingsAttention();

  const [ modalType, setModalType ] = useState<AppointmentType | null | undefined>(undefined);
  const [ deleteTarget, setDeleteTarget ] = useState<AppointmentType | null>(null);

  function handleSaved() {
    saved.flash();
    fetchAppointmentTypes();
    refreshAttention();
  }

  return (
    <div className="settings-stack">
      <SettingsList<AppointmentType>
        id="appointment-types"
        title={t("title")}
        description={t("description")}
        newLabel={t("new")}
        newTestId="settings-new-type-button"
        onNew={() => setModalType(null)}
        items={data ?? undefined}
        loading={loading}
        error={error}
        onRetry={() => fetchAppointmentTypes()}
        empty={{ icon: Brain, title: t("emptyTitle"), sub: t("emptySub") }}
        onReady={onReady}
        status={<SaveStatusIndicator saving={false} status={saved.active ? "saved" : "idle"} testId="appointment-types-save-state" />}
        renderItem={(t) => (
          <AppointmentTypeCard
            key={t.id}
            type={t}
            onEdit={() => setModalType(t)}
            onDelete={() => setDeleteTarget(t)}
          />
        )}
      />
      {modalType !== undefined && (
        <AppointmentTypeModal
          appointmentType={modalType}
          onClose={() => setModalType(undefined)}
          onSaved={handleSaved}
        />
      )}
      {deleteTarget && (
        <DeleteAppointmentTypeModal
          appointmentType={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDelete={() => {
            setDeleteTarget(null);
            fetchAppointmentTypes();
            refreshAttention();
          }}
        />
      )}
    </div>
  );
}
