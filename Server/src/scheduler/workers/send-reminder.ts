import { AdminStatus, Channel, ReminderMode, ReminderStatus } from '../../../generated/prisma/client.ts';
import { prisma } from '../../utils/prisma/prisma-client.js';
import { validateReminder } from '../validation.js';
import { dispatchMessage } from '../dispatch.js';
import { INVALID_REMINDER_CODE, sendFailureCode, thrownCode } from '../../reminders/reminder-error-code.js';
import { ONE_MINUTE_MS, REMINDER_SEND_RETRY_LIMIT } from '../../utils/config/constants.js';
import { logger } from '../../utils/api/logger.js';
import { logAudit } from '../../audit-log/audit-log.utils.js';
import { runInAuditContext } from '../../audit-log/audit-log-context.js';
import { EntityType, ActionType, ActionSource } from '../../../generated/prisma/enums.ts';
import { sendReminderFailureAlert } from '../../reminders/reminder-failure-alert.js';
import { providerDisplayName } from '../../public-booking/public-booking.service.js';
import { consentAttachments } from '../../consent-documents/consent-attachment.js';
import { ACTIVE_STATUSES } from '../../appointments/appointment-status.js';
import { cancelQueuedReminder } from '../cancel-queued-reminder.js';

const JOB_CTX = { actorId: 'scheduler', actorDisplayName: 'Scheduler Worker', actorKey: 'scheduler' as const };

export async function sendReminderWorker([ job ]: Array<{
  data: { reminderId: string };
  retryCount?: number;
}>): Promise<void> {
  if (!job) return;
  const { reminderId } = job.data;
  logger.info({ reminderId, retryCount: job.retryCount ?? 0 }, 'Processing send-reminder job');

  const reminder = await prisma.reminder.findUnique({
    where: { id: reminderId },
    include: {
      user: { select: { status: true, isDeleted: true, displayName: true, firstName: true, lastName: true, language: true } },
      appointment: { select: { status: true, isDeleted: true } },
      patient: { select: { messagesStoppedAt: true } },
    },
  });
  if (!reminder) {
    logger.warn({ reminderId }, 'Reminder not found — skipping');
    return;
  }

  if (reminder.status !== ReminderStatus.PENDING || reminder.isDeleted) {
    logger.debug({ reminderId, status: reminder.status }, 'Reminder no longer pending — skipping');
    return;
  }

  if (reminder.user.isDeleted || reminder.user.status !== AdminStatus.ACTIVE) {
    await cancelQueuedReminder(reminder, { key: 'reminderCancelledProviderInactive' }, JOB_CTX);
    return;
  }

  if (reminder.patient.messagesStoppedAt) {
    await cancelQueuedReminder(reminder, { key: 'reminderCancelledMessagesStopped' }, JOB_CTX);
    logger.info({ reminderId }, 'Patient stopped messages — reminder cancelled');
    return;
  }

  // Defense in depth: cancel paths mark the reminder CANCELLED, but a queued job must never
  // remind a patient of an appointment that was cancelled, completed or deleted. Settle it as
  // CANCELLED so it does not stay PENDING forever.
  if (reminder.appointment && (reminder.appointment.isDeleted || !ACTIVE_STATUSES.has(reminder.appointment.status))) {
    await cancelQueuedReminder(reminder, { key: 'reminderCancelledAppointmentInactive' }, JOB_CTX);
    logger.info({ reminderId, appointmentStatus: reminder.appointment.status }, 'Linked appointment no longer active — reminder cancelled');
    return;
  }

  if (reminder.sendMode === ReminderMode.SCHEDULED && reminder.sendAt.getTime() - Date.now() > ONE_MINUTE_MS) {
    logger.info({ reminderId }, 'Reminder rescheduled to a later time — skipping stale job');
    return;
  }

  const validation = validateReminder(reminder);
  if (!validation.isValid) {
    await prisma.reminder.update({
      where: { id: reminderId },
      data: { status: ReminderStatus.FAILED, error: validation.error ?? null, errorCode: INVALID_REMINDER_CODE },
    });
    await runInAuditContext(JOB_CTX, () => logAudit({
      entityType: EntityType.REMINDER,
      entityId: reminderId,
      actionType: ActionType.UPDATE,
      source: ActionSource.JOB,
      message: { key: 'reminderValidationFailed', params: { error: validation.error ?? '' } },
      affectedFields: [ 'status', 'error' ],
      fieldsBefore: { status: reminder.status },
      fieldsAfter: { status: ReminderStatus.FAILED, error: validation.error },
      userId: reminder.userId,
    }));
    await sendReminderFailureAlert(reminderId);
    return;
  }

  const contentVariables = reminder.contentVariables as Record<string, string> | undefined;
  let result;
  try {
    result = await dispatchMessage(reminder.channel as Channel, {
      to: reminder.to,
      body: reminder.body,
      subject: reminder.subject,
      providerName: providerDisplayName(reminder.user),
      language: reminder.user.language,
      ...(reminder.channel === Channel.EMAIL && { attachments: await consentAttachments(reminder.body, reminder.userId) }),
      contentSid: reminder.contentSid,
      contentVariables,
    });
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : 'Dispatch threw';
    if ((job.retryCount ?? 0) >= REMINDER_SEND_RETRY_LIMIT - 1) {
      await prisma.reminder.update({
        where: { id: reminderId },
        data: { status: ReminderStatus.FAILED, error: errorMsg, errorCode: sendFailureCode(reminder.channel as Channel, thrownCode(err)) },
      });
      await runInAuditContext(JOB_CTX, () => logAudit({
        entityType: EntityType.REMINDER,
        entityId: reminderId,
        actionType: ActionType.UPDATE,
        source: ActionSource.JOB,
        message: { key: 'reminderFailedPermanently' },
        affectedFields: [ 'status', 'error' ],
        fieldsBefore: { status: reminder.status },
        fieldsAfter: { status: ReminderStatus.FAILED, error: errorMsg },
        userId: reminder.userId,
      }));
      await sendReminderFailureAlert(reminderId);
      logger.error({ reminderId, error: errorMsg }, 'Reminder permanently failed after max retries');
    } else {
      throw err;
    }
    return;
  }

  if (result.success) {
    await prisma.reminder.update({
      where: { id: reminderId },
      data: {
        status: ReminderStatus.QUEUED,
        messageId: result.messageSid ?? null,
        sentAt: result.sentAt ?? null,
      },
    });
    await runInAuditContext(JOB_CTX, () => logAudit({
      entityType: EntityType.REMINDER,
      entityId: reminderId,
      actionType: ActionType.UPDATE,
      source: ActionSource.JOB,
      message: { key: 'reminderDispatched' },
      affectedFields: [ 'status', 'messageId', 'sentAt' ],
      fieldsBefore: { status: reminder.status },
      fieldsAfter: { status: ReminderStatus.QUEUED, messageId: result.messageSid },
      userId: reminder.userId,
    }));
  } else {
    if ((job.retryCount ?? 0) >= REMINDER_SEND_RETRY_LIMIT - 1) {
      await prisma.reminder.update({
        where: { id: reminderId },
        data: {
          status: ReminderStatus.FAILED,
          error: result.error ?? 'Dispatch failed',
          errorCode: sendFailureCode(reminder.channel as Channel, result.errorCode),
        },
      });
      await runInAuditContext(JOB_CTX, () => logAudit({
        entityType: EntityType.REMINDER,
        entityId: reminderId,
        actionType: ActionType.UPDATE,
        source: ActionSource.JOB,
        message: { key: 'reminderFailedPermanently' },
        affectedFields: [ 'status', 'error' ],
        fieldsBefore: { status: reminder.status },
        fieldsAfter: { status: ReminderStatus.FAILED, error: result.error },
        userId: reminder.userId,
      }));
      await sendReminderFailureAlert(reminderId);
      logger.error({ reminderId, error: result.error }, 'Reminder permanently failed after max retries');
    } else {
      throw new Error(result.error ?? 'Dispatch failed');
    }
  }
}
