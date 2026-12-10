import { AppointmentStatus } from '../../generated/prisma/client.ts';
import { appointmentRepository } from './appointment.repository.js';
import { ACTIVE_STATUSES, ALLOWED_STATUS_TRANSITIONS, PAYABLE_STATUSES } from './appointment-status.js';
import { AppointmentStatusTransitionError, PastAppointmentLockedError } from './appointment.errors.js';
import type { CreateAppointmentDto, UpdateAppointmentDto, ListAppointmentsQuery, AppointmentStatsQuery } from './appointment.schemas.ts';
import { prisma, type TransactionClient } from '../utils/prisma/prisma-client.ts';
import { withProviderLock } from '../utils/prisma/provider-lock.ts';
import { logger } from '../utils/api/logger.ts';
import type { AppointmentWithRelations, AppointmentStats } from './appointment.types.ts';
import type { Paginated } from '../utils/api/pagination.ts';
import { logAudit } from '../audit-log/audit-log.utils.ts';
import { EntityType, ActionType } from '../../generated/prisma/enums.ts';
import { checkBlockedTimeConflict, checkConflict, validatePatient } from './appointment-checks.js';
import { cancelLinkedReminder, withCancelledReminder } from './appointment-linked-reminder.js';
import { createWithin, updateWithin } from './appointment-write.service.js';

export const appointmentService = {
  async findById(id: string, userId: string): Promise<AppointmentWithRelations> {
    return appointmentRepository.findByIdWithRelations(id, userId);
  },

  async findMany(
    query: ListAppointmentsQuery,
    userId: string,
    timezone?: string,
  ): Promise<Paginated<AppointmentWithRelations>> {
    return appointmentRepository.findMany(query, userId, timezone);
  },

  async getStats(
    query: AppointmentStatsQuery,
    userId: string,
    timezone?: string,
  ): Promise<AppointmentStats> {
    return appointmentRepository.getStats(query, userId, timezone);
  },

  async create(dto: CreateAppointmentDto, userId: string): Promise<AppointmentWithRelations> {
    return prisma.$transaction((tx: TransactionClient) => createWithin(tx, dto, userId), { timeout: 10000 });
  },

  async update(id: string, dto: UpdateAppointmentDto, userId: string): Promise<AppointmentWithRelations> {
    const afterCommit: (() => Promise<void>)[] = [];
    const updated = await prisma.$transaction(
      (tx: TransactionClient) => updateWithin(tx, id, dto, userId, { afterCommit }),
      { timeout: 10000 },
    );
    for (const run of afterCommit) await run();
    return updated;
  },

  async setStatus(id: string, userId: string, status: AppointmentStatus): Promise<AppointmentWithRelations> {
    return prisma.$transaction(async (tx: TransactionClient) => {
      await withProviderLock(tx, userId);
      const appt = await appointmentRepository.findById(id, userId, false, tx);
      if (!ALLOWED_STATUS_TRANSITIONS[ appt.status ].includes(status)) {
        throw new AppointmentStatusTransitionError(appt.status, `change status to ${status}`);
      }
      const isPast = appt.endAt.getTime() <= Date.now();
      if (isPast && (status === AppointmentStatus.SCHEDULED || status === AppointmentStatus.CONFIRMED)) {
        throw new PastAppointmentLockedError(id);
      }
      if (ACTIVE_STATUSES.has(status) && !ACTIVE_STATUSES.has(appt.status)) {
        await validatePatient(tx, appt.patientId, userId);
        await checkConflict(tx, userId, appt.startAt, appt.endAt, id);
        await checkBlockedTimeConflict(tx, userId, appt.startAt, appt.endAt);
      }
      const updated = await appointmentRepository.update(id, { status }, userId, tx);
      const cancelledReminderId = status === AppointmentStatus.CANCELLED && appt.status !== AppointmentStatus.CANCELLED
        ? await cancelLinkedReminder(tx, id, userId)
        : null;
      await logAudit({
        entityType: EntityType.APPOINTMENT,
        entityId: id,
        userId,
        actionType: ActionType.UPDATE,
        message: { key: 'appointmentStatusChanged', params: { patient: `${updated.patient.name} ${updated.patient.lastName}`, from: appt.status, to: status } },
        affectedFields: [ 'status' ],
        fieldsBefore: { status: appt.status },
        fieldsAfter: { status },
        tx,
        required: true,
      });
      logger.info({ appointmentId: id, previousStatus: appt.status, newStatus: status }, 'Appointment status changed');
      return withCancelledReminder(updated, cancelledReminderId);
    }, { timeout: 10000 });
  },

  async markPaid(id: string, userId: string): Promise<AppointmentWithRelations> {
    return prisma.$transaction(async (tx: TransactionClient) => {
      const appt = await appointmentRepository.findById(id, userId, false, tx);
      if (appt.paid) {
        throw new AppointmentStatusTransitionError(appt.status, 'mark as paid (already paid)');
      }
      if (!PAYABLE_STATUSES.has(appt.status)) {
        throw new AppointmentStatusTransitionError(appt.status, 'mark as paid');
      }

      const updated = await appointmentRepository.update(id, { paid: true }, userId, tx);
      await logAudit({
        entityType: EntityType.APPOINTMENT,
        entityId: id,
        userId,
        actionType: ActionType.UPDATE,
        message: { key: 'appointmentPaid', params: { patient: `${updated.patient.name} ${updated.patient.lastName}` } },
        affectedFields: [ 'paid' ],
        fieldsBefore: { paid: false },
        fieldsAfter: { paid: true },
        tx,
        required: true,
      });
      return updated;
    }, { timeout: 10000 });
  },

  async delete(id: string, userId: string): Promise<{ id: string }> {
    return prisma.$transaction(async (tx: TransactionClient) => {
      const deleted = await appointmentRepository.delete(id, userId, tx);
      await logAudit({
        entityType: EntityType.APPOINTMENT,
        entityId: id,
        userId,
        actionType: ActionType.DELETE,
        message: { key: 'appointmentDeleted', params: { patient: `${deleted.patient.name} ${deleted.patient.lastName}` } },
        affectedFields: [ 'isDeleted' ],
        fieldsBefore: { isDeleted: false },
        fieldsAfter: { isDeleted: true },
        tx,
        required: true,
      });
      logger.info({ appointmentId: id, userId }, 'Appointment deleted');
      return { id };
    }, { timeout: 10000 });
  },

  async restore(id: string, userId: string): Promise<AppointmentWithRelations> {
    return prisma.$transaction(async (tx: TransactionClient) => {
      await withProviderLock(tx, userId);
      const appt = await appointmentRepository.findById(id, userId, true, tx);
      if (ACTIVE_STATUSES.has(appt.status)) {
        await validatePatient(tx, appt.patientId, userId);
        await checkConflict(tx, userId, appt.startAt, appt.endAt, id);
        await checkBlockedTimeConflict(tx, userId, appt.startAt, appt.endAt);
      }
      const restored = await appointmentRepository.restore(id, userId, tx);
      await logAudit({
        entityType: EntityType.APPOINTMENT,
        entityId: id,
        userId,
        actionType: ActionType.RESTORE,
        message: { key: 'appointmentRestored', params: { patient: `${restored.patient.name} ${restored.patient.lastName}` } },
        affectedFields: [ 'isDeleted' ],
        fieldsBefore: { isDeleted: true },
        fieldsAfter: { isDeleted: false },
        tx,
        required: true,
      });
      logger.info({ appointmentId: id, userId }, 'Appointment restored');
      return restored;
    }, { timeout: 10000 });
  },
};
