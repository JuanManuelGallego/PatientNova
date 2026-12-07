"use client";

import { useState } from "react";
import { useFocusTrap } from "@/src/hooks/useFocusTrap";
import { useCreateAppointmentType } from "@/src/api/appointment-types/useCreateAppointmentType";
import { useUpdateAppointmentType } from "@/src/api/appointment-types/useUpdateAppointmentType";
import { AppointmentType } from "@/src/types/Appointment";
import { RequiredField } from "@/src/components/Info/Required";
import { ACTION_ICONS, STATUS_ICONS } from "@/src/config/icons";
import { BookableOnlineCheckbox } from "@/src/components/Form/BookableOnlineCheckbox";
import { useTranslations } from "next-intl";

type AppointmentTypeForm = {
  name: string;
  description: string;
  defaultDuration: number;
  defaultPrice: number;
  color: string;
  bookableOnline: boolean;
};

export function AppointmentTypeModal({
  onClose,
  onSaved,
  appointmentType,
}: {
  onClose: () => void;
  onSaved: () => void;
  appointmentType?: AppointmentType | null;
}) {
  const tCommon = useTranslations("Common");
  const t = useTranslations("Modals");
  const isEdit = !!appointmentType;
  const { createAppointmentType } = useCreateAppointmentType();
  const { updateAppointmentType } = useUpdateAppointmentType();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { ref, handleKeyDown } = useFocusTrap<HTMLDivElement>(onClose);

  const [form, setForm] = useState<AppointmentTypeForm>({
    name: appointmentType?.name ?? "",
    description: appointmentType?.description ?? "",
    defaultDuration: appointmentType?.defaultDuration ?? 60,
    defaultPrice: appointmentType?.defaultPrice ?? 0,
    color: appointmentType?.color ?? "#7C3AED",
    bookableOnline: appointmentType?.bookableOnline ?? false,
  });

  const setField =
    (field: keyof AppointmentTypeForm) =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [field]: e.target.value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const data = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        defaultDuration: form.defaultDuration,
        defaultPrice: form.defaultPrice || null,
        color: form.color,
        bookableOnline: form.bookableOnline,
      };
      if (isEdit) {
        await updateAppointmentType(appointmentType!.id, data);
      } else {
        await createAppointmentType(data);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : tCommon("saveError"));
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
        data-testid="appointment-type-modal-panel"
      >
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              {isEdit ? t("appointmentType.edit") : t("appointmentType.new")}
            </h2>
            <p className="modal-subtitle">
              {isEdit
                ? t("editing", { name: appointmentType!.name })
                : t("appointmentType.subtitle")}
            </p>
          </div>
          <button onClick={onClose} className="btn-close">
            <ACTION_ICONS.close size={16} />
          </button>
        </div>

        {error && (
          <div className="error-inline" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <STATUS_ICONS.warning size={14} /> {error}
          </div>
        )}

        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="form-grid-2">
            <label className="form-label">
              <RequiredField label={t("name")} />
              <input
                className="form-input"
                value={form.name}
                onChange={setField("name")}
                required
                data-testid="appointment-type-name-input"
              />
            </label>
            <label className="form-label">
              {t("appointmentType.duration")}
              <input
                className="form-input"
                type="number"
                min={1}
                value={form.defaultDuration}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    defaultDuration: Number(e.target.value),
                  }))
                }
                data-testid="appointment-type-duration-input"
              />
            </label>
          </div>

          <label className="form-label">
            {t("description")}
            <input
              className="form-input"
              value={form.description}
              onChange={setField("description")}
              data-testid="appointment-type-description-input"
            />
          </label>

          <div className="form-grid-2">
            <label className="form-label">
              {t("appointmentType.price")}
              <div className="input-prefix">
                <span className="input-prefix__symbol">$</span>
                <input
                  className="form-input"
                  type="number"
                  min={0}
                  value={form.defaultPrice}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      defaultPrice: Number(e.target.value),
                    }))
                  }
                  data-testid="appointment-type-price-input"
                />
              </div>
            </label>
            <label className="form-label">
              {t("appointmentType.color")}
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input
                  className="form-input"
                  type="color"
                  value={form.color}
                  onChange={setField("color")}
                  style={{
                    width: 52,
                    height: 36,
                    padding: 3,
                    cursor: "pointer",
                  }}
                />
              </div>
            </label>
          </div>

          <BookableOnlineCheckbox
            checked={form.bookableOnline}
            onChange={(checked) => setForm((f) => ({ ...f, bookableOnline: checked }))}
            hint={t("appointmentType.bookableHint")}
            testId="appointment-type-bookable-online-checkbox"
          />

          <div className="modal-footer">
            <button
              type="button"
              className="btn-secondary"
              onClick={onClose}
              disabled={saving}
              data-testid="appointment-type-cancel-button"
            >
              {tCommon("cancel")}
            </button>
            <button
              type="submit"
              className="btn-primary btn-hero"
              disabled={saving || !form.name.trim()}
              data-testid="appointment-type-submit-button"
            >
              {saving ? tCommon("saving") : isEdit ? tCommon("save") : tCommon("createAppointmentType")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
