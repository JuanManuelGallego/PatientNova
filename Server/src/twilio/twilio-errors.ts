/** `Reminder.errorCode` of a Twilio failure; the Portal words it (`ReminderErrors.twilio` in its messages). */
export const DELIVERY_TIMEOUT_CODE = 'delivery:timeout';
export const NOT_ENQUEUED_CODE = 'send:not-enqueued';

export function twilioErrorCode(code: number | string | null | undefined): string | null {
  return code == null || code === '' ? null : `twilio:${code}`;
}
