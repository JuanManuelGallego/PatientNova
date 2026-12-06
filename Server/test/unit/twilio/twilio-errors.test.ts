import { describe, it, expect } from 'vitest';
import { twilioErrorCode } from '../../../src/twilio/twilio-errors.js';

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
