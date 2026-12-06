import { useCreatePatient } from "@/src/api/patients/useCreatePatient";
import { useUpdatePatient } from "@/src/api/patients/useUpdatePatient";
import {
  Patient,
  PatientStatus,
  PATIENT_NAME_MAX,
  getPatientContact,
} from "@/src/types/Patient";
import { validateEmail, validatePhoneNumber } from "@/src/utils/DataValidator";
import { useState, useEffect } from "react";
import { useFocusTrap } from "@/src/hooks/useFocusTrap";
import { RequiredField } from "../Info/Required";
import { CountryCodeInput } from "../CountryCodeInput";
import { CustomSelect } from "../CustomSelect";
import {
} from "@/src/constants/ui";
import { Channel } from "@/src/types/Reminder";
import { useFetchPatientTypes } from "@/src/api/patient-types/useFetchPatientTypes";
import { useSendWelcome } from "@/src/api/patients/useSendWelcome";
import { useAuthContext } from "@/src/providers/AuthContext";
import { ACTION_ICONS, STATUS_ICONS } from "@/src/config/icons";
import { useFetchAppointmentTypes } from "@/src/api/appointment-types/useFetchAppointmentTypes";
import { ConfirmDialog } from "./ConfirmDialog";
import { useEnumLabels } from "@/src/i18n/enumLabels";
import { useTranslations } from "next-intl";

export function PatientModal({
  onClose,
  onSaved,
  patient,
}: {
  onClose: () => void;
  onSaved: () => void;
  patient?: Patient;
}) {
  const tCommon = useTranslations("Common");
  const tModals = useTranslations("Modals");
  const t = useTranslations("Modals.patient");
  const labels = useEnumLabels();
  const isEdit = !!patient;
  const { sendWelcome } = useSendWelcome();
  const { patientTypes, defaultType, refetch: refetchPatientTypes } = useFetchPatientTypes();
  const { user, refreshUser } = useAuthContext();
  const { createPatient } = useCreatePatient();
  const { updatePatient } = useUpdatePatient();
  const { appointmentTypes } = useFetchAppointmentTypes();
  const { ref: trapRef, handleKeyDown: trapKeyDown } =
    useFocusTrap<HTMLDivElement>(onClose);
  const [ saving, setSaving ] = useState(false);
  const [ error, setError ] = useState<string | null>(null);
  const [ sendWelcomeMessage, setSendWelcomeMessage ] = useState(false);
  const [ refreshing, setRefreshing ] = useState(false);
  const [ welcomeFailed, setWelcomeFailed ] = useState(false);
  const [ chosenTypeId, setChosenTypeId ] = useState(patient?.patientTypeId ?? "");
  const patientTypeId = chosenTypeId || defaultType?.id || "";
  const selectedType = patientTypes.find((t) => t.id === patientTypeId);
  const typeChanged = isEdit && !!patientTypeId && patientTypeId !== patient!.patientTypeId;
  const [ confirmingTypeChange, setConfirmingTypeChange ] = useState(false);

  useEffect(() => {
    refreshUser();
  }, [ refreshUser ]);

  const [ form, setForm ] = useState({
    name: patient?.name ?? "",
    lastName: patient?.lastName ?? "",
    email: patient?.email,
    whatsappNumber: patient?.whatsappNumber,
    smsNumber: patient?.smsNumber,
    reminderChannel: patient?.reminderChannel ?? Channel.WHATSAPP,
    dateOfBirth: patient?.dateOfBirth,
    notes: patient?.notes,
    status: patient?.status ?? ("ACTIVE" as PatientStatus),
    appointmentTypeId: patient?.appointmentTypeId,
  });
  const isValid = !!form.name && !!form.lastName && (isEdit || !!patientTypeId);
  const profileReady =
    !!user?.displayName &&
    !!user?.bankName &&
    !!user?.accountNumber &&
    !!user?.nationalId &&
    !!user?.bankingKey;
  const typeHasConsent = !!selectedType?.currentVersion;
  const canSendWelcome = profileReady && typeHasConsent;
  // Welcome message goes out on the patient's own reminder channel.
  const hasWelcomeContact = !!getPatientContact(form);

  const set =
    (field: keyof typeof form) =>
      (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        setForm((f) => ({ ...f, [ field ]: e.target.value }));

  function validateForm() {
    if (!form.name || !form.lastName) {
      setError(t("required"));
      return false;
    }
    if (form.email && !validateEmail(form.email)) {
      setError(t("badEmail"));
      return false;
    }
    if (form.whatsappNumber && !validatePhoneNumber(form.whatsappNumber)) {
      setError(
        t("badWhatsapp"),
      );
      return false;
    }
    if (form.smsNumber && !validatePhoneNumber(form.smsNumber)) {
      setError(t("badSms"));
      return false;
    }
    setError(null);
    return true;
  }

  function handleSubmit() {
    if (!validateForm()) return;
    if (typeChanged) {
      setConfirmingTypeChange(true);
      return;
    }
    void save();
  }

  async function save() {
    setConfirmingTypeChange(false);
    setSaving(true);
    setError(null);
    try {
      if (isEdit) {
        await updatePatient(patient!.id, typeChanged ? { ...form, patientTypeId } : form);
      } else {
        const created = await createPatient({ ...form, patientTypeId });
        if (sendWelcomeMessage && created && canSendWelcome) {
          try {
            await sendWelcome(created.id);
          } catch (err) {
            onSaved();
            setWelcomeFailed(true);
            setError(t("welcomeFailed", { reason: err instanceof Error ? err.message : "" }).trim());
            return;
          }
        }
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : tModals("unknownError"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
    <div
      className="modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? t("edit") : t("new")}
      ref={trapRef}
      onKeyDown={trapKeyDown}
      data-testid="patient-modal-dialog"
    >
      <div
        className="modal-panel modal-panel--md"
        onClick={(e) => e.stopPropagation()}
        data-testid="patient-modal-panel"
      >
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              {isEdit ? t("edit") : t("new")}
            </h2>
            <p className="modal-subtitle">
              {isEdit
                ? tModals("editing", { name: `${patient!.name} ${patient!.lastName}` })
                : t("subtitle")}
            </p>
          </div>
          <button onClick={onClose} className="btn-close" data-testid="patient-modal-close-button">
            <ACTION_ICONS.close size={16} />
          </button>
        </div>
        {error && (
          <div className="error-inline" style={{ display: "flex", alignItems: "center", gap: 6 }} data-testid="patient-modal-error">
            <STATUS_ICONS.warning size={14} /> {error}
          </div>
        )}
        <div className="form-stack">
          <div className="form-grid-2">
            <label className="form-label">
              <RequiredField label={tModals("name")} />
              <input
                className="form-input"
                value={form.name}
                maxLength={PATIENT_NAME_MAX}
                onChange={set("name")}
                data-testid="patient-name-input"
              />
            </label>
            <label className="form-label">
              <RequiredField label={t("lastName")} />
              <input
                autoComplete="family-name"
                className="form-input"
                value={form.lastName}
                maxLength={PATIENT_NAME_MAX}
                onChange={set("lastName")}
                data-testid="patient-lastname-input"
              />
            </label>
          </div>
          <label className="form-label">
            <RequiredField label={t("patientType")} />
            <CustomSelect
              value={patientTypeId}
              options={patientTypes.map((t) => ({ value: t.id, label: t.name }))}
              onChange={(v) => setChosenTypeId(v)}
              data-testid="patient-type-select"
            />
          </label>
          <label className="form-label">
            {t("email")}
            <input
              className="form-input"
              type="email"
              value={form.email || undefined}
              onChange={set("email")}
              data-testid="patient-email-input"
            />
          </label>
          <div className="form-grid-2">
            <label className="form-label">
              {t("whatsapp")}
              <CountryCodeInput
                value={form.whatsappNumber || undefined}
                onChange={(v) => setForm((f) => ({ ...f, whatsappNumber: v }))}
                data-testid="patient-whatsapp-input"
              />
            </label>
            <label className="form-label">
              {t("sms")}
              <CountryCodeInput
                value={form.smsNumber || undefined}
                onChange={(v) => setForm((f) => ({ ...f, smsNumber: v }))}
                data-testid="patient-sms-input"
              />
            </label>
          </div>
          <label className="form-label">
            {t("reminderChannel")}
            <CustomSelect
              value={form.reminderChannel}
              options={Object.values(Channel).map((c) => ({
                value: c,
                label: labels.channel(c),
              }))}
              onChange={(v) =>
                setForm((f) => ({ ...f, reminderChannel: v as Channel }))
              }
              data-testid="patient-reminder-channel-select"
            />
          </label>
          {!isEdit && (
            canSendWelcome ? (
              <div>
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    fontSize: 13,
                    paddingBottom: 4,
                    userSelect: "none",
                    cursor:
                      !hasWelcomeContact
                        ? "not-allowed"
                        : "pointer",
                    opacity: !hasWelcomeContact ? 0.5 : 1,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={sendWelcomeMessage}
                    onChange={(e) => setSendWelcomeMessage(e.target.checked)}
                    disabled={!hasWelcomeContact}
                    style={{ width: 15, height: 15 }}
                    data-testid="patient-welcome-checkbox"
                  />
                  <span>{t("sendWelcome", { channel: labels.channel(form.reminderChannel) })}</span>
                </label>
              </div>
            ) : (
              <div className="info-banner" style={{ fontSize: 13 }} data-testid="patient-welcome-info-banner">
                <STATUS_ICONS.info size={14} style={{ marginTop: 2, flexShrink: 0 }} />
                <span style={{ flex: 1 }}>
                  {profileReady
                    ? t("noConsent", { type: selectedType?.name ?? "" })
                    : typeHasConsent
                      ? t("noProfile")
                      : t("noProfileNoConsent", { type: selectedType?.name ?? "" })}
                </span>
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={async () => {
                    setRefreshing(true);
                    try { await Promise.all([ refreshUser(), refetchPatientTypes() ]); } finally { setRefreshing(false); }
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    padding: 4,
                    cursor: refreshing ? "wait" : "pointer",
                    color: "inherit",
                    display: "flex",
                    alignItems: "center",
                    flexShrink: 0,
                    opacity: refreshing ? 0.5 : 1,
                  }}
                  title={t("reloadProfile")}
                >
                  <ACTION_ICONS.retry size={14} className={refreshing ? "animate-spin" : ""} />
                </button>
              </div>
            )
          )}
          <label className="form-label">
            {t("appointmentTypes")}
            <CustomSelect
              value={form.appointmentTypeId || ''}
              options={
                appointmentTypes.length > 0
                  ? appointmentTypes?.map((type) => ({
                    value: type.id,
                    label: type.name,
                  }))
                  : [ { value: "", label: t("noAppointmentTypes") } ]

              }
              onChange={(v) =>
                setForm((f) => ({ ...f, appointmentTypeId: v }))
              }
              data-testid="patient-appointment-type-select"
            />
          </label>
          <label className="form-label">
            {t("notes")}
            <textarea
              className="form-input form-input--textarea"
              value={form.notes || undefined}
              onChange={(e) =>
                setForm((f) => ({ ...f, notes: e.target.value }))
              }
              data-testid="patient-notes-input"
            />
          </label>
          {isEdit && (
            <label className="form-label">
              {t("status")}
              <CustomSelect
                value={form.status}
                options={Object.values(PatientStatus).map((s) => ({
                  value: s,
                  label: labels.patientStatus(s),
                }))}
                onChange={(v) =>
                  setForm((f) => ({ ...f, status: v as PatientStatus }))
                }
                data-testid="patient-status-select"
              />
            </label>
          )}
        </div>
        {welcomeFailed ? (
        <div className="modal-footer">
          <button onClick={onClose} className="btn-primary" data-testid="patient-modal-close-after-welcome">{tCommon("close")}</button>
        </div>
        ) : (
        <div className="modal-footer">
          <button onClick={onClose} className="btn-secondary" disabled={saving} data-testid="patient-modal-cancel-button">
            {tCommon("cancel")}
          </button>
          <button
            onClick={handleSubmit}
            disabled={saving || !isValid}
            className="btn-primary"
            data-testid="patient-modal-submit-button"
          >
            {saving
              ? tCommon("saving")
              : isEdit
                ? tCommon("save")
                : tCommon("createPatient")}
          </button>
        </div>
        )}
      </div>
    </div>
    {confirmingTypeChange && (
      <ConfirmDialog
        icon={STATUS_ICONS.warning}
        title={t("changeTypeTitle")}
        confirmLabel={t("changeType")}
        nested
        testId="patient-type-change-dialog"
        onClose={() => setConfirmingTypeChange(false)}
        onConfirm={() => void save()}
      >
        {t("changeTypeBody", { type: selectedType?.name ?? "" })}
      </ConfirmDialog>
    )}
    </>
  );
}
