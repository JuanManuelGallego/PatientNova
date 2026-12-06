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
import { TWILIO_CONFIG } from "@/src/utils/twilioConfig";
import { useAuthContext } from "@/src/providers/AuthContext";
import { ERR_MSG_EMPTY } from "@/src/constants/ui";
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
  const selectedTemplate = TWILIO_CONFIG[form.selectedTemplate];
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
  const tModal = useTranslations("ReminderModal");
  const message = useMemo(
    () => buildMessage(selectedTemplate, form.contentVariables, channel, consentUrl),
    [ selectedTemplate, form.contentVariables, channel, consentUrl ],
  );
  const preview = message.subject ? `${tModal("subjectLine", { subject: message.subject })}\n\n${message.body}` : message.body;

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
    const tmpl = TWILIO_CONFIG[templateKey];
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
      setError("Selecciona un paciente");
      return false;
    }
    if (channel === Channel.WHATSAPP) {
      if (!selectedPatient.whatsappNumber) {
        setError(
          "El paciente no tiene número de WhatsApp registrado. Agrega el número o cambia el canal de recordatorios del paciente.",
        );
        return false;
      }
      if (!validatePhoneNumber(selectedPatient.whatsappNumber)) {
        setError("El número de WhatsApp del paciente no es válido");
        return false;
      }
      const missing = selectedTemplate.variables.filter(
        (v) => !(form.contentVariables[v.key] || "").trim(),
      );
      if (missing.length > 0) {
        setError(
          `Faltan campos: ${missing.map((v) => v.label).join(", ")}`,
        );
        return false;
      }
    }
    if (channel === Channel.SMS) {
      if (!preview.trim()) {
        setError(ERR_MSG_EMPTY);
        return false;
      }
      if (!selectedPatient.smsNumber) {
        setError(
          "El paciente no tiene número de SMS registrado. Agrega el número o cambia el canal de recordatorios del paciente.",
        );
        return false;
      }
      if (!validatePhoneNumber(selectedPatient.smsNumber)) {
        setError("El número de SMS del paciente no es válido");
        return false;
      }
    }
    if (channel === Channel.EMAIL) {
      if (!preview.trim()) {
        setError(ERR_MSG_EMPTY);
        return false;
      }
      if (!selectedPatient.email) {
        setError(
          "El paciente no tiene correo electrónico registrado. Agrega el correo o cambia el canal de recordatorios del paciente.",
        );
        return false;
      }
      if (!validateEmail(selectedPatient.email)) {
        setError("El correo electrónico del paciente no es válido");
        return false;
      }
    }
    if (sendMode === ReminderMode.SCHEDULED && !form.sendAt) {
      setError("Selecciona fecha y hora de envío");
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
      setError(err instanceof Error ? err.message : "Error desconocido");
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
      aria-label={isEdit ? "Editar recordatorio" : "Nuevo recordatorio"}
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
              {isEdit ? "Editar recordatorio" : "Nuevo recordatorio"}
            </h2>
            <p className="modal-subtitle">
              Paso {step} de {totalSteps}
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
              Atrás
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
              Continuar →
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={saving}
              className="btn-primary"
              data-testid="reminder-modal-submit-button"
            >
              {saving
                ? "Enviando…"
                : sendMode === ReminderMode.IMMEDIATE
                  ? "Enviar ahora"
                  : "Programar"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
