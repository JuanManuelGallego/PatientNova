"use client";

import { useEffect, useRef, useState } from "react";
import { useFocusTrap } from "@/src/hooks/useFocusTrap";
import { ACTION_ICONS, STATUS_ICONS } from "@/src/config/icons";
import { useCreateBlockedTime } from "@/src/api/blocked-time/useCreateBlockedTime";
import { useUpdateBlockedTime } from "@/src/api/blocked-time/useUpdateBlockedTime";
import { BlockedTime, BlockedTimeForm } from "@/src/types/BlockedTime";
import { RequiredField } from "../Info/Required";
import { DateTimeRangeField } from "../Pickers/DateTimeRangeField";
import { fmtDateTime, localDateTimeToUtc, zonedDateTimeParts } from "@/src/utils/TimeUtils";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useDeleteBlockedTime } from "@/src/api/blocked-time/useDeleteBlockedTime";
import { useTranslations } from "next-intl";

const HOUR_MS = 60 * 60 * 1000;

function shiftHours(iso: string, hours: number): string {
  return new Date(new Date(iso).getTime() + hours * HOUR_MS).toISOString();
}

// Defaults are wall-clock times in the provider's timezone: a prefilled calendar day starts at
// `prefillHour`, otherwise the block starts `hoursFromNow` top-of-hours from now.
function getDefaultTime(prefillDate: string | null | undefined, prefillHour: number, hoursFromNow: number, timezone: string): string {
  if (prefillDate) {
    return localDateTimeToUtc(prefillDate, `${String(prefillHour).padStart(2, "0")}:00:00`, timezone);
  }
  const { dateStr, hour } = zonedDateTimeParts(new Date(), timezone);
  return shiftHours(localDateTimeToUtc(dateStr, `${String(hour).padStart(2, "0")}:00:00`, timezone), hoursFromNow);
}

const dayOf = (iso: string, timezone: string) => zonedDateTimeParts(iso, timezone).dateStr;

function getDefaultRange(prefillDate: string | null | undefined, timezone: string) {
  const startTimeUtc = getDefaultTime(prefillDate, 9, 1, timezone);
  const day = dayOf(startTimeUtc, timezone);
  const endTimeUtc = shiftHours(startTimeUtc, 1);
  return {
    startTimeUtc,
    endTimeUtc: dayOf(endTimeUtc, timezone) === day ? endTimeUtc : localDateTimeToUtc(day, "23:55:00", timezone),
  };
}

export function BlockedTimeModal({
  blockedTime,
  prefillDate,
  onClose,
  onSaved,
}: {
  blockedTime?: BlockedTime;
  prefillDate?: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const tCommon = useTranslations("Common");
  const t = useTranslations("Modals");
  const timezone = useDisplayTimezone();
  const isEdit = !!blockedTime;
  const { ref: trapRef, handleKeyDown: trapKeyDown } =
    useFocusTrap<HTMLDivElement>(onClose);
  const { createBlockedTime } = useCreateBlockedTime();
  const { updateBlockedTime } = useUpdateBlockedTime();
  const { deleteBlockedTime } = useDeleteBlockedTime();

  const firstInputRef = useRef<HTMLInputElement>(null);
  const [ saving, setSaving ] = useState(false);
  const [ error, setError ] = useState<string | null>(null);

  const [ form, setForm ] = useState<BlockedTimeForm>(() => ({
    description: blockedTime?.description || "",
    ...(blockedTime
      ? { startTimeUtc: blockedTime.startTimeUtc, endTimeUtc: blockedTime.endTimeUtc }
      : getDefaultRange(prefillDate, timezone)),
  }));
  const spansDays = !!blockedTime && dayOf(blockedTime.startTimeUtc, timezone) !== dayOf(blockedTime.endTimeUtc, timezone);

  useEffect(() => {
    setTimeout(() => firstInputRef.current?.focus(), 50);
  }, []);

  const setField =
    (field: keyof BlockedTimeForm) =>
      (e: React.ChangeEvent<HTMLInputElement>) =>
        setForm((f) => ({ ...f, [ field ]: e.target.value }));

  function validate(): boolean {
    if (!form.startTimeUtc || !form.endTimeUtc) return false;
    const start = new Date(form.startTimeUtc);
    const end = new Date(form.endTimeUtc);
    return end > start;
  }

  async function handleSubmit() {
    setSaving(true);
    setError(null);

    if (!form.startTimeUtc || !form.endTimeUtc) {
      setError(t("blockedTime.missing"));
      setSaving(false);
      return;
    }

    const start = new Date(form.startTimeUtc);
    const end = new Date(form.endTimeUtc);

    if (end <= start) {
      setError(t("blockedTime.endAfterStart"));
      setSaving(false);
      return;
    }

    try {
      const description = form.description.trim() || null;
      const payload = spansDays
        ? { description }
        : { description, startTimeUtc: start.toISOString(), endTimeUtc: end.toISOString() };

      if (isEdit && blockedTime) {
        await updateBlockedTime(blockedTime.id, payload);
      } else {
        await createBlockedTime(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : tCommon("saveError"));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setError(null);
    try {
      if (isEdit && blockedTime) {
        await deleteBlockedTime(blockedTime.id);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("error"));
    }
  }

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      ref={trapRef}
      onKeyDown={trapKeyDown}
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? t("blockedTime.edit") : t("blockedTime.block")}
      data-testid="blocked-time-modal-dialog"
    >
      <div
        className="modal-panel modal-panel--sm slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              {isEdit ? t("blockedTime.edit") : t("blockedTime.block")}
            </h2>
            <p className="modal-subtitle">
              {isEdit
                ? t("editing", { name: blockedTime.description || t("blockedTime.blockedTime") })
                : t("blockedTime.subtitle")}
            </p>
          </div>
          <button onClick={onClose} className="btn-close" data-testid="blocked-time-modal-close-button">
            <ACTION_ICONS.close size={16} />
          </button>
        </div>

        {error && (
          <div className="error-inline" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <STATUS_ICONS.warning size={14} /> {error}
          </div>
        )}

        <form className="form-stack" onSubmit={handleSubmit}>
          {spansDays ? (
            <div className="form-label" data-testid="blocked-time-spans-days">
              {t("blockedTime.time")}
              <span style={{ fontWeight: 400 }}>{fmtDateTime(form.startTimeUtc, timezone)} – {fmtDateTime(form.endTimeUtc, timezone)}</span>
              <span className="form-input-hint">
                {t("blockedTime.multiDay")}
              </span>
            </div>
          ) : (
            <DateTimeRangeField
              label={<RequiredField label={t("blockedTime.time")} />}
              when="future"
              value={{ start: form.startTimeUtc, end: form.endTimeUtc }}
              onChange={({ start, end }) => setForm((f) => ({ ...f, startTimeUtc: start, endTimeUtc: end }))}
              testId="blocked-time"
            />
          )}
          <label className="form-label">
            {t("description")}
            <input
              ref={firstInputRef}
              className="form-input"
              type="text"
              value={form.description}
              onChange={setField("description")}
              maxLength={255}
              data-testid="blocked-time-description-input"
            />
          </label>

          <div className="modal-footer">
            {isEdit && (
              <button
                onClick={handleDelete}
                className="btn-action-delete"
                title={t("blockedTime.delete")}
                aria-label={t("blockedTime.delete")}
                disabled={saving}
                data-testid="blocked-time-modal-delete-button"
              >
                <ACTION_ICONS.delete size={14} />
              </button>)
            }
            <button
              className="btn-secondary"
              onClick={onClose}
              disabled={saving}
              data-testid="blocked-time-modal-cancel-button"
            >
              {tCommon("cancel")}
            </button>
            <button
              onClick={handleSubmit}
              className="btn-primary"
              disabled={saving || !validate()}
              data-testid="blocked-time-modal-submit-button"
            >
              {saving ? tCommon("saving") : isEdit ? tCommon("save") : t("blockedTime.blockButton")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
