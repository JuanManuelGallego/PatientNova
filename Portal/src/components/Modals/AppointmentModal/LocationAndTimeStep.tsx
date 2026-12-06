"use client";

import {
  AppointmentForm,
  AppointmentDuration,
  AppointmentLocation,
} from "@/src/types/Appointment";
import {
  ReminderType,
  Channel,
  RELATIVE_REMINDER_TYPES,
  CLOCK_REMINDER_TYPES,
} from "@/src/types/Reminder";
import { DateTimeField } from "@/src/components/Pickers/DateTimeField";
import { Patient, getPatientContact } from "@/src/types/Patient";
import { STATUS_ICONS, ACTION_ICONS, DETAIL_ICONS } from "@/src/config/icons";
import { fmtSendTime, isReminderTypeFeasible } from "@/src/utils/TimeUtils";
import { CustomSelect } from "@/src/components/CustomSelect";
import { RequiredField } from "@/src/components/Info/Required";
import { ConfirmDialog } from "@/src/components/Modals/ConfirmDialog";
import Link from "next/link";
import { settingsHref } from "@/src/config/navigation";
import { ChannelBanner } from "@/src/components/Info/ChannelBanner";
import React, { useState, useCallback } from "react";
import { SetField } from "./types";
import { useCreateGoogleMeet } from "@/src/api/google/useCreateGoogleMeet";
import { useStartGoogleOAuth } from "@/src/api/google/useStartGoogleOAuth";
import { useFetchGoogleConnection } from "@/src/api/google/useFetchGoogleConnection";
import { useGoogleOAuthPopup } from "@/src/hooks/useGoogleOAuthPopup";
import { ApiMutationError } from "@/src/api/base/useApiMutation";
import { validateHttpUrl } from "@/src/utils/DataValidator";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useEnumLabels } from "@/src/i18n/enumLabels";
import { useTranslations } from "next-intl";

interface Props {
  form: AppointmentForm;
  set: SetField;
  setForm: React.Dispatch<React.SetStateAction<AppointmentForm>>;
  selectedPatient: Patient | undefined;
  reminderChannel: Channel | undefined;
  locations: AppointmentLocation[];
  linkMayWait?: boolean;
}

export function LocationAndTimeStep({
  form,
  set,
  setForm,
  selectedPatient,
  reminderChannel,
  locations,
  linkMayWait = false,
}: Props) {
  const tGoogle = useTranslations("Settings.google");
  const tCommon = useTranslations("Common");
  const t = useTranslations("Modals.appointment");
  const labels = useEnumLabels();
  const timezone = useDisplayTimezone();
  const setField = (field: keyof AppointmentForm) => (value: string) =>
    setForm((f) => ({ ...f, [field]: value }));

  const patientContact = selectedPatient
    ? getPatientContact(selectedPatient, reminderChannel)
    : undefined;

  const hasAnyContact =
    !!selectedPatient?.whatsappNumber ||
    !!selectedPatient?.email ||
    !!selectedPatient?.smsNumber;

  const selectedLocation = locations.find((l) => l.id === form.locationId);
  const isVirtual = selectedLocation?.isVirtual ?? false;

  const { data: connection, loading: loadingConnection, error: connectionError } = useFetchGoogleConnection(isVirtual);
  const { createMeet, loading: creatingMeet, error: createMeetError } = useCreateGoogleMeet();
  const { startOAuth, loading: startingOAuth, error: oauthStartError } = useStartGoogleOAuth();
  const [ needsReconnect, setNeedsReconnect ] = useState(false);
  const [ actionError, setActionError ] = useState<string | null>(null);
  const [ confirmingReplace, setConfirmingReplace ] = useState(false);
  const isConnected = connection?.connected === true && !needsReconnect;
  const mustReconnect = needsReconnect || connection?.status === "expired";

  const generateMeet = useCallback(async () => {
    setActionError(null);
    try {
      const { meetingUrl } = await createMeet();
      setForm((current) => ({ ...current, meetingUrl }));
      setNeedsReconnect(false);
    } catch (cause) {
      if (cause instanceof ApiMutationError && cause.status === 409) {
        setNeedsReconnect(true);
        setActionError(t("renewFirst"));
      } else {
        setActionError(cause instanceof Error ? cause.message : t("meetFailed"));
      }
    }
  }, [ createMeet, setForm, t ]);

  const { openOAuth, mode: oauthMode, waiting: waitingForOAuth, error: popupError } = useGoogleOAuthPopup(
    useCallback(async (result) => {
      if (!result.success) {
        setActionError(result.error ?? tGoogle("connectFailed"));
        return;
      }
      setNeedsReconnect(false);
      await generateMeet();
    }, [ generateMeet, tGoogle ]),
  );

  const runGenerateMeet = useCallback(async () => {
    if (!isVirtual) return;

    if (isConnected) {
      await generateMeet();
      return;
    }

    if (oauthMode === "redirect") return;

    await openOAuth(() => startOAuth("/appointments", mustReconnect));
  }, [ generateMeet, isConnected, isVirtual, mustReconnect, oauthMode, openOAuth, startOAuth ]);

  const handleGenerateMeet = useCallback(async () => {
    if (!isVirtual) return;
    if (form.meetingUrl) {
      setConfirmingReplace(true);
      return;
    }
    await runGenerateMeet();
  }, [ form.meetingUrl, isVirtual, runGenerateMeet ]);

  const confirmReplace = useCallback(() => {
    setConfirmingReplace(false);
    void runGenerateMeet();
  }, [ runGenerateMeet ]);

  const meetingUrlInvalid = Boolean(form.meetingUrl && !validateHttpUrl(form.meetingUrl));
  const installedNeedsConnect = oauthMode === "redirect" && !isConnected;
  const googleError = actionError || popupError || oauthStartError || createMeetError || connectionError;
  const isGoogleBusy = creatingMeet || startingOAuth || waitingForOAuth;
  const googleMeetActionLabel = isGoogleBusy
    ? t("generating")
    : mustReconnect
      ? t("reconnectGenerate")
      : form.meetingUrl
        ? t("regenerate")
        : isConnected
          ? t("generate")
          : t("connectGenerate");

  return (
    <div className="form-stack">
      <label className="form-label">
        <RequiredField label={t("duration")} />
        <CustomSelect
          value={form.duration}
          data-testid="appointment-duration-select"
          options={Object.values(AppointmentDuration).map((d) => ({
            value: d,
            label: d,
          }))}
          onChange={setField("duration")}
        />
      </label>

      <label className="form-label">
        <RequiredField label={t("location")} />
        {locations.length > 0 ? (
          <CustomSelect
            value={form.locationId}
            placeholder={t("pickLocation")}
            data-testid="appointment-location-select"
            options={locations.map((d) => ({ value: d.id, label: d.name }))}
            onChange={setField("locationId")}
          />
        ) : (
          <div className="error-inline" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <STATUS_ICONS.warning size={14} /> {t("noLocations")}
          </div>
        )}
      </label>

      {isVirtual && (
        <div className="form-field-group">
          <div className="form-label">
            <label htmlFor="appointment-meeting-url">
              {linkMayWait ? t("meetingUrl") : <RequiredField label={t("meetingUrl")} />}
            </label>
            <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
              <input
                id="appointment-meeting-url"
                type="url"
                className="form-input"
                style={{ flex: 1 }}
                value={form.meetingUrl ?? ""}
                onChange={set("meetingUrl")}
                data-testid="appointment-meeting-url-input"
                aria-invalid={meetingUrlInvalid}
                aria-describedby={meetingUrlInvalid ? "appointment-meeting-url-hint appointment-meeting-url-error" : "appointment-meeting-url-hint"}
              />
              <button
                type="button"
                className="btn-secondary"
                onClick={handleGenerateMeet}
                disabled={isGoogleBusy || loadingConnection || !isVirtual || installedNeedsConnect}
                data-testid="generate-meet-link-button"
                aria-label={googleMeetActionLabel}
                aria-describedby={mustReconnect && !googleError && !installedNeedsConnect ? "google-expired-hint" : undefined}
                title={googleMeetActionLabel}
                style={{ alignSelf: "stretch", display: "flex", alignItems: "center", justifyContent: "center" }}
              >
                {isGoogleBusy ? <span className="spinner" style={{ width: 16, height: 16 }} /> : <ACTION_ICONS.link size={16} />}
              </button>
            </div>
            <p id="appointment-meeting-url-hint" className="form-input-hint" style={{ marginTop: 4 }}>
              {t("meetingUrlHint")}
            </p>
            {installedNeedsConnect && !loadingConnection && (
              <p className="form-input-hint" style={{ marginTop: 4 }} data-testid="google-installed-hint">
                {t.rich("installedHint", { link: (chunks) => <Link href={settingsHref("integrations")}>{chunks}</Link> })}
              </p>
            )}
            {linkMayWait && !form.meetingUrl && (
              <p className="form-input-hint" style={{ marginTop: 4 }} data-testid="meeting-link-may-wait-hint">
                {t("mayWait")}
              </p>
            )}
            {meetingUrlInvalid && (
              <div id="appointment-meeting-url-error" role="alert" className="error-inline" style={{ marginTop: 4 }}>
                {t("badUrl")}
              </div>
            )}
            {mustReconnect && !googleError && !installedNeedsConnect && (
              <p id="google-expired-hint" className="form-input-hint" style={{ marginTop: 4 }} data-testid="google-expired-hint">
                {t("googleExpired")}
              </p>
            )}
            {googleError && (
              <div role="alert" className="error-inline" style={{ marginTop: 4, display: "flex", alignItems: "center", gap: 6 }}>
                <STATUS_ICONS.warning size={14} /> {googleError}
              </div>
            )}
          </div>
          {confirmingReplace && (
            <ConfirmDialog
              icon={DETAIL_ICONS.link}
              title={t("replaceTitle")}
              confirmLabel={t("replace")}
              nested
              testId="replace-meet-link-dialog"
              onClose={() => setConfirmingReplace(false)}
              onConfirm={confirmReplace}
            >
              {t("replaceBody")}
            </ConfirmDialog>
          )}
        </div>
      )}

      {hasAnyContact ? (
        <div>
          <label className="form-label">
            {t("reminder")}
            <CustomSelect
              value={form.reminderType}
              data-testid="appointment-reminder-select"
              options={[
                { value: ReminderType.NONE, label: tCommon("noReminder") },
                {
                  value: ReminderType.MANUAL,
                  label: labels.reminderType(ReminderType.MANUAL),
                },
                { value: ReminderType.IMMEDIATE, label: labels.reminderType(ReminderType.IMMEDIATE) },
                ...[...RELATIVE_REMINDER_TYPES, ...CLOCK_REMINDER_TYPES]
                  .filter((type) => isReminderTypeFeasible(form.startAt, type, timezone))
                  .map((type) => ({
                    value: type,
                    label: `${labels.reminderType(type)} · ${fmtSendTime(form.startAt, type, timezone)}`,
                  })),
              ]}
              onChange={setField("reminderType")}
            />
          </label>

          {form.reminderType === ReminderType.MANUAL && (
            <div style={{ marginTop: 10 }}>
              <DateTimeField
                label={<RequiredField label={t("reminderWhen")} />}
                when="future"
                value={form.reminderSendAt}
                testId="appointment-reminder-sendat-input"
                onChange={(v) => setForm((f) => ({ ...f, reminderSendAt: v }))}
              />
            </div>
          )}

          {form.reminderType !== ReminderType.NONE && (
            <ChannelBanner channel={reminderChannel} contact={patientContact} />
          )}
        </div>
      ) : (
        <div>
          <label className="form-label">{t("reminder")}</label>
          <div className="error-inline" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <STATUS_ICONS.warning size={14} /> {t("noContact")}
          </div>
        </div>
      )}
    </div>
  );
}
