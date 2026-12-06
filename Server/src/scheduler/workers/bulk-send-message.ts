import { AdminStatus, Channel, ReminderStatus } from '../../../generated/prisma/client.ts';
import { prisma } from '../../utils/prisma/prisma-client.js';
import { validateReminder } from '../validation.js';
import { dispatchMessage } from '../dispatch.js';
import { INVALID_REMINDER_CODE, sendFailureCode, thrownCode } from '../../reminders/reminder-error-code.js';
import { REMINDER_SEND_RETRY_LIMIT } from '../../utils/config/constants.js';
import { logger } from '../../utils/api/logger.js';
import { logAudit } from '../../audit-log/audit-log.utils.js';
import { runInAuditContext } from '../../audit-log/audit-log-context.js';
import { EntityType, ActionType, ActionSource } from '../../../generated/prisma/enums.ts';
import { sendReminderFailureAlert } from '../../reminders/reminder-failure-alert.js';
import { providerDisplayName } from '../../public-booking/public-booking.service.js';
import { consentAttachments } from '../../consent-documents/consent-attachment.js';
import { cancelQueuedReminder } from '../cancel-queued-reminder.js';

const JOB_CTX = { actorId: 'bulk-send-worker', actorDisplayName: 'Bulk Send Worker', actorKey: 'bulkSend' as const };

export async function bulkSendWorker([job]: Array<{
  data: { reminderId: string };
  retryCount?: number;
}>): Promise<void> {
  if (!job) return;
  const { reminderId } = job.data;

  const reminder = await prisma.reminder.findUnique({
    where: { id: reminderId },
    include: {
      user: { select: { status: true, isDeleted: true, displayName: true, firstName: true, lastName: true, language: true } },
      patient: { select: { messagesStoppedAt: true } },
    },
  });
  if (!reminder) {
    logger.warn({ reminderId }, 'Bulk send reminder not found — skipping');
    return;
  }

  if (reminder.status !== ReminderStatus.PENDING || reminder.isDeleted) {
    logger.debug({ reminderId, status: reminder.status }, 'Bulk send reminder no longer pending — skipping');
    return;
  }

  if (reminder.user.isDeleted || reminder.user.status !== AdminStatus.ACTIVE) {
    await cancelQueuedReminder(reminder, { key: 'reminderCancelledProviderInactive' }, JOB_CTX);
    return;
  }

  if (reminder.patient.messagesStoppedAt) {
    await cancelQueuedReminder(reminder, { key: 'reminderCancelledMessagesStopped' }, JOB_CTX);
    return;
  }

  // Belt-and-braces: a scheduled reminder must never dispatch before its
  // requested sendAt (pg-boss startAfter normally handles this).
  if (new Date(reminder.sendAt) > new Date()) {
    logger.debug({ reminderId, sendAt: reminder.sendAt }, 'Bulk send reminder scheduled in the future — skipping');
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
      message: { key: 'bulkSendValidationFailed', params: { error: validation.error ?? '' } },
      affectedFields: ['status', 'error'],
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
        message: { key: 'bulkSendFailedPermanently' },
        affectedFields: ['status', 'error'],
        fieldsBefore: { status: reminder.status },
        fieldsAfter: { status: ReminderStatus.FAILED, error: errorMsg },
        userId: reminder.userId,
      }));
      await sendReminderFailureAlert(reminderId);
      logger.error({ reminderId, error: errorMsg }, 'Bulk send reminder permanently failed after max retries');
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
      message: { key: 'bulkSendDispatched' },
      affectedFields: ['status', 'messageId', 'sentAt'],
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
        message: { key: 'bulkSendFailedPermanently' },
        affectedFields: ['status', 'error'],
        fieldsBefore: { status: reminder.status },
        fieldsAfter: { status: ReminderStatus.FAILED, error: result.error },
        userId: reminder.userId,
      }));
      await sendReminderFailureAlert(reminderId);
      logger.error({ reminderId, error: result.error }, 'Bulk send reminder permanently failed after max retries');
    } else {
      // Not the final attempt: rethrow so pg-boss retries the job.
      throw new Error(result.error ?? 'Dispatch failed');
    }
  }
}
