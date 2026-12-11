import { Channel, ReminderMode, ReminderStatus, type Reminder } from '../../generated/prisma/client.ts';
import { fromPrisma } from 'pg-boss';
import type { CreateAppointmentDto, UpdateAppointmentDto } from './appointment.schemas.ts';
import type { AppointmentWithRelations } from './appointment.types.ts';
import type { TransactionClient } from '../utils/prisma/prisma-client.ts';
import { logger } from '../utils/api/logger.ts';
import { logAudit, computeDiff } from '../audit-log/audit-log.utils.ts';
import { EntityType, ActionType } from '../../generated/prisma/enums.ts';
import { getBoss } from '../scheduler/pg-boss.js';
import { config } from '../utils/config/config.ts';
import { renderAppointmentReminder } from './appointment-reminder.renderer.ts';
import { messages } from '../i18n/messages.ts';

const REMINDER_QUEUE = 'send-reminder';
// FAILED stays renderable because a retry sends the stored text; SENT and QUEUED already left.
const RENDERABLE_STATUSES: ReminderStatus[] = [ ReminderStatus.PENDING, ReminderStatus.FAILED ];

export async function renderLinkedReminder(
  appointment: AppointmentWithRelations,
  tx: TransactionClient,
): Promise<AppointmentWithRelations> {
  if (!appointment.reminder || !RENDERABLE_STATUSES.includes(appointment.reminder.status)) return appointment;
  const user = await tx.user.findUniqueOrThrow({
    where: { id: appointment.userId },
    select: { displayName: true, firstName: true, lastName: true, timezone: true, language: true },
  });
  const doctorName = user.displayName
    ?? ([user.firstName, user.lastName].filter(Boolean).join(' ') || messages(user.language).reminder.providerFallback);
  const payload = renderAppointmentReminder(appointment, doctorName, appointment.patientTimezone ?? user.timezone, user.language);
  if (!payload) return appointment;
  const { count } = await tx.reminder.updateMany({
    where: { id: appointment.reminder.id, status: { in: RENDERABLE_STATUSES } },
    data: payload,
  });
  if (!count) return appointment;
  return { ...appointment, reminder: { ...appointment.reminder, ...payload } };
}

export async function createLinkedReminder(
  dto: CreateAppointmentDto['reminder'] & { sendMode: ReminderMode; channel: Channel; to: string },
  patientId: string,
  userId: string,
  patientName: string,
  via: 'create' | 'update' | 'reschedule',
  tx: TransactionClient,
): Promise<Reminder> {
  const createdReminder = await tx.reminder.create({
    data: {
      channel: dto.channel,
      to: dto.to,
      sendMode: dto.sendMode,
      contentSid: dto.contentSid || null,
      ...(dto.contentVariables && { contentVariables: dto.contentVariables }),
      sendAt: dto.sendAt ? new Date(dto.sendAt) : new Date(),
      status: dto.status ?? ReminderStatus.PENDING,
      body: dto.body || null,
      patientId,
      userId,
    },
  });

  await logAudit({
    entityType: EntityType.REMINDER,
    entityId: createdReminder.id,
    userId,
    actionType: ActionType.CREATE,
    message: { key: 'reminderCreatedWith', params: { patient: patientName, via } },
    affectedFields: [ 'channel', 'to', 'sendMode', 'contentSid', 'contentVariables', 'sendAt', 'status', 'body', 'patientId' ],
    fieldsAfter: {
      channel: createdReminder.channel,
      sendMode: createdReminder.sendMode,
      sendAt: createdReminder.sendAt,
      to: createdReminder.to,
      contentSid: createdReminder.contentSid,
      contentVariables: createdReminder.contentVariables,
      body: createdReminder.body,
      patientId: createdReminder.patientId,
      status: createdReminder.status,
    },
    tx,
    required: true,
  });

  logger.info({ reminderId: createdReminder.id }, 'Reminder created');
  return createdReminder;
}

export async function linkReminderToAppointment(
  tx: TransactionClient,
  reminderId: string,
  appointmentId: string,
  userId: string,
  patientName: string,
): Promise<void> {
  await tx.reminder.update({
    where: { id: reminderId },
    data: { appointmentId },
  });
  await logAudit({
    entityType: EntityType.REMINDER,
    entityId: reminderId,
    userId,
    actionType: ActionType.UPDATE,
    message: { key: 'reminderLinked', params: { patient: patientName } },
    affectedFields: [ 'appointmentId' ],
    fieldsBefore: { appointmentId: null },
    fieldsAfter: { appointmentId },
    tx,
    required: true,
  });
}

function reminderTimingChanged(next: NonNullable<UpdateAppointmentDto['reminder']>, current: Pick<Reminder, 'sendMode' | 'channel' | 'sendAt'>): boolean {
  if (next.sendMode && next.sendMode !== current.sendMode) return true;
  if (next.channel && next.channel !== current.channel) return true;
  const mode = next.sendMode ?? current.sendMode;
  return mode === ReminderMode.SCHEDULED && !!next.sendAt && new Date(next.sendAt).getTime() !== current.sendAt.getTime();
}

export async function handleReminderUpdate(
  dto: UpdateAppointmentDto,
  existing: AppointmentWithRelations,
  userId: string,
  tx: TransactionClient,
  replaceSettledReminder = false,
): Promise<{ reminderId?: string | null | undefined; reminder?: Reminder | null; rescheduled?: Reminder }> {
  const settled = !!existing.reminder && existing.reminder.status !== ReminderStatus.PENDING;
  if (settled && dto.reminder && !replaceSettledReminder && !reminderTimingChanged(dto.reminder, existing.reminder!)) {
    return {};
  }
  if (settled && dto.reminder && existing.reminder) {
    await tx.reminder.update({ where: { id: existing.reminder.id }, data: { appointmentId: null } });
    await logAudit({
      entityType: EntityType.REMINDER,
      entityId: existing.reminder.id,
      userId,
      actionType: ActionType.UPDATE,
      message: { key: 'reminderUnlinkedRescheduled' },
      affectedFields: [ 'appointmentId' ],
      fieldsBefore: { appointmentId: existing.id },
      fieldsAfter: { appointmentId: null },
      tx,
      required: true,
    });
    logger.info({ reminderId: existing.reminder.id, status: existing.reminder.status }, 'Settled reminder unlinked for a new one');
    const createdReminder = await createLinkedReminder(
      dto.reminder,
      existing.patientId,
      userId,
      `${existing.patient.name} ${existing.patient.lastName}`,
      'reschedule',
      tx,
    );
    return { reminderId: createdReminder.id, reminder: createdReminder };
  }

  if (dto.reminder === null && existing.reminder) {
    if (existing.reminder.status === ReminderStatus.PENDING) {
      await tx.reminder.update({
        where: { id: existing.reminder.id },
        data: { status: ReminderStatus.CANCELLED },
      });

      await logAudit({
        entityType: EntityType.REMINDER,
        entityId: existing.reminder.id,
        userId,
        actionType: ActionType.UPDATE,
        message: { key: 'reminderCancelledWithAppointment', params: { patient: `${existing.patient.name} ${existing.patient.lastName}` } },
        affectedFields: [ 'status' ],
        fieldsBefore: { status: existing.reminder.status },
        fieldsAfter: { status: ReminderStatus.CANCELLED },
        tx,
        required: true,
      });

      logger.info({ reminderId: existing.reminder.id }, 'Reminder cancelled');
    } else {
      logger.info({ reminderId: existing.reminder.id, status: existing.reminder.status }, 'Reminder unlinked (non-PENDING)');
    }
    return { reminderId: null };
  }

  if (dto.reminder && !existing.reminder) {
    const createdReminder = await createLinkedReminder(
      dto.reminder,
      existing.patientId,
      userId,
      `${existing.patient.name} ${existing.patient.lastName}`,
      'update',
      tx,
    );
    return { reminderId: createdReminder.id, reminder: createdReminder };
  }

  if (dto.reminder && existing.reminder) {
    const updatedReminder = await tx.reminder.update({
      where: { id: existing.reminder.id },
      data: {
        ...(dto.reminder.channel && { channel: dto.reminder.channel }),
        ...(dto.reminder.to && { to: dto.reminder.to }),
        ...(dto.reminder.sendMode && { sendMode: dto.reminder.sendMode }),
        ...(dto.reminder.contentSid !== undefined && { contentSid: dto.reminder.contentSid }),
        ...(dto.reminder.contentVariables && { contentVariables: dto.reminder.contentVariables }),
        ...(dto.reminder.sendAt && { sendAt: new Date(dto.reminder.sendAt) }),
        ...(dto.reminder.status && { status: dto.reminder.status }),
        ...(dto.reminder.body !== undefined && { body: dto.reminder.body }),
      },
    });

    const diff = computeDiff(reminderAuditView(existing.reminder) ?? {}, reminderAuditView(updatedReminder) ?? {}, [ ...REMINDER_AUDIT_FIELDS ]);
    if (diff.affectedFields.length > 0) {
      await logAudit({
        entityType: EntityType.REMINDER,
        entityId: existing.reminder.id,
        userId,
        actionType: ActionType.UPDATE,
        message: { key: 'reminderUpdatedWithAppointment', params: { patient: `${existing.patient.name} ${existing.patient.lastName}` } },
        ...diff,
        tx,
        required: true,
      });
    }

    logger.info({ reminderId: existing.reminder.id }, 'Reminder updated');

    const timingChanged = updatedReminder.sendAt.getTime() !== existing.reminder.sendAt.getTime()
      || updatedReminder.sendMode !== existing.reminder.sendMode;
    if (timingChanged && updatedReminder.status === ReminderStatus.PENDING) return { rescheduled: updatedReminder };
  }

  return {};
}

export async function enqueueLinkedReminder(reminder: Pick<Reminder, 'id' | 'sendMode' | 'sendAt'>, tx: TransactionClient): Promise<void> {
  if (!config.scheduler.enabled) return;
  await getBoss().send(REMINDER_QUEUE, { reminderId: reminder.id }, {
    db: fromPrisma(tx),
    ...(reminder.sendMode === ReminderMode.SCHEDULED && { startAfter: reminder.sendAt }),
  });
}

/**
 * Cancels the appointment's linked reminder when it is still PENDING, on `tx`, so a cancelled appointment
 * never sends one. Every cancel path calls it. Returns the cancelled reminder id, or null.
 */
export async function cancelLinkedReminder(tx: TransactionClient, appointmentId: string, userId: string): Promise<string | null> {
  const reminder = await tx.reminder.findFirst({
    where: { appointmentId, userId, status: ReminderStatus.PENDING, isDeleted: false },
    select: { id: true },
  });
  if (!reminder) return null;
  await tx.reminder.update({ where: { id: reminder.id }, data: { status: ReminderStatus.CANCELLED } });
  await logAudit({
    entityType: EntityType.REMINDER,
    entityId: reminder.id,
    userId,
    actionType: ActionType.UPDATE,
    message: { key: 'reminderCancelledAppointmentCancelled' },
    affectedFields: [ 'status' ],
    fieldsBefore: { status: ReminderStatus.PENDING },
    fieldsAfter: { status: ReminderStatus.CANCELLED },
    tx,
    required: true,
  });
  logger.info({ reminderId: reminder.id, appointmentId }, 'Linked reminder cancelled with its appointment');
  return reminder.id;
}

export function withCancelledReminder(appointment: AppointmentWithRelations, cancelledReminderId: string | null): AppointmentWithRelations {
  if (!cancelledReminderId || appointment.reminder?.id !== cancelledReminderId) return appointment;
  return { ...appointment, reminder: { ...appointment.reminder, status: ReminderStatus.CANCELLED } };
}

const REMINDER_AUDIT_FIELDS = [ 'channel', 'status', 'sendMode', 'sendAt' ] as const;

type LinkedReminder = Pick<Reminder, typeof REMINDER_AUDIT_FIELDS[number]> | null;
type AuditDiff = ReturnType<typeof computeDiff>;

function reminderAuditView(reminder: LinkedReminder): Record<string, unknown> | null {
  if (!reminder) return null;
  return Object.fromEntries(REMINDER_AUDIT_FIELDS.map((field) => [ field, reminder[field] ]));
}

function linkedReminderDiff(before: LinkedReminder, after: LinkedReminder): { before: unknown; after: unknown } | null {
  const beforeView = reminderAuditView(before);
  const afterView = reminderAuditView(after);
  if (!beforeView || !afterView) return beforeView === afterView ? null : { before: beforeView, after: afterView };
  const changed = computeDiff(beforeView, afterView, [ ...REMINDER_AUDIT_FIELDS ]);
  return changed.affectedFields.length > 0 ? { before: changed.fieldsBefore, after: changed.fieldsAfter } : null;
}

/** Adds the linked reminder's before/after (channel, status, mode, time) to an appointment's audit diff. */
export function withReminderDiff(diff: AuditDiff, before: LinkedReminder, after: LinkedReminder): AuditDiff {
  const reminder = linkedReminderDiff(before, after);
  if (!reminder) return diff;
  return {
    affectedFields: [ ...diff.affectedFields, 'reminder' ],
    fieldsBefore: { ...diff.fieldsBefore, reminder: reminder.before },
    fieldsAfter: { ...diff.fieldsAfter, reminder: reminder.after },
  };
}
