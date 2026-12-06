import { useCreateReminder } from "@/src/api/reminders/useCreateReminder";
import { useNotify } from "@/src/api/notify/useNotify";
import { useSendWelcome } from "@/src/api/patients/useSendWelcome";
import {
  Reminder,
  ReminderMode,
  Channel,
  ReminderForm,
} from "@/src/types/Reminder";
import { DEFAULT_APPT_STATUS, Appointment, AppointmentType } from "@/src/types/Appointment";
import { getUserName } from "@/src/utils/AvatarHelper";
import { ACTION_ICONS, STATUS_ICONS } from "@/src/config/icons";
import { useState, useMemo } from "react";
import { useFetchPatients } from "@/src/api/patients/useFetchPatients";
import { useFetchPatient } from "@/src/api/patients/useFetchPatient";
import { getPatientContact, Patient } from "@/src/types/Patient";
import { useFetchPatientTypes } from "@/src/api/patient-types/useFetchPatientTypes";
import { useFetchAppointments } from "@/src/api/appointments/useFetchAppointments";
import { useTwilioTemplates } from "@/src/utils/twilioConfig";
import { useAuthContext } from "@/src/providers/AuthContext";
import { useFocusTrap } from "@/src/hooks/useFocusTrap";
import { useTranslations } from "next-intl";
import { validateEmail, validatePhoneNumber } from "@/src/utils/DataValidator";
import {
  computeAutoFilledVariables,
  buildMessage,
  linksConsentDocument,
  selectTemplateForAppointment,
  templateKeysFor,
  WELCOME_TEMPLATE_KEY,
} from "./utils";
import { SendModeAndPatientStep } from "./SendModeAndPatientStep";
import { TemplateAndChannelStep } from "./TemplateAndChannelStep";
import { VariablesAndPreviewStep } from "./VariablesAndPreviewStep";
import { SummaryStep } from "./SummaryStep";

export function ReminderModal({
  onClose,
  onSaved,
  reminder,
}: {
  onClose: () => void;
  onSaved: () => void;
  reminder?: Reminder;
}) {
  const tCommon = useTranslations("Common");
  const tModals = useTranslations("Modals");
  const t = useTranslations("ReminderModal");
  const templates = useTwilioTemplates();
  const isEdit = !!reminder;
  const { user } = useAuthContext();
  const { ref: trapRef, handleKeyDown: trapKeyDown } =
    useFocusTrap<HTMLDivElement>(onClose);

  const { createReminder } = useCreateReminder();
  const { notify } = useNotify();
  const { sendWelcome } = useSendWelcome();
  const { patients } = useFetchPatients();

  const [ step, setStep ] = useState(1);
  const [ sendMode, setMode ] = useState<ReminderMode>(ReminderMode.IMMEDIATE);
  const [ saving, setSaving ] = useState(false);
  const [ error, setError ] = useState<string | null>(null);

  const defaultTemplate = "PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_PRESENTIAL";

const [ form, setForm ] = useState<ReminderForm>({
    patientId: "",
    message: "",
    sendAt: "",
    selectedTemplate: defaultTemplate,
    contentVariables: {},
    appointmentId: "",
  });

  const selectedPatient = patients.find((p) => p.id === form.patientId);
  const { patientTypes } = useFetchPatientTypes();
  function consentVersionFor(patient?: Patient) {
    return patientTypes.find((t) => t.id === patient?.patientTypeId)?.currentVersion ?? null;
  }
  // Reminders go out on the selected patient's own channel.
  const channel = selectedPatient?.reminderChannel ?? Channel.WHATSAPP;
  const { patient: fullPatient } = useFetchPatient(form.patientId);
  const selectedTemplate = templates[form.selectedTemplate];
  const isWelcome = form.selectedTemplate === WELCOME_TEMPLATE_KEY;

  const { appointments: patientAppointments } = useFetchAppointments(
    form.patientId
      ? { patientId: form.patientId, status: DEFAULT_APPT_STATUS }
      : undefined,
  );

  const selectedAppointment = form.appointmentId
    ? patientAppointments.find((a) => a.id === form.appointmentId)
    : null;

  const consentUrl = consentVersionFor(selectedPatient)?.url;
  const missingConsentType = selectedPatient && linksConsentDocument(selectedTemplate) && !consentUrl
    ? patientTypes.find((t) => t.id === selectedPatient.patientTypeId)?.name ?? ""
    : null;
  const message = useMemo(
    () => buildMessage(selectedTemplate, form.contentVariables, channel, consentUrl),
    [ selectedTemplate, form.contentVariables, channel, consentUrl ],
  );
  const preview = message.subject ? `${t("subjectLine", { subject: message.subject })}\n\n${message.body}` : message.body;

  const channelAvailable =
    (channel === Channel.WHATSAPP && !!selectedPatient?.whatsappNumber) ||
    (channel === Channel.SMS && !!selectedPatient?.smsNumber) ||
    (channel === Channel.EMAIL && !!selectedPatient?.email);

  const isValid =
    step === 1
      ? !!form.patientId &&
      (sendMode === ReminderMode.SCHEDULED ? !!form.sendAt : true)
      : step === 2
        ? !!form.selectedTemplate && channelAvailable
        : step === 3
          ? selectedTemplate.variables.every(
            (v) => (form.contentVariables[v.key] || "").trim() !== "",
          ) && (channel === Channel.WHATSAPP || !!preview.trim())
          : true;

  function computeAutoFill(
    templateKey: string,
    appointment?: Appointment | null,
    appointmentType?: AppointmentType | null,
    patient: Patient | undefined = selectedPatient,
  ) {
    const tmpl = templates[templateKey];
    return computeAutoFilledVariables(
      tmpl,
      patient?.name ?? "",
      getUserName(user),
      appointment,
      user,
      appointmentType,
      consentVersionFor(patient)?.id ?? null,
    );
  }

  function handlePatientChange(patientId: string) {
    const patient = patients.find((p) => p.id === patientId);
    const autoFilled = computeAutoFill(form.selectedTemplate, undefined, patient?.appointmentType, patient);
    setForm((f) => ({
      ...f,
      patientId,
      appointmentId: "",
      contentVariables: autoFilled,
    }));
  }

  function handleTemplateChange(templateKey: string) {
    const autoFilled = computeAutoFill(
      templateKey,
      selectedAppointment,
      selectedAppointment?.appointmentType ?? fullPatient?.appointmentType,
    );
    setForm((f) => ({
      ...f,
      selectedTemplate: templateKey,
      contentVariables: autoFilled,
      message: "",
    }));
  }

  function handleModeChange(mode: ReminderMode) {
    setMode(mode);
    if (!templateKeysFor(mode).includes(form.selectedTemplate)) handleTemplateChange(defaultTemplate);
  }

  function handleAppointmentChange(appointmentId: string) {
    const appt = patientAppointments.find((a) => a.id === appointmentId);
    if (!appt) return;

    const newTemplateKey = selectTemplateForAppointment(appt);
    const autoFilled = computeAutoFill(
      newTemplateKey,
      appt,
      appt.appointmentType ?? fullPatient?.appointmentType,
    );
    setForm((f) => ({
      ...f,
      appointmentId,
      selectedTemplate: newTemplateKey,
      contentVariables: autoFilled,
    }));
  }

  function validateForm() {
    if (!selectedPatient) {
      setError(t("pickPatientFirst"));
      return false;
    }
    if (channel === Channel.WHATSAPP) {
      if (!selectedPatient.whatsappNumber) {
        setError(
          t("noWhatsapp"),
        );
        return false;
      }
      if (!validatePhoneNumber(selectedPatient.whatsappNumber)) {
        setError(t("badWhatsapp"));
        return false;
      }
      const missing = selectedTemplate.variables.filter(
        (v) => !(form.contentVariables[v.key] || "").trim(),
      );
      if (missing.length > 0) {
        setError(
          t("missing", { fields: missing.map((v) => v.label).join(", ") }),
        );
        return false;
      }
    }
    if (channel === Channel.SMS) {
      if (!preview.trim()) {
        setError(tCommon("messageEmpty"));
        return false;
      }
      if (!selectedPatient.smsNumber) {
        setError(
          t("noSms"),
        );
        return false;
      }
      if (!validatePhoneNumber(selectedPatient.smsNumber)) {
        setError(t("badSms"));
        return false;
      }
    }
    if (channel === Channel.EMAIL) {
      if (!preview.trim()) {
        setError(tCommon("messageEmpty"));
        return false;
      }
      if (!selectedPatient.email) {
        setError(
          t("noEmail"),
        );
        return false;
      }
      if (!validateEmail(selectedPatient.email)) {
        setError(t("badEmail"));
        return false;
      }
    }
    if (sendMode === ReminderMode.SCHEDULED && !form.sendAt) {
      setError(t("pickWhen"));
      return false;
    }
    setError(null);
    return true;
  }

  function resolveTo(): string {
    if (!selectedPatient) return "";
    return getPatientContact(selectedPatient, channel) ?? "";
  }

  function buildPayload() {
    return {
      to: resolveTo(),
      ...(channel === Channel.WHATSAPP && {
        contentSid: selectedTemplate.contentSid,
        contentVariables: form.contentVariables,
      }),
      ...((channel === Channel.SMS || channel === Channel.EMAIL) && {
        body: message.body,
      }),
      ...(message.subject && { subject: message.subject }),
      patientId: form.patientId,
      ...(form.appointmentId && { appointmentId: form.appointmentId }),
    };
  }

  function buildScheduledPayload() {
    return {
      ...buildPayload(),
      channel: channel!,
      sendMode: sendMode,
      sendAt: new Date(form.sendAt).toISOString(),
    };
  }

  async function handleSubmit() {
    if (!validateForm()) return;
    setSaving(true);
    setError(null);
    try {
      if (isWelcome) {
        await sendWelcome(form.patientId);
      } else if (sendMode === ReminderMode.IMMEDIATE) {
        await notify(channel!, buildPayload());
      } else {
        await createReminder(buildScheduledPayload());
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : tModals("unknownError"));
    } finally {
      setSaving(false);
    }
  }

  const totalSteps = 4;

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? t("edit") : t("new")}
      ref={trapRef}
      onKeyDown={trapKeyDown}
      data-testid="reminder-modal-dialog"
    >
      <div
        className="modal-panel modal-panel--md slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header modal-header--top">
          <div>
            <h2 className="modal-title">
              {isEdit ? t("edit") : t("new")}
            </h2>
            <p className="modal-subtitle">
              {t("stepOf", { step, total: totalSteps })}
            </p>
          </div>
          <button onClick={onClose} className="btn-close" data-testid="reminder-modal-close-button">
            <ACTION_ICONS.close size={16} />
          </button>
        </div>
        <div className="step-bar">
          {Array.from({ length: totalSteps }).map((_, i) => (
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
          <SendModeAndPatientStep
            sendMode={sendMode}
            setMode={handleModeChange}
            form={form}
            setForm={setForm}
            patients={patients}
            patientAppointments={patientAppointments}
            onPatientChange={handlePatientChange}
            onAppointmentChange={handleAppointmentChange}
          />
        )}
        {step === 2 && (
          <TemplateAndChannelStep
            form={form}
            selectedPatient={selectedPatient}
            channel={channel}
            templateKeys={templateKeysFor(sendMode)}
            onTemplateChange={handleTemplateChange}
          />
        )}
        {step === 3 && (
          <VariablesAndPreviewStep
            form={form}
            setForm={setForm}
            selectedTemplate={selectedTemplate}
            preview={preview}
            missingConsentType={missingConsentType}
            sentByServer={isWelcome}
          />
        )}
        {step === 4 && (
          <SummaryStep
            form={form}
            selectedPatient={selectedPatient}
            sendMode={sendMode}
            channel={channel}
            selectedTemplate={selectedTemplate}
            preview={preview}
            selectedAppointment={selectedAppointment}
          />
        )}
        <div className="modal-footer">
          {step > 1 && (
            <button
              onClick={() => setStep((s) => s - 1)}
              className="btn-secondary"
              disabled={saving}
              data-testid="reminder-modal-back-button"
            >
              {t("back")}
            </button>
          )}
          {step < totalSteps ? (
            <button
              onClick={() => {
                setError(null);
                setStep((s) => s + 1);
              }}
              disabled={!isValid}
              className="btn-primary"
              data-testid="reminder-modal-next-button"
            >
              {t("continue")}
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={saving}
              className="btn-primary"
              data-testid="reminder-modal-submit-button"
            >
              {saving
                ? t("sending")
                : sendMode === ReminderMode.IMMEDIATE
                  ? t("sendNow")
                  : t("scheduleButton")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
