import { Channel, ReminderStatus } from '../../../generated/prisma/client.ts';
import { prisma } from '../../utils/prisma/prisma-client.js';
import { getMessageStatus } from '../../twilio/client.js';
import { DELIVERY_FAILED_CODE, DELIVERY_TIMEOUT_CODE, twilioErrorCode } from '../../reminders/reminder-error-code.js';
import { TWILIO_TO_PRISMA_STATUS } from '../../twilio/status-map.js';
import { REMINDER_BATCH_SIZE, REMINDER_POLL_CONCURRENCY } from '../../utils/config/constants.js';
import { logger } from '../../utils/api/logger.js';
import { logAudit } from '../../audit-log/audit-log.utils.js';
import { runInAuditContext } from '../../audit-log/audit-log-context.js';
import { EntityType, ActionType, ActionSource } from '../../../generated/prisma/enums.ts';
import { sendReminderFailureAlert } from '../../reminders/reminder-failure-alert.js';

const MAX_TRACK_AGE_MS = 30 * 60 * 1000;
const JOB_CTX = { actorId: 'scheduler', actorDisplayName: 'Scheduler Worker', actorKey: 'scheduler' as const };

export async function trackDeliveryWorker(): Promise<void> {
  const cutoff = new Date(Date.now() - MAX_TRACK_AGE_MS);

  const stale = await prisma.reminder.findMany({
    where: { status: ReminderStatus.QUEUED, updatedAt: { lte: cutoff }, isDeleted: false },
    select: { id: true, userId: true, patient: true },
    take: REMINDER_BATCH_SIZE,
  });

  if (stale.length > 0) {
    await prisma.reminder.updateMany({
      where: { id: { in: stale.map((r) => r.id) } },
      data: {
        status: ReminderStatus.FAILED,
        error: 'Status tracking timed out — message may have been delivered',
        errorCode: DELIVERY_TIMEOUT_CODE,
      },
    });
    await runInAuditContext(JOB_CTX, () => Promise.allSettled(
      stale.map(r => logAudit({
        entityType: EntityType.REMINDER,
        entityId: r.id,
        actionType: ActionType.UPDATE,
        source: ActionSource.JOB,
        message: { key: 'reminderTimedOut', params: { patient: `${r.patient.name} ${r.patient.lastName}` } },
        affectedFields: [ 'status', 'error' ],
        fieldsBefore: { status: ReminderStatus.QUEUED },
        fieldsAfter: { status: ReminderStatus.FAILED, error: 'Status tracking timed out' },
        userId: r.userId,
      }))
    ));
    await Promise.allSettled(stale.map((reminder) => sendReminderFailureAlert(reminder.id)));
    logger.warn({ count: stale.length }, 'Dropped stale QUEUED reminders');
  }

  const queued = await prisma.reminder.findMany({
    where: {
      status: ReminderStatus.QUEUED,
      messageId: { not: null },
      // EMAIL delivery is push-only (Brevo webhook); getMessageStatus only knows Twilio SIDs.
      channel: { not: Channel.EMAIL },
      updatedAt: { gt: cutoff },
      isDeleted: false,
    },
    select: { id: true, messageId: true, userId: true, patient: true },
    take: REMINDER_BATCH_SIZE,
  });

  if (queued.length === 0) return;
  logger.info({ count: queued.length }, 'Polling Twilio status for QUEUED reminders');

  for (let i = 0; i < queued.length; i += REMINDER_POLL_CONCURRENCY) {
    const batch = queued.slice(i, i + REMINDER_POLL_CONCURRENCY);
    await Promise.allSettled(
      batch.map(async (reminder) => {
        try {
          const message = await getMessageStatus(reminder.messageId!);
          const mappedStatus = TWILIO_TO_PRISMA_STATUS[ message.status ] ?? ReminderStatus.QUEUED;

          if (mappedStatus !== ReminderStatus.QUEUED) {
            await prisma.reminder.update({
              where: { id: reminder.id },
              data: {
                status: mappedStatus,
                error: mappedStatus === ReminderStatus.FAILED ? message.errorMessage ?? 'Delivery failed' : null,
                errorCode: mappedStatus === ReminderStatus.FAILED ? twilioErrorCode(message.errorCode) ?? DELIVERY_FAILED_CODE : null,
              },
            });
            await runInAuditContext(JOB_CTX, () => logAudit({
              entityType: EntityType.REMINDER,
              entityId: reminder.id,
              actionType: ActionType.UPDATE,
              source: ActionSource.JOB,
              message: { key: 'deliveryStatusUpdated', params: { patient: `${reminder.patient.name} ${reminder.patient.lastName}` } },
              affectedFields: [ 'status', 'error' ],
              fieldsBefore: { status: ReminderStatus.QUEUED },
              fieldsAfter: { status: mappedStatus, error: mappedStatus === ReminderStatus.FAILED ? message.errorMessage : null },
              userId: reminder.userId,
            }));
            if (mappedStatus === ReminderStatus.FAILED) {
              await sendReminderFailureAlert(reminder.id);
            }
          }
        } catch (error) {
          logger.error({ reminderId: reminder.id, error }, 'Failed to poll reminder status');
        }
      })
    );
  }
}
