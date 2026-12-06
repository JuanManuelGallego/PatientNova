import { OverlayLink } from "@/src/components/OverlayLink";
import { activityHref } from "@/src/config/navigation";
import {
  Appointment,
  AppointmentStatus,
} from "@/src/types/Appointment";
import { getAvatarColor, getInitials } from "@/src/utils/AvatarHelper";
import {
  fmtDate,
  fmtDateTime,
  fmtTime,
  getDuration,
} from "@/src/utils/TimeUtils";
import {
  DrawerShell,
  DrawerState,
  LinkedCard,
  Section,
  Row,
} from "./DrawerUtils";
import { ACTION_ICONS, DETAIL_ICONS, STATUS_ICONS } from "@/src/config/icons";
import { PayStatusPill } from "../Info/PayStatusPill";
import { AppointmentStatusPill, ReminderStatusPill } from "../Info/StatusPill";
import { OnlineBadge } from "../OnlineBadge";
import { useFetchAppointment } from "@/src/api/appointments/useFetchAppointment";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useFormatLocale } from "@/src/i18n/LanguageProvider";
import { fmtMoney } from "@/src/utils/money";
import { useEnumLabels } from "@/src/i18n/enumLabels";
import { useTranslations } from "next-intl";

export function AppointmentDrawer({
  appt,
  onClose,
  onEdit,
  onConfirm,
  onPay,
  onDelete,
  onViewPatient,
  onViewReminder,
}: {
  appt: Appointment;
  onClose: () => void;
  onEdit?: () => void;
  onConfirm?: () => void;
  onPay?: () => void;
  onDelete?: () => void;
  onViewPatient?: (patient: Appointment["patient"]) => void;
  onViewReminder?: (reminder: NonNullable<Appointment["reminder"]>) => void;
}) {
  const t = useTranslations("Drawers");
  const labels = useEnumLabels();
  const timezone = useDisplayTimezone();
  const locale = useFormatLocale();
  const needsDetails = !appt.patient || !appt.appointmentLocation || !appt.appointmentType;
  const { appointment: fetchedAppointment, error } = useFetchAppointment(
    needsDetails ? appt.id : null,
  );
  const appointment = fetchedAppointment ?? appt;

  if (needsDetails && !fetchedAppointment) {
    return (
      <DrawerShell
        title={t("appointment.title")}
        eyebrow={t("appointment.eyebrow")}
        icon={DETAIL_ICONS.calendar}
        onClose={onClose}
        panelTestId="appointment-drawer-panel"
        closeTestId="appointment-drawer-close-button"
      >
        <DrawerState
          message={error ? t("appointment.loadFailed") : t("appointment.loading")}
          error={Boolean(error)}
        />
      </DrawerShell>
    );
  }

  const canConfirm = Boolean(onConfirm) && appointment.status === AppointmentStatus.SCHEDULED;
  const footer = (onEdit || onDelete || canConfirm) ? (
    <>
      {canConfirm && (
        <button
          type="button"
          onClick={onConfirm}
          className="btn-primary btn-primary--block btn-primary--success"
          data-testid="appointment-drawer-confirm-button"
        >
          <STATUS_ICONS.confirmed size={16} aria-hidden="true" /> {t("confirm")}
        </button>
      )}
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          className="btn-primary btn-primary--block"
          data-testid="appointment-drawer-edit-button"
        >
          <ACTION_ICONS.edit size={16} aria-hidden="true" /> {t("edit")}
        </button>
      )}
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          className="btn-drawer-delete"
          aria-label={t("appointment.cancel")}
          title={t("appointment.cancel")}
          data-testid="appointment-drawer-delete-button"
        >
          <ACTION_ICONS.delete size={16} aria-hidden="true" />
        </button>
      )}
    </>
  ) : undefined;

  return (
    <DrawerShell
      title={appointment.appointmentType.name}
      eyebrow={t("appointment.eyebrow")}
      icon={DETAIL_ICONS.calendar}
      status={
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <AppointmentStatusPill status={appointment.status} />
          {appointment.source === "PORTAL" && <OnlineBadge testId="appointment-drawer-portal-badge" label={t("appointment.bookedOnline")} />}
          {appointment.status === "CANCELLED" && appointment.cancelledBy === "PATIENT" && (
            <span data-testid="appointment-drawer-cancelled-by-patient" style={{ fontSize: 12, color: "var(--c-gray-500)" }}>
              {t("appointment.cancelledByPatient")}
            </span>
          )}
        </span>
      }
      footer={footer}
      onClose={onClose}
      panelTestId="appointment-drawer-panel"
      closeTestId="appointment-drawer-close-button"
      titleTestId="appointment-drawer-type-name"
    >
      <Section title={t("patient")} testId="appointment-drawer-section-paciente">
        <LinkedCard
          onClick={onViewPatient ? () => onViewPatient(appointment.patient) : undefined}
          className="drawer-identity"
        >
          <span
            className="avatar avatar--lg"
            style={{ background: getAvatarColor(appointment.patient.id) }}
            aria-hidden="true"
          >
            {getInitials(appointment.patient.name, appointment.patient.lastName)}
          </span>
          <span className="drawer-identity__copy">
            <span
              className="drawer-patient__name"
              data-testid="appointment-drawer-patient-name"
            >
              {appointment.patient.name} {appointment.patient.lastName}
            </span>
            <span className="text-muted" data-testid="appointment-drawer-patient-email">
              {appointment.patient.email}
            </span>
          </span>
        </LinkedCard>
      </Section>

      <Section title={t("appointment.when")} testId="appointment-drawer-section-fecha-hora">
        <Row icon={DETAIL_ICONS.calendar} label={t("date")} value={fmtDate(appointment.startAt, timezone, locale)} testId="appointment-drawer-date" />
        <Row icon={DETAIL_ICONS.clock} label={t("time")} value={fmtTime(appointment.startAt, timezone, locale)} testId="appointment-drawer-time" />
        <Row icon={DETAIL_ICONS.timer} label={t("appointment.duration")} value={getDuration(appointment.startAt, appointment.endAt)} testId="appointment-drawer-duration" />
      </Section>

      <Section title={t("appointment.place")} testId="appointment-drawer-section-lugar">
        <Row icon={DETAIL_ICONS.mapPin} label={t("appointment.location")} value={appointment.appointmentLocation.name} testId="appointment-drawer-location" />
        {appointment.meetingUrl && (
          <a
            href={appointment.meetingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="drawer-link"
            data-testid="appointment-drawer-meeting-link"
          >
            <DETAIL_ICONS.link size={15} aria-hidden="true" />
            <span>{t("appointment.joinCall")}</span>
          </a>
        )}
        {!appointment.meetingUrl && appointment.meetingStatus === "PENDING" && (
          <p className="text-muted drawer-meeting-note" data-testid="appointment-drawer-meeting-pending">
            {t("appointment.linkPending")}
          </p>
        )}
        {!appointment.meetingUrl && appointment.meetingStatus === "NEEDS_LINK" && (
          <div className="drawer-action-row" data-testid="appointment-drawer-meeting-needs-link">
            <span className="drawer-meeting-note drawer-meeting-note--warning">
              {t("appointment.linkMissing")}
            </span>
            {onEdit && (
              <button type="button" className="btn-secondary" onClick={onEdit} data-testid="appointment-drawer-add-meeting-link">
                {t("appointment.addLink")}
              </button>
            )}
          </div>
        )}
      </Section>

      <Section title={t("appointment.payment")} testId="appointment-drawer-section-pago">
        <Row icon={DETAIL_ICONS.dollar} label={t("appointment.price")} value={fmtMoney(Number(appointment.price), locale)} testId="appointment-drawer-price" />
        <div className="drawer-action-row">
          <Row icon={DETAIL_ICONS.creditCard} label={t("appointment.status")} value={<PayStatusPill paid={appointment.paid} />} testId="appointment-drawer-paid-status" />
          {!appointment.paid && appointment.status !== AppointmentStatus.CANCELLED && onPay && (
            <button type="button" onClick={onPay} className="btn-primary btn-primary--success" data-testid="appointment-drawer-pay-button">
              {t("appointment.markPaid")}
            </button>
          )}
        </div>
      </Section>

      <Section title={t("notes")} testId="appointment-drawer-section-notas">
        <Row icon={DETAIL_ICONS.note} label={t("notes")} value={appointment.notes || t("appointment.noNotes")} testId="appointment-drawer-notes" />
      </Section>

      {appointment.reminder && (
        <Section title={t("appointment.linkedReminder")}>
          <div className="card-list">
            <LinkedCard
              onClick={onViewReminder ? () => onViewReminder(appointment.reminder!) : undefined}
              icon={DETAIL_ICONS.megaphone}
              testId={`appointment-drawer-reminder-card-${appointment.reminder.id}`}
            >
              <span className="linked-card__header">
                <span className="linked-card__copy">
                  <span className="linked-card__title">{labels.channel(appointment.reminder.channel)}</span>
                  <span className="linked-card__meta">{fmtDateTime(appointment.reminder.sendAt.toString(), timezone, locale)}</span>
                </span>
                <ReminderStatusPill status={appointment.reminder.status} />
              </span>
            </LinkedCard>
          </div>
        </Section>
      )}

      <Section title={t("systemInfo")} quiet>
        <Row icon={DETAIL_ICONS.id} label={t("id")} value={<span className="mono-sm">{appointment.id}</span>} />
        <Row icon={DETAIL_ICONS.calendar} label={t("createdF")} value={new Date(appointment.createdAt).toLocaleString(locale, { timeZone: timezone })} />
        <OverlayLink href={activityHref({ entityId: appointment.id })} className="drawer-link" data-testid="appointment-drawer-audit-link">
          <DETAIL_ICONS.history size={15} aria-hidden="true" /> {t("activityLink")}
        </OverlayLink>
      </Section>
    </DrawerShell>
  );
}
