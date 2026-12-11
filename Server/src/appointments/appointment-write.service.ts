import { AppointmentStatus, MeetingStatus, RecordSource, ReminderStatus, type Reminder } from '../../generated/prisma/client.ts';
import { appointmentRepository, type CreateAppointmentOptions, type UpdateAppointmentOptions } from './appointment.repository.js';
import { ACTIVE_STATUSES, ALLOWED_STATUS_TRANSITIONS } from './appointment-status.js';
import { AppointmentStatusTransitionError, AppointmentInvalidTimeRangeError, PastAppointmentLockedError } from './appointment.errors.js';
import type { CreateAppointmentDto, UpdateAppointmentDto } from './appointment.schemas.ts';
import { appointmentMeetingService } from './appointment-meeting.service.ts';
import type { TransactionClient } from '../utils/prisma/prisma-client.ts';
import { withProviderLock } from '../utils/prisma/provider-lock.ts';
import { logger } from '../utils/api/logger.ts';
import type { AppointmentWithRelations } from './appointment.types.ts';
import { logAudit, computeDiff } from '../audit-log/audit-log.utils.ts';
import { EntityType, ActionType } from '../../generated/prisma/enums.ts';
import { deliverPortalNotificationsNow, enqueuePortalNotifications, type PortalEvent } from '../portal/portal-booking-notifications.js';
import {
  checkBlockedTimeConflict,
  checkConflict,
  validateLocation,
  validatePatient,
  validateReminder,
  validateType,
} from './appointment-checks.js';
import {
  cancelLinkedReminder,
  createLinkedReminder,
  enqueueLinkedReminder,
  handleReminderUpdate,
  linkReminderToAppointment,
  renderLinkedReminder,
  withCancelledReminder,
  withReminderDiff,
} from './appointment-linked-reminder.js';

/**
 * Creates an appointment on the caller's transaction, provider lock first. `appointmentService.create`
 * wraps it; portal booking and approval compose it with their own checks.
 */
export async function createWithin(
  tx: TransactionClient,
  dto: CreateAppointmentDto,
  userId: string,
  opts: CreateAppointmentOptions = {},
): Promise<AppointmentWithRelations> {
  await withProviderLock(tx, userId);

  const existingReminder = await validateReminder(tx, dto.reminderId, userId, dto.patientId);
  const patient = await validatePatient(tx, dto.patientId, userId);
  const location = await validateLocation(tx, dto.locationId, userId);
  await validateType(tx, dto.typeId, userId);

  await checkConflict(tx, userId, dto.startAt, dto.endAt, undefined, opts.excludeRequestId);
  await checkBlockedTimeConflict(tx, userId, dto.startAt, dto.endAt);

  const meeting = appointmentMeetingService.resolveMeeting({
    location,
    existingUrl: null,
    desiredUrl: dto.meetingUrl,
    ...(opts.meetingPending && { pending: opts.meetingPending }),
    appointmentId: 'new',
  });
  const meetingUrl = meeting.meetingUrl;
  const patientName = `${patient.name} ${patient.lastName}`;

  let createdReminder: Reminder | null = null;
  if (dto.reminder) {
    createdReminder = await createLinkedReminder(dto.reminder, dto.patientId, userId, patientName, 'create', tx);
    await enqueueLinkedReminder(createdReminder, tx);
  }

  const reminderId = createdReminder?.id ?? existingReminder?.id ?? dto.reminderId ?? null;

  const created = await appointmentRepository.create(
    { ...dto, meetingUrl: meetingUrl ?? null, reminderId: reminderId ?? undefined },
    userId,
    tx,
    { ...opts, meetingStatus: meeting.meetingStatus },
  );

  await logAudit({
    entityType: EntityType.APPOINTMENT,
    entityId: created.id,
    userId,
    actionType: ActionType.CREATE,
    message: { key: 'appointmentCreated', params: { patient: patientName } },
    affectedFields: Object.keys(dto),
    fieldsAfter: {
      patientId: created.patientId,
      startAt: created.startAt,
      endAt: created.endAt,
      typeId: created.typeId,
      locationId: created.locationId,
      price: created.price,
      paid: created.paid ?? false,
      notes: created.notes ?? null,
      reminderId: reminderId ?? null,
      meetingUrl: meetingUrl ?? null,
      meetingStatus: created.meetingStatus,
      status: created.status ?? AppointmentStatus.SCHEDULED,
    },
    tx,
    required: true,
  });

  const linkedReminder = createdReminder ?? existingReminder;
  if (linkedReminder) {
    await linkReminderToAppointment(tx, linkedReminder.id, created.id, userId, patientName);
  }

  logger.info({ appointmentId: created.id, patientId: patient.id, userId, startAt: created.startAt }, 'Appointment created');

  return renderLinkedReminder(created, tx);
}

/**
 * Updates an appointment on the caller's transaction (the provider lock is taken first, and is idempotent
 * within a transaction). `update` wraps it; the portal reschedule composes it with its own slot check.
 */
export async function updateWithin(
  tx: TransactionClient,
  id: string,
  dto: UpdateAppointmentDto,
  userId: string,
  opts: UpdateAppointmentOptions = {},
): Promise<AppointmentWithRelations> {
  await withProviderLock(tx, userId);
  const existing = await appointmentRepository.findByIdWithRelations(id, userId, tx);

  const newStatus = dto.status ?? existing.status;
  if (dto.status !== undefined && !ALLOWED_STATUS_TRANSITIONS[ existing.status ].includes(dto.status)) {
    throw new AppointmentStatusTransitionError(existing.status, `change status to ${dto.status}`);
  }
  const willBeActive = ACTIVE_STATUSES.has(newStatus);
  const becomesActive = willBeActive && !ACTIVE_STATUSES.has(existing.status);
  const timeChanged = dto.startAt !== undefined || dto.endAt !== undefined;
  const statusChanged = dto.status !== undefined && dto.status !== existing.status;
  const newStart = dto.startAt ?? existing.startAt;
  const newEnd = dto.endAt ?? existing.endAt;
  if (timeChanged && new Date(newEnd).getTime() <= new Date(newStart).getTime()) {
    throw new AppointmentInvalidTimeRangeError();
  }
  if (willBeActive && (timeChanged || statusChanged) && new Date(newEnd).getTime() <= Date.now()) {
    throw new PastAppointmentLockedError(id);
  }
  if (willBeActive && (timeChanged || becomesActive)) {
    await validatePatient(tx, existing.patientId, userId);
    await checkConflict(tx, userId, newStart, newEnd, id);
    await checkBlockedTimeConflict(tx, userId, newStart, newEnd);
  }

  const location = dto.locationId ? await validateLocation(tx, dto.locationId, userId) : undefined;
  if (dto.typeId) await validateType(tx, dto.typeId, userId);
  const selectedReminder = dto.reminderId !== undefined
    ? await validateReminder(tx, dto.reminderId, userId, existing.patientId, id)
    : null;
  const effectiveLocation = location ?? existing.appointmentLocation;
  const meeting = appointmentMeetingService.resolveMeeting({
    location: effectiveLocation,
    previousLocation: existing.appointmentLocation,
    existingUrl: existing.meetingUrl,
    existingStatus: existing.meetingStatus,
    desiredUrl: dto.meetingUrl,
    appointmentId: id,
  });
  const meetingUrl = meeting.meetingUrl;
  const meetingStatusChanged = meeting.meetingStatus !== existing.meetingStatus;

  const hasReminderChange = dto.reminder !== undefined || dto.reminderId !== undefined;
  let effectiveReminderId: string | null | undefined;
  let createdReminder: Reminder | null = null;

  if (dto.reminderId !== undefined) {
    effectiveReminderId = dto.reminderId;
    if (existing.reminder && existing.reminder.id !== dto.reminderId) {
      await detachLinkedReminder(tx, existing, userId, dto.reminderId !== null);
    }
  } else if (hasReminderChange) {
    const reminderResult = await handleReminderUpdate(dto, existing, userId, tx, opts.replaceSettledReminder);
    effectiveReminderId = reminderResult.reminderId;
    createdReminder = reminderResult.reminder ?? null;
    const toEnqueue = createdReminder ?? reminderResult.rescheduled;
    if (toEnqueue) await enqueueLinkedReminder(toEnqueue, tx);
  }

  const updated = await appointmentRepository.update(id, {
    ...dto,
    ...(effectiveReminderId !== undefined && { reminderId: effectiveReminderId }),
    ...(meetingUrl !== existing.meetingUrl && meetingUrl !== undefined && { meetingUrl }),
  }, userId, tx, {
    ...(opts.patientTimezone && { patientTimezone: opts.patientTimezone }),
    ...(meetingStatusChanged && { meetingStatus: meeting.meetingStatus }),
  });
  const patientName = `${updated.patient.name} ${updated.patient.lastName}`;

  const diffFields = [ ...Object.keys(dto), ...(meetingStatusChanged ? [ 'meetingStatus' ] : []) ];
  const fieldDiff = computeDiff(
    existing as unknown as Record<string, unknown>,
    updated as unknown as Record<string, unknown>,
    diffFields.filter((field) => field !== 'reminder'),
  );
  const diff = diffFields.includes('reminder') ? withReminderDiff(fieldDiff, existing.reminder, updated.reminder) : fieldDiff;
  await logAudit({
    entityType: EntityType.APPOINTMENT,
    entityId: id,
    userId,
    actionType: ActionType.UPDATE,
    message: { key: 'appointmentUpdated', params: { patient: patientName } },
    ...diff,
    tx,
    required: true,
  });

  const newlyLinkedReminder = createdReminder ?? selectedReminder;
  if (newlyLinkedReminder && newlyLinkedReminder.id !== existing.reminder?.id) {
    await linkReminderToAppointment(tx, newlyLinkedReminder.id, id, userId, patientName);
  }

  const cancelledReminderId = statusChanged && newStatus === AppointmentStatus.CANCELLED
    ? await cancelLinkedReminder(tx, id, userId)
    : null;
  await onMeetingLinkSet(tx, existing, updated, opts.afterCommit);
  return renderLinkedReminder(withCancelledReminder(updated, cancelledReminderId), tx);
}

async function detachLinkedReminder(tx: TransactionClient, existing: AppointmentWithRelations, userId: string, replaced: boolean): Promise<void> {
  const reminder = existing.reminder!;
  const cancel = reminder.status === ReminderStatus.PENDING;
  await tx.reminder.update({
    where: { id: reminder.id },
    data: { appointmentId: null, ...(cancel && { status: ReminderStatus.CANCELLED }) },
  });
  await logAudit({
    entityType: EntityType.REMINDER,
    entityId: reminder.id,
    userId,
    actionType: ActionType.UPDATE,
    message: cancel
      ? { key: 'reminderCancelledWithAppointment', params: { patient: `${existing.patient.name} ${existing.patient.lastName}` } }
      : { key: replaced ? 'reminderUnlinkedReplaced' : 'reminderUnlinked' },
    affectedFields: cancel ? [ 'status', 'appointmentId' ] : [ 'appointmentId' ],
    fieldsBefore: { appointmentId: existing.id, ...(cancel && { status: reminder.status }) },
    fieldsAfter: { appointmentId: null, ...(cancel && { status: ReminderStatus.CANCELLED }) },
    tx,
    required: true,
  });
}

type MeetingState = Pick<AppointmentWithRelations, 'meetingUrl' | 'meetingStatus'>;

async function onMeetingLinkSet(
  tx: TransactionClient,
  before: MeetingState,
  after: AppointmentWithRelations,
  afterCommit?: (() => Promise<void>)[],
): Promise<void> {
  const linkSet = after.source === RecordSource.PORTAL
    && after.meetingStatus === MeetingStatus.READY
    && !!after.meetingUrl
    && after.meetingUrl !== before.meetingUrl
    && before.meetingStatus !== MeetingStatus.NOT_REQUIRED
    && ACTIVE_STATUSES.has(after.status)
    && !after.isDeleted
    && after.startAt.getTime() > Date.now();
  if (!linkSet) return;
  const event: PortalEvent = before.meetingStatus === MeetingStatus.PENDING ? 'meeting-ready' : 'meeting-link';
  await enqueuePortalNotifications(event, after.id, tx);
  afterCommit?.push(() => deliverPortalNotificationsNow(event, after.id));
}
