import { describe, it, expect } from 'vitest';
import { Channel } from '../../../generated/prisma/enums.js';
import {
  emailErrorCode,
  SEND_FAILED_CODE,
  sendFailureCode,
  thrownCode,
  twilioErrorCode,
} from '../../../src/reminders/reminder-error-code.js';

describe('twilioErrorCode', () => {
  it('prefixes the Twilio code, from a number or a webhook string', () => {
    expect(twilioErrorCode(63024)).toBe('twilio:63024');
    expect(twilioErrorCode('30003')).toBe('twilio:30003');
  });

  it('is null without a code', () => {
    expect(twilioErrorCode(null)).toBeNull();
    expect(twilioErrorCode(undefined)).toBeNull();
    expect(twilioErrorCode('')).toBeNull();
  });
});

describe('sendFailureCode', () => {
  it('keeps the Twilio code of a WhatsApp or SMS failure', () => {
    expect(sendFailureCode(Channel.WHATSAPP, 63016)).toBe('twilio:63016');
    expect(sendFailureCode(Channel.SMS, '21211')).toBe('twilio:21211');
  });

  it('is a plain send failure without a Twilio code, and for every email', () => {
    expect(sendFailureCode(Channel.WHATSAPP, null)).toBe(SEND_FAILED_CODE);
    expect(sendFailureCode(Channel.EMAIL, 400)).toBe(SEND_FAILED_CODE);
  });
});

describe('thrownCode', () => {
  it('reads the numeric code of a thrown Twilio error, and nothing else', () => {
    expect(thrownCode(Object.assign(new Error('Invalid To'), { code: 21211 }))).toBe(21211);
    expect(thrownCode(Object.assign(new Error('socket'), { code: 'ECONNRESET' }))).toBeUndefined();
    expect(thrownCode('boom')).toBeUndefined();
  });
});

describe('emailErrorCode', () => {
  it('names the Brevo event', () => {
    expect(emailErrorCode('hard_bounce')).toBe('email:hard_bounce');
    expect(emailErrorCode('Blocked')).toBe('email:blocked');
  });
});
