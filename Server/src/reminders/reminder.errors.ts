import { ApiError } from '../utils/errors/errors.js';

export class ReminderNotFoundError extends ApiError {
  constructor(id: string) {
    super(`Reminder with id "${id}" not found`, 404)
  }
}

export class ReminderAppointmentLinkedError extends ApiError {
  constructor(appointmentId: string) {
    super(`Appointment "${appointmentId}" already has a reminder`, 409)
  }
}

export class ReminderSendAtInPastError extends ApiError {
  constructor() {
    super('Scheduled reminders must have a sendAt time in the future', 422)
  }
}

export class ReminderNotRetryableError extends ApiError {
  constructor(id: string, reason: string) {
    super(`Reminder "${id}" cannot be retried: ${reason}`, 409)
  }
}
