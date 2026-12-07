"use client";

import { useCreateAppointment } from "@/src/api/appointments/useCreateAppointment";
import { useUpdateAppointment } from "@/src/api/appointments/useUpdateAppointment";
import { useFetchAppointments } from "@/src/api/appointments/useFetchAppointments";
import { useFetchAppointmentTypes } from "@/src/api/appointment-types/useFetchAppointmentTypes";
import { useFetchLocations } from "@/src/api/locations/useFetchLocations";
import { useFetchBlockedTimes } from "@/src/api/blocked-time/useFetchBlockedTimes";
import {
  Appointment,
  AppointmentForm,
  AppointmentStatus,
  AppointmentDuration,
  AppointmentPaidStatus,
  DEFAULT_APPT_STATUS,
  isWaitingForLink,
} from "@/src/types/Appointment";
import {
  ReminderType,
  ReminderMode,
  ReminderStatus,
  Channel,
  type ReminderInlineData,
} from "@/src/types/Reminder";
import { getUserName } from "@/src/utils/AvatarHelper";
import {
  fmtDate,
  fmtTime,
  getDuration,
  getReminderSendAt,
  getAppointmentEndTime,
  getTomorrowAt,
  getReminderType,
} from "@/src/utils/TimeUtils";
import { useTwilioTemplates } from "@/src/utils/twilioConfig";
import { ACTION_ICONS, STATUS_ICONS } from "@/src/config/icons";
import { useAuthContext } from "@/src/providers/AuthContext";
import { validateHttpUrl } from "@/src/utils/DataValidator";
import {
} from "@/src/constants/ui";
import { useState } from "react";
import { useFocusTrap } from "@/src/hooks/useFocusTrap";
import { PatientAndTypeStep } from "./PatientAndTypeStep";
import { LocationAndTimeStep } from "./LocationAndTimeStep";
import { PaymentAndStatusStep } from "./PaymentAndStatusStep";
import { useFetchPatient } from "@/src/api/patients/useFetchPatient";
import { Patient, getPatientContact } from "@/src/types/Patient";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useTranslations } from "next-intl";

export function AppointmentModal({
  appt,
  prefillDate,
  onClose,
  onSaved,
}: {
  appt?: Appointment;
  prefillDate?: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const templates = useTwilioTemplates();
  const tModals = useTranslations("Modals");
  const tCommon = useTranslations("Common");
  const tTemplates = useTranslations("Templates");
  const t = useTranslations("Modals.appointment");
  const timezone = useDisplayTimezone();
  const isEdit = !!appt;
  const { user } = useAuthContext();
  const { ref: trapRef, handleKeyDown: trapKeyDown } =
    useFocusTrap<HTMLDivElement>(onClose);
  const { patient: fetchedPatient } = useFetchPatient(appt?.patientId ?? null);
  const [ userSelectedPatient, setUserSelectedPatient ] = useState<Patient | undefined>(undefined);

  const selectedPatient = isEdit ? (fetchedPatient ?? appt?.patient) : userSelectedPatient;

  const { appointments } = useFetchAppointments({
    dateFrom: getTomorrowAt("06:00:00", timezone),
    status: DEFAULT_APPT_STATUS,
  });
  const { createAppointment } = useCreateAppointment();
  const { updateAppointment } = useUpdateAppointment();
  const { locations } = useFetchLocations();
  const { appointmentTypes } = useFetchAppointmentTypes();
  const { blockedTimes } = useFetchBlockedTimes({ dateFrom: getTomorrowAt("06:00:00", timezone) });

  const [ step, setStep ] = useState(1);
  const [ saving, setSaving ] = useState(false);
  const [ error, setError ] = useState<string | null>(null);

  const [ form, setForm ] = useState<AppointmentForm>({
    patientId: appt?.patient.id ?? "",
    startAt: appt?.startAt ?? prefillDate ?? getTomorrowAt("09:00:00", timezone),
    status: appt?.status ?? AppointmentStatus.SCHEDULED,
    typeId: appt?.appointmentType.id ?? "",
    locationId: appt?.appointmentLocation.id ?? "",
    meetingUrl: appt?.meetingUrl ?? undefined,
    price: appt?.price ?? 0,
    paid: appt?.paid
      ? AppointmentPaidStatus.PAID
      : AppointmentPaidStatus.UNPAID,
    duration:
      getDuration(appt?.startAt, appt?.endAt) ?? AppointmentDuration.MIN_60,
    reminderType: appt?.reminder
      ? appt.reminder.sendMode === ReminderMode.IMMEDIATE
        ? ReminderType.IMMEDIATE
        : getReminderType(appt.startAt, appt.reminder.sendAt, timezone)
      : ReminderType.NONE,
    reminderSendAt: appt?.reminder?.sendAt ?? undefined,
    notes: appt?.notes ?? undefined,
  });

  const set =
    (field: keyof AppointmentForm) =>
      (
        e: React.ChangeEvent<
          HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
        >,
      ) =>
        setForm((f) => ({ ...f, [ field ]: e.target.value }));

  const setPrice =
    (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, price: Number(e.target.value) || 0 }));

  const selectedLocation = locations.find((l) => l.id === form.locationId);
  const linkMayWait = !!appt && isWaitingForLink(appt.meetingStatus) && form.locationId === appt.locationId;

  // Reminders go out on the selected patient's own channel.
  const reminderChannel = selectedPatient?.reminderChannel;
  const selectedChannelAvailable = !!selectedPatient && !!getPatientContact(selectedPatient);

  const isValid =
    step === 1
      ? !!form.patientId && !!form.typeId && !!form.startAt
      : step === 2
        ? !!form.locationId &&
        (form.reminderType !== ReminderType.NONE
          ? selectedChannelAvailable
          : true)
          && (form.reminderType !== ReminderType.MANUAL
          || (!!form.reminderSendAt
            && (form.reminderSendAt === appt?.reminder?.sendAt || new Date(form.reminderSendAt) > new Date())))
          && (locations.find((l) => l.id === form.locationId)?.isVirtual
          ? (form.meetingUrl ? validateHttpUrl(form.meetingUrl) : linkMayWait)
          : true)
        : !!form.price;

  function buildReminderPayload(): ReminderInlineData {
    const channel = reminderChannel!;
    const to = (selectedPatient && getPatientContact(selectedPatient)) || "";
    const isImmediate = form.reminderType === ReminderType.IMMEDIATE;
    const sendMode = isImmediate ? ReminderMode.IMMEDIATE : ReminderMode.SCHEDULED;
    const sendAt = form.reminderType === ReminderType.MANUAL
      ? form.reminderSendAt!
      : getReminderSendAt(form.startAt, form.reminderType, timezone);

    if (selectedLocation?.isVirtual) {
      return {
        to,
        ...(channel === Channel.WHATSAPP && {
          contentSid: templates.PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_VIRTUAL.contentSid,
          contentVariables: {
            "1": selectedPatient ? `${selectedPatient.name}` : "",
            "2": getUserName(user) || tTemplates("providerFallback"),
            "3": fmtDate(form.startAt, timezone),
            "4": fmtTime(form.startAt, timezone),
            "5": form.meetingUrl || tTemplates("meetingLinkPending"),
          }
        }),
        ...((channel === Channel.SMS || channel === Channel.EMAIL) && {
          body: templates.PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_VIRTUAL.template
            .replace("{{1}}", selectedPatient ? `${selectedPatient.name}` : "")
            .replace("{{2}}", getUserName(user) || tTemplates("providerFallback"))
            .replace("{{3}}", fmtDate(form.startAt, timezone))
            .replace("{{4}}", fmtTime(form.startAt, timezone))
            .replace("{{5}}", form.meetingUrl || tTemplates("meetingLinkPending")),
        }),
        channel: channel,
        sendMode,
        status: ReminderStatus.PENDING,
        ...(!isImmediate && { sendAt }),
      };
    }

    return {
      to,
      ...(channel === Channel.WHATSAPP && {
        contentSid: templates.PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_PRESENTIAL.contentSid,
        contentVariables: {
          "1": selectedPatient ? `${selectedPatient.name}` : "",
          "2": getUserName(user) || tTemplates("providerFallback"),
          "3": fmtDate(form.startAt, timezone),
          "4": fmtTime(form.startAt, timezone),
          "5": selectedLocation?.address || tTemplates("noAddress"),
          "6": selectedLocation?.instructions || tTemplates("noInstructions"),
        }
      }),
      ...((channel === Channel.SMS || channel === Channel.EMAIL) && {
        body: templates.PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_PRESENTIAL.template
          .replace("{{1}}", selectedPatient ? `${selectedPatient.name}` : "")
          .replace("{{2}}", getUserName(user) || tTemplates("providerFallback"))
          .replace("{{3}}", fmtDate(form.startAt, timezone))
          .replace("{{4}}", fmtTime(form.startAt, timezone))
          .replace("{{5}}", selectedLocation?.address || tTemplates("noAddress"),)
          .replace("{{6}}", selectedLocation?.instructions || tTemplates("noInstructions"),),
      }),
      channel: channel,
      sendMode,
      status: ReminderStatus.PENDING,
      ...(!isImmediate && { sendAt }),
    };
  }

  function buildAppointmentPayload(): Omit<Partial<Appointment>, 'reminder'> {
    if (isEdit) {
      return {
        ...(form.startAt !== appt?.startAt && { startAt: form.startAt, endAt: getAppointmentEndTime(form.startAt, form.duration as AppointmentDuration) }),
        ...(form.price !== appt?.price && { price: form.price }),
        ...(form.paid !== (appt?.paid ? AppointmentPaidStatus.PAID : AppointmentPaidStatus.UNPAID) && { paid: form.paid === AppointmentPaidStatus.PAID }),
        ...(form.meetingUrl !== appt?.meetingUrl && { meetingUrl: form.meetingUrl }),
        ...(form.notes !== appt?.notes && { notes: form.notes }),
        ...(form.status !== appt?.status && { status: form.status }),
        ...(form.patientId !== appt?.patient.id && { patientId: form.patientId }),
        ...(form.locationId !== appt?.appointmentLocation.id && { locationId: form.locationId }),
        ...(form.typeId !== appt?.appointmentType.id && { typeId: form.typeId }),
      };
    }

    return {
      startAt: form.startAt,
      endAt: getAppointmentEndTime(
        form.startAt,
        form.duration as AppointmentDuration,
      ),
      price: form.price,
      paid: form.paid === AppointmentPaidStatus.PAID,
      meetingUrl: form.meetingUrl,
      notes: form.notes,
      status: form.status,
      patientId: form.patientId,
      locationId: form.locationId,
      typeId: form.typeId,
    };
  }

  async function handleSubmit() {
    setSaving(true);
    setError(null);
    try {
      if (isEdit) {
        let reminderData: ReminderInlineData | null | undefined = undefined;
        if (appt!.reminder) {
          if (form.reminderType === ReminderType.NONE) {
            reminderData = null;
          } else {
            reminderData = buildReminderPayload();
          }
        } else if (form.reminderType !== ReminderType.NONE) {
          reminderData = buildReminderPayload();
        }
        await updateAppointment(appt!.id, {
          ...buildAppointmentPayload(),
          ...(reminderData !== undefined && { reminder: reminderData }),
        });
      } else {
        const reminderData = form.reminderType !== ReminderType.NONE
          ? buildReminderPayload()
          : undefined;
        await createAppointment({
          ...buildAppointmentPayload(),
          reminder: reminderData,
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : tModals("unknownError"));
    } finally {
      setSaving(false);
    }
  }

  const bookedSlots = appointments
    .filter((a) => a.id !== appt?.id)
    .map((a) => ({ start: a.startAt, end: a.endAt }));
  const blockedSlots = blockedTimes.map((bt) => ({ start: bt.startTimeUtc, end: bt.endTimeUtc }));
  const steps = [ t("steps.patient"), t("steps.place"), t("steps.payment") ];

  return (
    <div
      className="modal-overlay modal-overlay--nested"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? t("edit") : t("new")}
      ref={trapRef}
      onKeyDown={trapKeyDown}
      data-testid="appointment-modal-dialog"
    >
      <div
        className="modal-panel modal-panel--lg slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header modal-header--top">
          <div>
            <h2 className="modal-title">
              {isEdit ? t("edit") : t("new")}
            </h2>
            <p className="modal-subtitle">
              {t("stepOf", { name: steps[ step - 1 ]!, step, total: steps.length })}
            </p>
          </div>
          <button onClick={onClose} className="btn-close" data-testid="appointment-modal-close-button">
            <ACTION_ICONS.close size={16} />
          </button>
        </div>
        <div className="step-bar">
          {steps.map((_, i) => (
            <div
              key={i}
              className={`step-bar__segment ${i < step ? "step-bar__segment--done" : ""}`}
            />
          ))}
        </div>
        {error && (
          <div className="error-inline" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <STATUS_ICONS.warning size={14} /> {error}
          </div>
        )}
        {step === 1 && (
          <PatientAndTypeStep
            form={form}
            setForm={setForm}
            isEdit={isEdit}
            selectedPatient={selectedPatient}
            appointmentTypes={appointmentTypes}
            bookedSlots={bookedSlots}
            blockedSlots={blockedSlots}
            clearError={() => setError(null)}
            onPatientSelect={(patient) => setUserSelectedPatient(patient)}
          />
        )}
        {step === 2 && (
          <LocationAndTimeStep
            form={form}
            set={set}
            setForm={setForm}
            selectedPatient={selectedPatient}
            reminderChannel={reminderChannel}
            locations={locations}
            linkMayWait={linkMayWait}
          />
        )}
        {step === 3 && (
          <PaymentAndStatusStep
            form={form}
            set={set}
            setPrice={setPrice}
            setForm={setForm}
            selectedPatient={selectedPatient}
            locations={locations}
            appointmentTypes={appointmentTypes}
            isEdit={isEdit}
            currentStatus={appt?.status}
          />
        )}
        <div className="modal-footer">
          {step > 1 && (
            <button
              onClick={() => setStep((s) => s - 1)}
              className="btn-secondary"
              disabled={saving}
              data-testid="appointment-modal-back-button"
            >
              {tCommon("back")}
            </button>
          )}
          {step < steps.length ? (
            <button
              onClick={() => {
                setError(null);
                setStep((s) => s + 1);
              }}
              disabled={!isValid}
              className="btn-primary"
              data-testid="appointment-modal-next-button"
            >
              {t("continue")}
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={saving || !isValid}
              className="btn-primary"
              data-testid="appointment-modal-submit-button"
            >
              {saving
                ? tCommon("saving")
                : isEdit
                  ? tCommon("save")
                  : tCommon("createAppointment")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
