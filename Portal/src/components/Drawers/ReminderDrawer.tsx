import { OverlayLink } from "@/src/components/OverlayLink";
import { activityHref } from "@/src/config/navigation";
import {
  Reminder,
  ReminderStatus,
  ReminderMode,
  Channel,
  MAX_RETRIES,
} from "@/src/types/Reminder";
import { fmtDateTime } from "@/src/utils/TimeUtils";
import { AppointmentStatusPill, ReminderStatusPill } from "../Info/StatusPill";
import {
  DrawerShell,
  DrawerState,
  LinkedCard,
  Section,
  Row,
} from "./DrawerUtils";
import { getAvatarColor, getInitials } from "@/src/utils/AvatarHelper";
import { ACTION_ICONS, DETAIL_ICONS, NAV_ICONS } from "@/src/config/icons";
import { useFetchReminder } from "@/src/api/reminders/useFetchReminder";
import { templateKeyOfSid } from "@/src/utils/twilioConfig";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useReminderError } from "@/src/hooks/useReminderError";
import { useEnumLabels } from "@/src/i18n/enumLabels";
import { useTranslations } from "next-intl";

export function ReminderDrawer({
  reminder: initialReminder,
  onClose,
  onEdit,
  onCancel,
  onRetry,
  retryLoading,
  onViewPatient,
  onViewAppointment,
}: {
  reminder: Reminder;
  onClose: () => void;
  onEdit?: () => void;
  onCancel?: () => void;
  onRetry?: () => void;
  retryLoading?: boolean;
  onViewPatient?: (patient: NonNullable<Reminder["patient"]>) => void;
  onViewAppointment?: (appointment: NonNullable<Reminder["appointment"]>) => void;
}) {
  const tTemplates = useTranslations("Templates");
  const t = useTranslations("Drawers");
  const labels = useEnumLabels();
  const timezone = useDisplayTimezone();
  const reminderError = useReminderError();
  const needsDetails =
    !initialReminder.createdAt ||
    !initialReminder.updatedAt ||
    !initialReminder.to ||
    !initialReminder.sendMode;
  const { reminder: fetchedReminder, error } = useFetchReminder(
    needsDetails ? initialReminder.id : null,
  );
  const reminder = fetchedReminder ?? initialReminder;
  const templateKey = templateKeyOfSid(reminder.contentSid);
  const failure = reminderError(reminder);

  if (needsDetails && !fetchedReminder) {
    return (
      <DrawerShell
        title={t("reminder.title")}
        eyebrow={t("reminder.eyebrow")}
        icon={NAV_ICONS.reminders}
        onClose={onClose}
        panelTestId="reminder-drawer-panel"
        closeTestId="reminder-drawer-close-button"
      >
        <DrawerState
          message={error ? t("reminder.loadFailed") : t("reminder.loading")}
          error={Boolean(error)}
        />
      </DrawerShell>
    );
  }

  const isActive = reminder.status === ReminderStatus.PENDING || reminder.status === ReminderStatus.QUEUED;
  const isFailed = reminder.status === ReminderStatus.FAILED;
  const retriesExhausted = isFailed && (reminder.retryCount ?? 0) > MAX_RETRIES;
  const footer = isActive && (onEdit || onCancel) ? (
    <>
      {onEdit && (
        <button type="button" onClick={onEdit} className="btn-primary btn-primary--block" data-testid="reminder-drawer-reschedule-button">
          <ACTION_ICONS.edit size={16} aria-hidden="true" /> {t("reminder.reschedule")}
        </button>
      )}
      {onCancel && (
        <button type="button" onClick={onCancel} className="btn-drawer-delete" aria-label={t("reminder.cancel")} title={t("reminder.cancel")} data-testid="reminder-drawer-cancel-button">
          <ACTION_ICONS.delete size={16} aria-hidden="true" />
        </button>
      )}
    </>
  ) : isFailed && onRetry ? (
    <button
      type="button"
      onClick={onRetry}
      disabled={retryLoading || retriesExhausted}
      title={retriesExhausted ? t("reminder.retriesExhausted") : undefined}
      className="btn-primary btn-primary--block"
      data-testid="reminder-drawer-retry-button"
    >
      <ACTION_ICONS.retry size={16} aria-hidden="true" />
      {retryLoading ? t("reminder.retrying") : t("reminder.retry")}
    </button>
  ) : undefined;

  return (
    <DrawerShell
      title={labels.channel(reminder.channel)}
      eyebrow={t("reminder.eyebrow")}
      icon={NAV_ICONS.reminders}
      status={<ReminderStatusPill status={reminder.status} />}
      footer={footer}
      onClose={onClose}
      panelTestId="reminder-drawer-panel"
      closeTestId="reminder-drawer-close-button"
    >
      {reminder.patient && (
        <Section title={t("patient")}>
          <LinkedCard
            onClick={onViewPatient ? () => onViewPatient(reminder.patient!) : undefined}
            className="drawer-identity"
          >
            <span
              className="avatar avatar--lg"
              style={{ background: getAvatarColor(reminder.patient.id) }}
              aria-hidden="true"
            >
              {getInitials(reminder.patient.name, reminder.patient.lastName)}
            </span>
            <span className="drawer-identity__copy">
              <span className="drawer-patient__name">
                {reminder.patient.name} {reminder.patient.lastName}
              </span>
            </span>
          </LinkedCard>
          {(reminder.channel === Channel.SMS || reminder.channel === Channel.WHATSAPP) && (
            <Row icon={DETAIL_ICONS.phone} label={t("reminder.number")} value={<span className="mono">{reminder.to}</span>} />
          )}
          {reminder.channel === Channel.EMAIL && (
            <Row icon={DETAIL_ICONS.mail} label={t("email")} value={<span className="mono">{reminder.to}</span>} />
          )}
        </Section>
      )}

      <Section title={t("reminder.schedule")}>
        <Row icon={DETAIL_ICONS.megaphone} label={t("reminder.mode")} value={reminder.sendMode === ReminderMode.IMMEDIATE ? t("reminder.immediate") : t("reminder.scheduled")} />
        <Row icon={DETAIL_ICONS.clock} label={isActive ? t("reminder.sendsOn") : t("reminder.sentOn")} value={fmtDateTime(reminder.sendAt, timezone)} />
        {reminder.sendAt && <Row icon={DETAIL_ICONS.calendar} label={t("reminder.scheduled")} value={fmtDateTime(reminder.createdAt, timezone)} />}
      </Section>

      {failure && (
        <Section title={t("reminder.error")}>
          <div className="error-inline" role="alert">{failure}</div>
        </Section>
      )}

      {reminder.appointment && (
        <Section title={t("reminder.linkedAppointments")}>
          <div className="card-list">
            <LinkedCard
              onClick={onViewAppointment ? () => onViewAppointment(reminder.appointment!) : undefined}
              icon={DETAIL_ICONS.calendar}
              testId={`reminder-drawer-appointment-card-${reminder.appointment.id}`}
            >
              <span className="linked-card__header">
                <span className="linked-card__copy">
                  <span className="linked-card__title">{reminder.appointment.appointmentType.name}</span>
                  <span className="linked-card__meta">{fmtDateTime(reminder.appointment.startAt.toString(), timezone)}</span>
                </span>
                <AppointmentStatusPill status={reminder.appointment.status} />
              </span>
              <span className="linked-card__footer">
                <span>{reminder.appointment.appointmentLocation.name}</span>
                {reminder.appointment.paid && <span>{t("paid")}</span>}
              </span>
            </LinkedCard>
          </div>
        </Section>
      )}

      <Section title={t("reminder.message")}>
        <Row
          icon={DETAIL_ICONS.mail}
          label={t("reminder.message")}
          value={
            <span className="mono">
              {templateKey ? tTemplates(`labels.${templateKey}`) : reminder.contentSid}
            </span>
          }
        />
      </Section>

      <Section title={t("systemInfo")} quiet>
        <Row icon={DETAIL_ICONS.id} label={t("id")} value={<span className="mono-sm">{reminder.id}</span>} />
        <Row icon={DETAIL_ICONS.calendar} label={t("created")} value={fmtDateTime(reminder.createdAt, timezone)} />
        <Row icon={DETAIL_ICONS.refresh} label={t("updated")} value={fmtDateTime(reminder.updatedAt, timezone)} />
        <Row icon={DETAIL_ICONS.id} label={t("reminder.twilioId")} value={<span className="mono">{reminder.messageId ?? "-"}</span>} />
        <OverlayLink href={activityHref({ entityId: reminder.id })} className="drawer-link">
          <DETAIL_ICONS.history size={15} aria-hidden="true" /> {t("activityLink")}
        </OverlayLink>
      </Section>
    </DrawerShell>
  );
}
