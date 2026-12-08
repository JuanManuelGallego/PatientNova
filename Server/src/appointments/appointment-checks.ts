import type { AppointmentLocation, AppointmentType, Patient, Reminder } from '../../generated/prisma/client.ts';
import { ACTIVE_STATUSES } from './appointment-status.js';
import {
  AppointmentBlockedTimeConflictError,
  AppointmentConflictError,
  AppointmentHoldConflictError,
  AppointmentPatientNotFoundError,
  AppointmentReminderNotFoundError,
} from './appointment.errors.js';
import { LocationNotFoundError } from '../utils/errors/errors.js';
import { AppointmentTypeNotFoundError } from '../appointment-types/appointment-type.errors.js';
import { bookingRequestRepository } from '../booking-requests/booking-request.repository.js';
import { blockedTimeRepository } from '../blocked-time/blocked-time.repository.ts';
import type { TransactionClient } from '../utils/prisma/prisma-client.ts';

export async function validatePatient(tx: TransactionClient, patientId: string, userId: string): Promise<Patient> {
  const patient = await tx.patient.findFirst({ where: { id: patientId, userId, isDeleted: false } });
  if (!patient) throw new AppointmentPatientNotFoundError(patientId);
  return patient;
}

export async function validateLocation(tx: TransactionClient, locationId: string, userId: string): Promise<AppointmentLocation> {
  const location = await tx.appointmentLocation.findFirst({ where: { id: locationId, userId, isDeleted: false } });
  if (!location) throw new LocationNotFoundError(locationId);
  return location as AppointmentLocation;
}

export async function validateType(tx: TransactionClient, typeId: string, userId: string): Promise<AppointmentType> {
  const type = await tx.appointmentType.findFirst({ where: { id: typeId, userId, isDeleted: false } });
  if (!type) throw new AppointmentTypeNotFoundError(typeId);
  return type;
}

export async function validateReminder(
  tx: TransactionClient,
  reminderId: string | null | undefined,
  userId: string,
  patientId: string,
  appointmentId?: string,
): Promise<Reminder | null> {
  if (reminderId) {
    const reminder = await tx.reminder.findFirst({
      where: { id: reminderId, userId, patientId, isDeleted: false },
    });
    if (!reminder) throw new AppointmentReminderNotFoundError(reminderId);
    if (reminder.appointmentId && reminder.appointmentId !== appointmentId) {
      throw new AppointmentReminderNotFoundError(reminderId);
    }
    return reminder;
  }
  return null;
}

export async function checkConflict(
  tx: TransactionClient,
  userId: string,
  startAt: string | Date,
  endAt: string | Date,
  excludeId?: string,
  excludeRequestId?: string,
): Promise<void> {
  const conflict = await tx.appointment.findFirst({
    where: {
      userId,
      isDeleted: false,
      status: { in: [ ...ACTIVE_STATUSES ] },
      ...(excludeId && { NOT: { id: excludeId } }),
      startAt: { lt: new Date(endAt) },
      endAt: { gt: new Date(startAt) },
    },
    select: { startAt: true, endAt: true },
  });
  if (conflict) {
    throw new AppointmentConflictError(conflict.startAt.toISOString(), conflict.endAt.toISOString());
  }
  const hold = await bookingRequestRepository.findLiveHoldOverlap(userId, new Date(startAt), new Date(endAt), new Date(), tx, { excludeRequestId });
  if (hold) throw new AppointmentHoldConflictError();
}

export async function checkBlockedTimeConflict(
  tx: TransactionClient,
  userId: string,
  startAt: string | Date,
  endAt: string | Date,
): Promise<void> {
  const overlap = await blockedTimeRepository.hasBlockedTimeOverlap(userId, new Date(startAt), new Date(endAt), undefined, tx);
  if (overlap) {
    throw new AppointmentBlockedTimeConflictError(overlap.description, overlap.startTimeUtc, overlap.endTimeUtc);
  }
}
