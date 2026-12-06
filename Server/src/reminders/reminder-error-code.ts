import { Channel } from '../../generated/prisma/enums.js';

/**
 * `Reminder.errorCode`: why a reminder failed, as a code the Portal words in the viewer's language
 * (`ReminderErrors` in its messages). `Reminder.error` keeps the technical text.
 */
export const DELIVERY_TIMEOUT_CODE = 'delivery:timeout';
export const NOT_ENQUEUED_CODE = 'send:not-enqueued';
/** The reminder lacks what its channel needs: a recipient, a text or a template. */
export const INVALID_REMINDER_CODE = 'send:invalid';
/** The send failed and Twilio gave no code: every email failure, and network errors. */
export const SEND_FAILED_CODE = 'send:failed';
/** The message left but was not delivered, and Twilio gave no code. */
export const DELIVERY_FAILED_CODE = 'delivery:failed';

export function twilioErrorCode(code: number | string | null | undefined): string | null {
  return code == null || code === '' ? null : `twilio:${code}`;
}

export function sendFailureCode(channel: Channel, twilioCode: number | string | null | undefined): string {
  return (channel !== Channel.EMAIL && twilioErrorCode(twilioCode)) || SEND_FAILED_CODE;
}

/** The Twilio code a thrown send error carries (a `RestException`), if any. */
export function thrownCode(err: unknown): number | undefined {
  return typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'number' ? err.code : undefined;
}

/** A Brevo event that failed an email: `hard_bounce`, `blocked`, `invalid_email` or `error`. */
export const emailErrorCode = (event: string): string => `email:${event.toLowerCase()}`;
