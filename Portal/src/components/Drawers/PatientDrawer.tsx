import { useMemo, useState } from "react";
import { activityHref } from "@/src/config/navigation";
import { OverlayLink } from "@/src/components/OverlayLink";
import { Appointment } from "@/src/types/Appointment";
import { Patient, PatientStatus } from "@/src/types/Patient";
import { fmtCalendarDay, fmtDateTime, RelativeTime } from "@/src/utils/TimeUtils";
import {
  PatientStatusPill,
  AppointmentStatusPill,
  ReminderStatusPill,
} from "../Info/StatusPill";
import {
  DrawerShell,
  DrawerState,
  LinkedCard,
  Section,
  Row,
} from "./DrawerUtils";
import { useFetchLocations } from "@/src/api/locations/useFetchLocations";
import { useFetchAppointmentTypes } from "@/src/api/appointment-types/useFetchAppointmentTypes";
import { TabNav } from "@/src/components/TabNav";
import { useFetchPatient } from "@/src/api/patients/useFetchPatient";
import {
  ACTION_ICONS,
  DETAIL_ICONS,
  CHANNEL_ICONS,
  NAV_ICONS,
} from "@/src/config/icons";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useReminderError } from "@/src/hooks/useReminderError";
import { useFormatLocale } from "@/src/i18n/LanguageProvider";
import { useEnumLabels } from "@/src/i18n/enumLabels";
import { useTranslations } from "next-intl";

const DRAWER_PREVIEW_TAKE = 10;

function emptyRelationKey(relation: "appointments" | "reminders", view: RelativeTime) {
  if (relation === "appointments") {
    if (view === RelativeTime.UPCOMING) return "noUpcomingAppointments";
    if (view === RelativeTime.PAST) return "noPastAppointments";
    return "noAppointments";
  }
  if (view === RelativeTime.UPCOMING) return "noUpcomingReminders";
  if (view === RelativeTime.PAST) return "noPastReminders";
  return "noReminders";
}

export function PatientDrawer({
  patient: initialPatient,
  onClose,
  onEdit,
  onDelete,
  onViewAppointment,
  onViewReminder,
}: {
  patient: Patient;
  onClose: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onViewAppointment?: (appointment: Appointment) => void;
  onViewReminder?: (reminder: NonNullable<Patient["reminders"]>[number]) => void;
}) {
  const t = useTranslations("Drawers");
  const labels = useEnumLabels();
  const timezone = useDisplayTimezone();
  const reminderError = useReminderError();
  const locale = useFormatLocale();
  const { patient: patientWithRelations, error } = useFetchPatient(initialPatient.id, {
    take: DRAWER_PREVIEW_TAKE,
  });
  const patient = patientWithRelations ?? initialPatient;
  const { locations } = useFetchLocations();
  const { appointmentTypes } = useFetchAppointmentTypes();
  const [appointmentView, setAppointmentView] = useState<RelativeTime>(RelativeTime.ALL);
  const [reminderView, setReminderView] = useState<RelativeTime>(RelativeTime.ALL);
  const appointments = patientWithRelations?.appointments;
  const reminders = patientWithRelations?.reminders;

  const filteredAppointments = useMemo(
    () =>
      (appointments ?? [])
        .filter((apt) => {
          const aptDate = new Date(apt.startAt);
          if (appointmentView === RelativeTime.UPCOMING) return aptDate >= new Date();
          if (appointmentView === RelativeTime.PAST) return aptDate < new Date();
          return true;
        })
        .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()),
    [appointments, appointmentView],
  );

  const filteredReminders = useMemo(
    () =>
      (reminders ?? [])
        .filter((rem) => {
          const remDate = new Date(rem.sendAt);
          if (reminderView === RelativeTime.UPCOMING) return remDate >= new Date();
          if (reminderView === RelativeTime.PAST) return remDate < new Date();
          return true;
        })
        .sort((a, b) => new Date(a.sendAt).getTime() - new Date(b.sendAt).getTime()),
    [reminders, reminderView],
  );

  const locationNameById = useMemo(
    () => Object.fromEntries(locations.map((location) => [location.id, location.name])),
    [locations],
  );
  const appointmentTypeNameById = useMemo(
    () => Object.fromEntries(appointmentTypes.map((type) => [type.id, type.name])),
    [appointmentTypes],
  );

  if (!patient.status) {
    return (
      <DrawerShell
        title={t("patientDrawer.title")}
        eyebrow={t("patientDrawer.eyebrow")}
        icon={NAV_ICONS.patients}
        onClose={onClose}
        panelTestId="patient-drawer-panel"
        closeTestId="patient-drawer-close-button"
      >
        <DrawerState
          message={error ? t("patientDrawer.loadFailed") : t("patientDrawer.loading")}
          error={Boolean(error)}
        />
      </DrawerShell>
    );
  }

  const footer = (onEdit || onDelete) ? (
    <>
      {onEdit && (
        <button type="button" onClick={onEdit} className="btn-primary btn-primary--block" data-testid="patient-drawer-edit-button">
          <ACTION_ICONS.edit size={16} aria-hidden="true" /> {t("edit")}
        </button>
      )}
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          className={patient.status === PatientStatus.ACTIVE ? "btn-drawer-delete" : "btn-drawer-activate"}
          data-testid="patient-drawer-delete-button"
          aria-label={patient.status === PatientStatus.ACTIVE ? t("patientDrawer.deactivate") : t("patientDrawer.reactivate")}
          title={patient.status === PatientStatus.ACTIVE ? t("patientDrawer.deactivate") : t("patientDrawer.reactivate")}
        >
          {patient.status === PatientStatus.ACTIVE ? (
            <ACTION_ICONS.cancel size={16} aria-hidden="true" />
          ) : (
            <ACTION_ICONS.retry size={16} aria-hidden="true" />
          )}
        </button>
      )}
    </>
  ) : undefined;

  return (
    <DrawerShell
      title={`${patient.name} ${patient.lastName}`}
      eyebrow={t("patientDrawer.eyebrow")}
      icon={NAV_ICONS.patients}
      status={<PatientStatusPill status={patient.status} />}
      footer={footer}
      onClose={onClose}
      panelTestId="patient-drawer-panel"
      closeTestId="patient-drawer-close-button"
    >
      <Section title={t("patientDrawer.contact")}>
        {patient.email && <Row icon={DETAIL_ICONS.mail} label={t("email")} value={<a href={`mailto:${patient.email}`} className="td-email-link">{patient.email}</a>} />}
        {patient.whatsappNumber && <Row icon={CHANNEL_ICONS.WHATSAPP} label="WhatsApp" testId="patient-drawer-whatsapp" value={<span className="mono">{patient.whatsappNumber}{patient.whatsappUnverified && <span className="form-input-hint" data-testid="patient-drawer-whatsapp-unverified">{t("patientDrawer.unverified")}</span>}</span>} />}
        {patient.smsNumber && <Row icon={CHANNEL_ICONS.SMS} label="SMS" testId="patient-drawer-sms" value={<span className="mono">{patient.smsNumber}</span>} />}
        {!patient.email && !patient.whatsappNumber && !patient.smsNumber && (
          <div className="drawer-empty" role="status">{t("patientDrawer.noContact")}</div>
        )}
        {patient.reminderChannel && <Row icon={CHANNEL_ICONS[ patient.reminderChannel ]} label={t("patientDrawer.reminderChannel")} testId="patient-drawer-reminder-channel" value={labels.channel(patient.reminderChannel)} />}
      </Section>

      <Section title={t("patientDrawer.additional")}>
        {patient.dateOfBirth && <Row icon={DETAIL_ICONS.calendar} label={t("patientDrawer.birthDate")} value={fmtCalendarDay(patient.dateOfBirth)} />}
        {patient.notes && (
          <div className="drawer-notes">
            <div className="notes-label">{t("notes")}</div>
            <div className="notes-text">{patient.notes}</div>
          </div>
        )}
        {!patient.dateOfBirth && !patient.notes && <div className="drawer-empty">{t("patientDrawer.noAdditional")}</div>}
        <OverlayLink href={`/medical-records?patientId=${patient.id}`} className="drawer-link">
          <DETAIL_ICONS.history size={15} aria-hidden="true" /> {t("patientDrawer.seeRecord")}
        </OverlayLink>
      </Section>

      {appointments && appointments.length > 0 && (
        <Section title={t("patientDrawer.linkedAppointments")}>
          <TabNav
            wrapperClassName="filter-chips"
            items={[
              { key: RelativeTime.UPCOMING, label: t("patientDrawer.upcomingF") },
              { key: RelativeTime.PAST, label: t("patientDrawer.pastF") },
              { key: RelativeTime.ALL, label: t("patientDrawer.allF") },
            ]}
            active={appointmentView}
            onSelect={(key) => setAppointmentView(key as RelativeTime)}
          />
          {filteredAppointments.length > 0 ? (
            <>
              <div className="card-list">
                {filteredAppointments.map((apt) => (
                  <LinkedCard
                    key={apt.id}
                    onClick={onViewAppointment ? () => onViewAppointment(apt) : undefined}
                    icon={DETAIL_ICONS.calendar}
                    testId={`patient-drawer-appointment-card-${apt.id}`}
                  >
                    <span className="linked-card__header">
                      <span className="linked-card__copy">
                        <span className="linked-card__title">{appointmentTypeNameById[apt.typeId ?? ""] || t("patientDrawer.unknownType")}</span>
                        <span className="linked-card__meta">{fmtDateTime(apt.startAt.toString(), timezone)}</span>
                      </span>
                      <AppointmentStatusPill status={apt.status} />
                    </span>
                    <span className="linked-card__footer">
                      <span>{locationNameById[apt.locationId ?? ""] || t("patientDrawer.unknownLocation")}</span>
                      {apt.paid && <span>{t("paid")}</span>}
                    </span>
                  </LinkedCard>
                ))}
              </div>
              {filteredAppointments.length === DRAWER_PREVIEW_TAKE && <div className="drawer-caption">{t("patientDrawer.latestAppointments", { count: DRAWER_PREVIEW_TAKE })}</div>}
            </>
          ) : (
            <div className="drawer-empty" role="status">{t(`patientDrawer.${emptyRelationKey("appointments", appointmentView)}`)}</div>
          )}
          <OverlayLink href={`/appointments?patientId=${patient.id}`} className="drawer-link">
            <DETAIL_ICONS.history size={15} aria-hidden="true" /> {t("patientDrawer.seeAllAppointments")}
          </OverlayLink>
        </Section>
      )}

      {reminders && reminders.length > 0 && (
        <Section title={t("patientDrawer.linkedReminders")}>
          <TabNav
            wrapperClassName="filter-chips"
            items={[
              { key: RelativeTime.UPCOMING, label: t("patientDrawer.upcomingM") },
              { key: RelativeTime.PAST, label: t("patientDrawer.pastM") },
              { key: RelativeTime.ALL, label: t("patientDrawer.allM") },
            ]}
            active={reminderView}
            onSelect={(key) => setReminderView(key as RelativeTime)}
          />
          {filteredReminders.length > 0 ? (
            <>
              <div className="card-list">
                {filteredReminders.map((rem) => (
                  <LinkedCard
                    key={rem.id}
                    onClick={onViewReminder ? () => onViewReminder(rem) : undefined}
                    icon={NAV_ICONS.reminders}
                    testId={`patient-drawer-reminder-card-${rem.id}`}
                  >
                    <span className="linked-card__header">
                      <span className="linked-card__copy">
                        <span className="linked-card__title">{labels.channel(rem.channel)}</span>
                        <span className="linked-card__meta">
                          {rem.sentAt
                            ? t("patientDrawer.reminderSent", { when: fmtDateTime(rem.sentAt.toString(), timezone) })
                            : t("patientDrawer.reminderScheduled", { when: fmtDateTime(rem.sendAt.toString(), timezone) })}
                        </span>
                      </span>
                      <ReminderStatusPill status={rem.status} />
                    </span>
                    {reminderError(rem) && <span className="linked-card__error">{reminderError(rem)}</span>}
                  </LinkedCard>
                ))}
              </div>
              {filteredReminders.length === DRAWER_PREVIEW_TAKE && <div className="drawer-caption">{t("patientDrawer.latestReminders", { count: DRAWER_PREVIEW_TAKE })}</div>}
            </>
          ) : (
            <div className="drawer-empty" role="status">{t(`patientDrawer.${emptyRelationKey("reminders", reminderView)}`)}</div>
          )}
          <OverlayLink href={`/reminders?patientId=${patient.id}`} className="drawer-link">
            <DETAIL_ICONS.history size={15} aria-hidden="true" /> {t("patientDrawer.seeAllReminders")}
          </OverlayLink>
        </Section>
      )}

      <Section title={t("systemInfo")} quiet>
        <Row icon={DETAIL_ICONS.id} label={t("id")} value={<span className="mono-sm">{patient.id}</span>} />
        <Row icon={DETAIL_ICONS.calendar} label={t("created")} value={new Date(patient.createdAt).toLocaleString(locale, { timeZone: timezone })} />
        <Row icon={DETAIL_ICONS.refresh} label={t("updated")} value={new Date(patient.updatedAt).toLocaleString(locale, { timeZone: timezone })} />
        <OverlayLink href={activityHref({ entityId: patient.id })} className="drawer-link">
          <DETAIL_ICONS.history size={15} aria-hidden="true" /> {t("activityLink")}
        </OverlayLink>
        <OverlayLink
          href={activityHref({ portalPatientId: patient.id })}
          className="drawer-link"
          data-testid="patient-drawer-portal-activity-link"
        >
          <DETAIL_ICONS.history size={15} aria-hidden="true" /> {t("patientDrawer.portalActivity")}
        </OverlayLink>
      </Section>
    </DrawerShell>
  );
}
