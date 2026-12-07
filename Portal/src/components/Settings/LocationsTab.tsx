import { useFetchLocations } from "@/src/api/locations/useFetchLocations";
import { SaveStatusIndicator } from "@/src/components/Info/SaveStatusIndicator";
import { LocationCard } from "@/src/components/LocationCard";
import { DeleteLocationModal } from "@/src/components/Modals/DeleteLocationModal";
import { MapPin } from "lucide-react";
import { LocationModal } from "@/src/components/Modals/LocationModal";
import { AppointmentLocation } from "@/src/types/Appointment";
import { useState } from "react";
import { useSavedFlash } from "@/src/hooks/useSavedFlash";
import { SettingsList } from "./SettingsList";
import { useSettingsAttention } from "@/src/providers/SettingsAttentionContext";
import { useTranslations } from "next-intl";

export function LocationsTab({ onReady }: { onReady?: () => void } = {}) {
  const t = useTranslations("Settings.locations");
  const { data, loading, error, fetchLocations } = useFetchLocations();
  const saved = useSavedFlash();
  const { refresh: refreshAttention } = useSettingsAttention();

  const [ modalLocation, setModalLocation ] = useState<AppointmentLocation | null | undefined>(undefined);
  const [ deleteTarget, setDeleteTarget ] = useState<AppointmentLocation | null>(null);

  function handleSaved() {
    saved.flash();
    fetchLocations();
    refreshAttention();
  }

  return (
    <div className="settings-stack">
      <SettingsList<AppointmentLocation>
        id="locations"
        title={t("title")}
        description={t("description")}
        newLabel={t("new")}
        newTestId="settings-new-location-button"
        onNew={() => setModalLocation(null)}
        items={data ?? undefined}
        loading={loading}
        error={error}
        onRetry={() => fetchLocations()}
        empty={{ icon: MapPin, title: t("emptyTitle"), sub: t("emptySub") }}
        onReady={onReady}
        status={<SaveStatusIndicator saving={false} status={saved.active ? "saved" : "idle"} testId="locations-save-state" />}
        renderItem={(loc) => (
          <LocationCard
            key={loc.id}
            loc={loc}
            onEdit={() => setModalLocation(loc)}
            onDelete={() => setDeleteTarget(loc)}
          />
        )}
      />
      {modalLocation !== undefined && (
        <LocationModal
          location={modalLocation}
          onClose={() => setModalLocation(undefined)}
          onSaved={handleSaved}
        />
      )}
      {deleteTarget && (
        <DeleteLocationModal
          location={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDelete={() => {
            setDeleteTarget(null);
            fetchLocations();
            refreshAttention();
          }}
        />
      )}
    </div>
  );
}
