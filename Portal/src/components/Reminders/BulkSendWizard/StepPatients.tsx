"use client";

import { memo } from "react";
import { getPatientContact } from "@/src/types/Patient";
import { getAvatarColor, getInitials } from "@/src/utils/AvatarHelper";
import { ACTION_ICONS, CHANNEL_ICONS } from "@/src/config/icons";
import { StepPatientsProps } from "./types";
import { useEnumLabels } from "@/src/i18n/enumLabels";
import { useTranslations } from "next-intl";

export const StepPatients = memo(function StepPatients({
  eligible,
  selected,
  toggleAll,
  toggleOne,
  onBack,
  onNext,
}: StepPatientsProps) {
  const t = useTranslations("Reminders.bulk");
  const labels = useEnumLabels();
  return (
    <div
      className="table-card"
      style={{ padding: 28, display: "flex", flexDirection: "column", gap: 16 }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div>
          <div className="wizard-section-title" style={{ marginBottom: 2 }}>
            {t("pickPatients")}
          </div>
          <div className="patient-preview__detail">
            {t("selectedCount", { selected: selected.size, total: eligible.length })}
          </div>
        </div>
        <button
          onClick={toggleAll}
          className="btn-secondary"
          style={{ padding: "7px 16px", fontSize: 13 }}
        >
          {selected.size > 0 && selected.size === eligible.length
            ? t("deselectAll")
            : t("selectAll")}
        </button>
      </div>
      <div
        style={{
          maxHeight: 320,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: 8,
        }}
      >
        {eligible.length === 0 && (
          <div
            style={{
              textAlign: "center",
              padding: 32,
              color: "var(--c-gray-400)",
              fontSize: 14,
            }}
          >
            {t("noEligible")}
          </div>
        )}
        {eligible.map((p) => (
          <div
            key={p.id}
            onClick={() => toggleOne(p.id)}
            className={`patient-select-item${selected.has(p.id) ? " patient-select-item--selected" : ""}`}
          >
            <div
              className={`checkbox-box${selected.has(p.id) ? " checkbox-box--checked" : ""}`}
            >
              {selected.has(p.id) && <ACTION_ICONS.confirm size={12} />}
            </div>
            <div
              className="avatar avatar--sm"
              style={{ background: getAvatarColor(p.id) }}
            >
              {getInitials(p.name, p.lastName)}
            </div>
            <div style={{ flex: 1 }}>
              <div className="patient-preview__name">
                {p.name} {p.lastName}
              </div>
              <div
                className="patient-preview__detail"
                style={{ display: "flex", alignItems: "center", gap: 6 }}
                title={labels.channel(p.reminderChannel)}
              >
                {(() => {
                  const Icon = CHANNEL_ICONS[p.reminderChannel];
                  return Icon ? <Icon size={13} /> : null;
                })()}
                {getPatientContact(p)}
              </div>
            </div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <button onClick={onBack} className="btn-secondary" data-testid="bulk-send-back-button">
          {t("back")}
        </button>
        <button
          onClick={onNext}
          disabled={selected.size === 0}
          className="btn-primary"
          data-testid="bulk-send-next-button"
        >
          Continuar → ({selected.size})
        </button>
      </div>
    </div>
  );
});
