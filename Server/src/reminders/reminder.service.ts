import { ReminderMode, ReminderStatus, type Reminder } from '../../generated/prisma/client.ts';
import { fromPrisma } from 'pg-boss';
import { prisma } from '../utils/prisma/prisma-client.js';
import { reminderRepository } from './reminder.repository.js';
import { ReminderNotCancellableError } from '../utils/errors/errors.js';
import { ReminderSendAtInPastError, ReminderNotRetryableError } from './reminder.errors.js';
import { logger } from '../utils/api/logger.js';
import type { CreateReminderDto, UpdateReminderDto, ListRemindersQuery, ReminderStatsQuery } from './reminder.schemas.js';
import type { Paginated } from '../utils/api/pagination.js';
import type { ReminderWithRelations, ReminderStats } from './reminder.types.js';
import { getBoss } from '../scheduler/pg-boss.js';
import { reminderJobManager } from '../scheduler/reminder-job-manager.js';
import { logAudit, computeDiff } from '../audit-log/audit-log.utils.js';
import { EntityType, ActionType } from '../../generated/prisma/enums.ts';
import { config } from '../utils/config/config.ts';

const QUEUE = 'send-reminder';
const MAX_RETRIES = 1;

export const reminderService = {
  findById: reminderRepository.findById.bind(reminderRepository),

  async findMany(query: ListRemindersQuery, userId: string): Promise<Paginated<ReminderWithRelations>> {
    return reminderRepository.findMany(query, userId);
  },

  async getStats(query: ReminderStatsQuery, userId: string, timezone = 'UTC'): Promise<ReminderStats> {
    return reminderRepository.getStats(query, userId, timezone);
  },

  async create(dto: CreateReminderDto, userId: string, enqueue = true): Promise<Reminder> {
    if (dto.sendMode === ReminderMode.SCHEDULED && (!dto.sendAt || new Date(dto.sendAt) <= new Date())) {
      throw new ReminderSendAtInPastError();
    }

    const reminder = await prisma.$transaction(async (tx) => {
      const created = await reminderRepository.create(dto, userId, tx);

      if (enqueue && config.scheduler.enabled) {
        const boss = getBoss();
        const db = fromPrisma(tx);
        if (dto.sendMode === ReminderMode.IMMEDIATE) {
          await boss.send(QUEUE, { reminderId: created.id }, { db });
        } else {
          await boss.send(QUEUE, { reminderId: created.id }, { startAfter: new Date(dto.sendAt), db });
        }
      }

      await logAudit({
        entityType: EntityType.REMINDER,
        entityId: created.id,
        userId,
        actionType: ActionType.CREATE,
        message: { key: 'reminderCreated', params: { patient: `${created.patient.name} ${created.patient.lastName}` } },
        affectedFields: Object.keys(dto),
        fieldsAfter: {
          channel: created.channel,
          sendMode: created.sendMode,
          sendAt: created.sendAt,
          to: created.to,
          contentSid: created.contentSid,
          contentVariables: created.contentVariables,
          body: created.body,
          subject: created.subject,
          patientId: created.patientId,
          status: created.status,
          appointmentId: created.appointmentId,
        },
        tx,
        required: true,
      });

      return created;
    });

    logger.info({ reminderId: reminder.id, userId, mode: dto.sendMode, enqueued: enqueue }, 'Reminder created');

    return reminder;
  },

  async update(id: string, dto: UpdateReminderDto, userId: string): Promise<Reminder> {
    const reminder = await reminderRepository.findById(id, userId);

    if (config.scheduler.enabled) {
      if (dto.sendAt && reminder.status === ReminderStatus.PENDING) {
        await reminderJobManager.reschedule(id, new Date(dto.sendAt));
      }

      if (dto.sendMode === ReminderMode.IMMEDIATE && reminder.sendMode === ReminderMode.SCHEDULED) {
        if (reminder.status === ReminderStatus.PENDING) {
          await reminderJobManager.cancel(id);
          await reminderJobManager.enqueueImmediate(id);
        }
      }

      if (dto.status && dto.status !== ReminderStatus.PENDING) {
        await reminderJobManager.cancel(id);
      }
    }

    const updated = await reminderRepository.update(id, dto, userId);
    const diff = computeDiff(reminder as unknown as Record<string, unknown>, updated as unknown as Record<string, unknown>, Object.keys(dto));
    await logAudit({
      entityType: EntityType.REMINDER,
      entityId: id,
      userId,
      actionType: ActionType.UPDATE,
      message: { key: 'reminderUpdated', params: { patient: `${updated.patient.name} ${updated.patient.lastName}` } },
      ...diff,
    });
    logger.info({ reminderId: id, userId, fields: Object.keys(dto) }, 'Reminder updated');
    return updated;
  },

  async cancel(id: string, userId: string): Promise<Reminder> {
    const reminder = await reminderRepository.findById(id, userId);
    if (reminder.status !== ReminderStatus.PENDING) {
      throw new ReminderNotCancellableError(reminder.status);
    }
    if (config.scheduler.enabled) {
      await reminderJobManager.cancel(id);
    }
    const cancelled = await reminderRepository.cancel(id, userId);
    await logAudit({
      entityType: EntityType.REMINDER,
      entityId: id,
      userId,
      actionType: ActionType.UPDATE,
      message: { key: 'reminderCancelled', params: { patient: `${cancelled.patient.name} ${cancelled.patient.lastName}` } },
      affectedFields: [ 'status' ],
      fieldsBefore: { status: reminder.status },
      fieldsAfter: { status: ReminderStatus.CANCELLED },
    });
    logger.info({ reminderId: id, userId }, 'Reminder cancelled');
    return cancelled;
  },

  async softDelete(id: string, userId: string): Promise<Reminder> {
    const reminder = await reminderRepository.findById(id, userId);
    if (reminder.status === ReminderStatus.PENDING && config.scheduler.enabled) {
      await reminderJobManager.cancel(id);
    }
    const deleted = await reminderRepository.delete(id, userId);
    await logAudit({
      entityType: EntityType.REMINDER,
      entityId: id,
      userId,
      actionType: ActionType.DELETE,
      message: { key: 'reminderDeleted', params: { patient: `${deleted.patient.name} ${deleted.patient.lastName}` } },
      affectedFields: [ 'isDeleted' ],
      fieldsBefore: { isDeleted: false },
      fieldsAfter: { isDeleted: true },
    });
    logger.info({ reminderId: id, userId }, 'Reminder deleted');
    return deleted;
  },

  async restore(id: string, userId: string): Promise<Reminder> {
    const restored = await reminderRepository.restore(id, userId);

    if (config.scheduler.enabled && restored.status === ReminderStatus.PENDING && new Date(restored.sendAt) > new Date()) {
      const hasJob = await reminderJobManager.hasQueuedJob(restored.id);
      if (!hasJob) {
        await reminderJobManager.enqueue(restored.id, new Date(restored.sendAt));
      }
    }

    await logAudit({
      entityType: EntityType.REMINDER,
      entityId: id,
      userId,
      actionType: ActionType.RESTORE,
      message: { key: 'reminderRestored', params: { patient: `${restored.patient.name} ${restored.patient.lastName}` } },
      affectedFields: [ 'isDeleted' ],
      fieldsBefore: { isDeleted: true },
      fieldsAfter: { isDeleted: false },
    });

    logger.info({ reminderId: id, userId }, 'Reminder restored');
    return restored;
  },

  async retry(id: string, userId: string): Promise<Reminder> {
    const reminder = await reminderRepository.findById(id, userId);

    if (reminder.status !== ReminderStatus.FAILED) {
      throw new ReminderNotRetryableError(id, `status is "${reminder.status}", must be FAILED`);
    }

    if (reminder.isDeleted) {
      throw new ReminderNotRetryableError(id, 'reminder is deleted');
    }

    if (reminder.retryCount >= MAX_RETRIES) {
      throw new ReminderNotRetryableError(id, 'max retries exceeded');
    }

    if (reminder.appointmentId) {
      const appointment = await prisma.appointment.findUnique({
        where: { id: reminder.appointmentId },
        select: { startAt: true },
      });
      if (appointment && new Date(appointment.startAt) <= new Date()) {
        throw new ReminderNotRetryableError(id, 'linked appointment already passed');
      }
    }

    const now = new Date();
    const sendAt = new Date(reminder.sendAt) > now ? new Date(reminder.sendAt) : now;

    const retried = await reminderRepository.retry(id, sendAt);

    await logAudit({
      entityType: EntityType.REMINDER,
      entityId: id,
      userId,
      actionType: ActionType.UPDATE,
      message: { key: 'reminderRetried', params: { attempt: retried.retryCount } },
      affectedFields: [ 'status', 'retryCount' ],
      fieldsBefore: { status: ReminderStatus.FAILED, retryCount: reminder.retryCount },
      fieldsAfter: { status: ReminderStatus.PENDING, retryCount: retried.retryCount },
    });

    if (config.scheduler.enabled) {
      if (sendAt > now) {
        await reminderJobManager.enqueue(id, sendAt);
      } else {
        await reminderJobManager.enqueueImmediate(id);
      }
    }

    logger.info({ reminderId: id, userId, retryCount: retried.retryCount }, 'Reminder retried');
    return retried;
  },
};
