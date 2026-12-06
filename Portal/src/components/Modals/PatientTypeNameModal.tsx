"use client";

import { useState } from "react";
import { useFocusTrap } from "@/src/hooks/useFocusTrap";
import { ACTION_ICONS, STATUS_ICONS } from "@/src/config/icons";
import { RequiredField } from "../Info/Required";
import { useCreatePatientType, useRenamePatientType } from "@/src/api/patient-types/usePatientTypeMutations";
import { PatientType } from "@/src/types/PatientType";
import { useTranslations } from "next-intl";

export function PatientTypeNameModal({
  patientType,
  onClose,
  onSaved,
}: {
  patientType: PatientType | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const tCommon = useTranslations("Common");
  const t = useTranslations("Modals");
  const isEdit = !!patientType;
  const { createPatientType, loading: creating } = useCreatePatientType();
  const { renamePatientType, loading: renaming } = useRenamePatientType();
  const { ref: trapRef, handleKeyDown: trapKeyDown } = useFocusTrap<HTMLDivElement>(onClose);
  const [ name, setName ] = useState(patientType?.name ?? "");
  const [ error, setError ] = useState<string | null>(null);
  const saving = creating || renaming;
  const title = isEdit ? t("patientTypeName.rename") : t("patientTypeName.new");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t("patientTypeName.nameRequired"));
      return;
    }
    setError(null);
    try {
      if (isEdit) await renamePatientType(patientType.id, trimmed);
      else await createPatientType(trimmed);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("patientTypeName.saveFailed"));
    }
  }

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      ref={trapRef}
      onKeyDown={trapKeyDown}
      data-testid="patient-type-modal"
    >
      <div className="modal-panel modal-panel--sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">{title}</h2>
          <button type="button" onClick={onClose} className="btn-close" aria-label={tCommon("close")}>
            <ACTION_ICONS.close size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          {error && (
            <div className="error-inline" style={{ display: "flex", alignItems: "center", gap: 6 }} data-testid="patient-type-modal-error">
              <STATUS_ICONS.warning size={14} /> {error}
            </div>
          )}
          <div className="form-stack">
            <label className="form-label">
              <RequiredField label={t("name")} />
              <input
                className="form-input"
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
                data-autofocus
                data-testid="patient-type-name-input"
              />
            </label>
          </div>
          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn-secondary">{tCommon("cancel")}</button>
            <button type="submit" className="btn-primary" disabled={saving} data-testid="patient-type-save-button">
              {saving ? tCommon("saving") : isEdit ? t("patientTypeName.save") : t("patientTypeName.create")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
