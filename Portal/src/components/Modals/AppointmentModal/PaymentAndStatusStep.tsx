"use client";

import {
  AppointmentForm,
  AppointmentStatus,
  AppointmentPaidStatus,
  APPT_STATUS_CFG,
  APPT_PAID_STATUS_CFG,
  AppointmentLocation,
  AppointmentType,
} from "@/src/types/Appointment";
import { ReminderType } from "@/src/types/Reminder";
import { Patient } from "@/src/types/Patient";
import { fmtDate, fmtTime } from "@/src/utils/TimeUtils";
import { CustomSelect } from "@/src/components/CustomSelect";
import { RequiredField } from "@/src/components/Info/Required";
import React from "react";
import { SetField } from "./types";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { fmtMoney } from "@/src/utils/money";
import { useEnumLabels } from "@/src/i18n/enumLabels";
import { useTranslations } from "next-intl";

const CREATABLE_STATUSES: AppointmentStatus[] = [
  AppointmentStatus.SCHEDULED,
  AppointmentStatus.CONFIRMED,
];

const EDITABLE_STATUSES: Record<AppointmentStatus, AppointmentStatus[]> = {
  [AppointmentStatus.SCHEDULED]: [
    AppointmentStatus.SCHEDULED,
    AppointmentStatus.CONFIRMED,
    AppointmentStatus.CANCELLED,
    AppointmentStatus.COMPLETED,
    AppointmentStatus.NO_SHOW,
  ],
  [AppointmentStatus.CONFIRMED]: [
    AppointmentStatus.CONFIRMED,
    AppointmentStatus.CANCELLED,
    AppointmentStatus.COMPLETED,
    AppointmentStatus.NO_SHOW,
    AppointmentStatus.SCHEDULED,
  ],
  [AppointmentStatus.CANCELLED]: [AppointmentStatus.CANCELLED, AppointmentStatus.SCHEDULED],
  [AppointmentStatus.COMPLETED]: [AppointmentStatus.COMPLETED, AppointmentStatus.SCHEDULED],
  [AppointmentStatus.NO_SHOW]: [
    AppointmentStatus.NO_SHOW,
    AppointmentStatus.COMPLETED,
    AppointmentStatus.SCHEDULED,
  ],
};

interface Props {
  form: AppointmentForm;
  set: SetField;
  setPrice: (e: React.ChangeEvent<HTMLInputElement>) => void;
  setForm: React.Dispatch<React.SetStateAction<AppointmentForm>>;
  selectedPatient: Patient | undefined;
  locations: AppointmentLocation[];
  appointmentTypes: AppointmentType[];
  isEdit?: boolean;
  currentStatus?: AppointmentStatus;
}

export function PaymentAndStatusStep({
  form,
  set,
  setPrice,
  setForm,
  selectedPatient,
  locations,
  appointmentTypes,
  isEdit = false,
  currentStatus,
}: Props) {
  const tCommon = useTranslations("Common");
  const t = useTranslations("Modals.appointment");
  const labels = useEnumLabels();
  const timezone = useDisplayTimezone();
  const setField = (field: keyof AppointmentForm) => (value: string) =>
    setForm((f) => ({ ...f, [ field ]: value }));

  return (
    <div className="form-stack">
      <div className="form-grid-2">
        <label className="form-label">
          <RequiredField label={t("price")} />
          <div className="input-prefix">
            <span className="input-prefix__symbol">$</span>
            <input
              type="number"
              step="1"
              className="form-input"
              value={form.price}
              onChange={setPrice}
              data-testid="appointment-price-input"
            />
          </div>
        </label>
        <label className="form-label">
          {t("payment")}
          <CustomSelect
            value={form.paid}
            data-testid="appointment-paid-select"
            options={(
              Object.keys(APPT_PAID_STATUS_CFG) as AppointmentPaidStatus[]
            ).map((s) => ({
              value: s,
              label: `${APPT_PAID_STATUS_CFG[ s ].icon} ${labels.paidStatus(s)}`,
            }))}
            onChange={setField("paid")}
          />
        </label>
        <label className="form-label">
          {t("status")}
          <CustomSelect
            value={form.status}
            data-testid="appointment-status-select"
            options={(Object.keys(APPT_STATUS_CFG) as AppointmentStatus[])
              .filter((s) =>
                isEdit && currentStatus
                  ? EDITABLE_STATUSES[currentStatus].includes(s)
                  : CREATABLE_STATUSES.includes(s),
              )
              .map(
              (s) => ({ value: s, label: labels.appointmentStatus(s) }),
            )}
            onChange={setField("status")}
          />
        </label>
      </div>

      <div className="summary-card">
        <div className="summary-card__label">{t("summary")}</div>
        {[
          [
            t("patient"),
            selectedPatient
              ? `${selectedPatient.name} ${selectedPatient.lastName}`
              : "—",
          ],
          [
            t("summaryType"),
            appointmentTypes.find((type) => type.id === form.typeId)?.name || "—",
          ],
          [ t("summaryDate"), t("at", { date: fmtDate(form.startAt, timezone), time: fmtTime(form.startAt, timezone) }) ],
          [ t("duration"), form.duration ],
          [
            t("location"),
            locations.find((l) => l.id === form.locationId)?.name || "—",
          ],
          [ t("price"), fmtMoney(Number(form.price)) ],
          [
            t("reminder"),
            form.reminderType !== ReminderType.NONE
              ? labels.reminderType(form.reminderType)
              : tCommon("noReminder"),
          ],
        ].map(([ k, v ]) => (
          <div key={k} className="summary-row">
            <span className="summary-row__key">{k}</span>
            <span className="summary-row__value">{v}</span>
          </div>
        ))}
      </div>

      <div>
        <label className="form-label">
          {t("notes")}
          <input className="form-input" onChange={set("notes")} data-testid="appointment-notes-input" />
        </label>
      </div>
    </div>
  );
}
