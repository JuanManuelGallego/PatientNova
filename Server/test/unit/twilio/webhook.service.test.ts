import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../../src/utils/prisma/prisma-client.js', () => ({
  prisma: {
    reminder: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    appointment: {
      update: vi.fn(),
      findUnique: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock('../../../src/booking-settings/booking-settings.service.js', () => ({
  bookingSettingsService: { isBookingLive: vi.fn() },
  bookingUrl: vi.fn(),
}));

vi.mock('../../../src/utils/config/config.js', () => ({
  config: {
    defaults: { timezone: 'America/Bogota' },
    encryption: { blindIndexKey: '00'.repeat(31) + '02' },
  },
}));

vi.mock('../../../src/utils/api/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  maskPhone: (phone: string) => `***${phone.slice(-4)}`,
}));

vi.mock('../../../src/twilio/client.js', () => ({
  sendWhatsAppFreeForm: vi.fn(),
  sendWhatsApp: vi.fn(),
  sendSms: vi.fn(),
}));

vi.mock('../../../src/brevo/email-client.js', () => ({
  sendEmail: vi.fn(),
}));

import { prisma } from '../../../src/utils/prisma/prisma-client.js';
import { sendWhatsAppFreeForm, sendWhatsApp, sendSms } from '../../../src/twilio/client.js';
import { sendEmail } from '../../../src/brevo/email-client.js';
import { bookingSettingsService, bookingUrl } from '../../../src/booking-settings/booking-settings.service.js';

const mockPrisma = vi.mocked(prisma) as any;
const mockIsBookingLive = vi.mocked(bookingSettingsService.isBookingLive);
const mockBookingUrl = vi.mocked(bookingUrl);
const mockSendWhatsAppFreeForm = vi.mocked(sendWhatsAppFreeForm);
const mockSendWhatsApp = vi.mocked(sendWhatsApp);
const mockSendSms = vi.mocked(sendSms);
const mockSendEmail = vi.mocked(sendEmail);

// Import after mocks
import { TwilioWebhookService } from '../../../src/twilio/webhook.service.js';
import { WHATSAPP_TEMPLATES } from '../../../src/twilio/whatsapp-templates.js';

const service = new TwilioWebhookService();

beforeEach(() => vi.clearAllMocks());

describe('TwilioWebhookService.normalizePhoneNumber', () => {
  it('strips whatsapp: prefix', () => {
    expect(service.normalizePhoneNumber('whatsapp:+15551234567')).toBe('+15551234567');
  });

  it('strips WHATSAPP: prefix case-insensitively', () => {
    expect(service.normalizePhoneNumber('WHATSAPP:+15551234567')).toBe('+15551234567');
  });

  it('trims whitespace', () => {
    expect(service.normalizePhoneNumber('  +15551234567  ')).toBe('+15551234567');
  });

  it('returns number unchanged if no prefix', () => {
    expect(service.normalizePhoneNumber('+15551234567')).toBe('+15551234567');
  });
});

describe('TwilioWebhookService.validateWebhookPayload', () => {
  it('returns valid result with phone and button payload', () => {
    const result = service.validateWebhookPayload({
      from: 'whatsapp:+15551234567',
      buttonPayload: 'confirm',
    });
    expect(result).toEqual({ isValid: true, phoneNumber: '+15551234567', buttonPayload: 'confirm' });
  });

  it('returns invalid when from is missing', () => {
    const result = service.validateWebhookPayload({ buttonPayload: 'confirm' });
    expect(result.isValid).toBe(false);
    expect(result.error).toBe('Missing "From" field');
  });

  it('returns invalid when from is empty', () => {
    const result = service.validateWebhookPayload({ from: '', buttonPayload: 'confirm' });
    expect(result.isValid).toBe(false);
  });

  it('returns invalid when buttonPayload is missing', () => {
    const result = service.validateWebhookPayload({ from: 'whatsapp:+15551234567' });
    expect(result.isValid).toBe(false);
  });

  it('returns invalid when buttonPayload is empty', () => {
    const result = service.validateWebhookPayload({ from: 'whatsapp:+15551234567', buttonPayload: '' });
    expect(result.isValid).toBe(false);
  });
});

describe('TwilioWebhookService.determineUserIntent', () => {
  it('returns confirm intent', () => {
    expect(service.determineUserIntent('confirm')).toEqual({ intent: 'confirm' });
  });

  it('returns cancel intent', () => {
    expect(service.determineUserIntent('cancel')).toEqual({ intent: 'cancel' });
  });

  it('returns confirm for payload containing confirm', () => {
    expect(service.determineUserIntent('user_confirm_yes')).toEqual({ intent: 'confirm' });
  });

  it('returns cancel for payload containing cancel', () => {
    expect(service.determineUserIntent('user_cancel_no')).toEqual({ intent: 'cancel' });
  });

  it('returns null for unrecognised payload', () => {
    expect(service.determineUserIntent('maybe')).toEqual({ intent: null });
  });

  it('returns null for empty payload', () => {
    expect(service.determineUserIntent('')).toEqual({ intent: null });
  });
});

describe('TwilioWebhookService.findActiveReminder', () => {
  it('finds the sent reminder whose message the patient replied to', async () => {
    const fakeReminder = {
      id: 'rem-1',
      to: '+15551234567',
      channel: 'WHATSAPP',
      appointmentId: 'appt-1',
      appointment: { id: 'appt-1', status: 'SCHEDULED' },
    };
    mockPrisma.reminder.findFirst.mockResolvedValue(fakeReminder);

    const result = await service.findActiveReminder('+15551234567', 'SMreplied');

    expect(result).toEqual(fakeReminder);
    expect(mockPrisma.reminder.findFirst).toHaveBeenCalledWith({
      where: {
        messageId: 'SMreplied',
        // `to` is encrypted: the lookup goes through the blind index, never the raw number.
        toHash: expect.stringMatching(/^[0-9a-f]{64}$/),
        channel: 'WHATSAPP',
        status: { in: [ 'QUEUED', 'SENT' ] },
        isDeleted: false,
        appointmentId: { not: null },
      },
      include: { appointment: true },
    });
  });

  it('returns null when no reminder found', async () => {
    mockPrisma.reminder.findFirst.mockResolvedValue(null);
    const result = await service.findActiveReminder('+15551234567', 'SMreplied');
    expect(result).toBeNull();
  });

  it('does not query without a replied-to message SID', async () => {
    const result = await service.findActiveReminder('+15551234567', undefined);
    expect(result).toBeNull();
    expect(mockPrisma.reminder.findFirst).not.toHaveBeenCalled();
  });

  it('does not query when the sender has no digits (null hash would match unbackfilled rows)', async () => {
    const result = await service.findActiveReminder('not-a-number', 'SMreplied');
    expect(result).toBeNull();
    expect(mockPrisma.reminder.findFirst).not.toHaveBeenCalled();
  });
});

describe('TwilioWebhookService.confirmAppointment', () => {
  it('confirms appointment and sends WhatsApp reply', async () => {
    mockPrisma.$transaction.mockResolvedValue(true);
    mockSendWhatsAppFreeForm.mockResolvedValue({} as never);

    const reminder = { id: 'rem-1', appointmentId: 'appt-1' } as Parameters<typeof service.confirmAppointment>[0];
    await service.confirmAppointment(reminder, '+15551234567', 'es');

    expect(mockPrisma.$transaction).toHaveBeenCalled();
    expect(mockSendWhatsAppFreeForm).toHaveBeenCalledWith('+15551234567', expect.stringContaining('confirmada'));
  });

  it('succeeds even if WhatsApp reply fails', async () => {
    mockPrisma.$transaction.mockResolvedValue(true);
    mockSendWhatsAppFreeForm.mockRejectedValue(new Error('Twilio error'));

    const reminder = { id: 'rem-1', appointmentId: 'appt-1' } as Parameters<typeof service.confirmAppointment>[0];
    await expect(service.confirmAppointment(reminder, '+15551234567', 'es')).resolves.not.toThrow();
  });

  it('replies in the language it is given', async () => {
    mockPrisma.$transaction.mockResolvedValue(true);
    mockSendWhatsAppFreeForm.mockResolvedValue({} as never);

    const reminder = { id: 'rem-1', appointmentId: 'appt-1' } as Parameters<typeof service.confirmAppointment>[0];
    await service.confirmAppointment(reminder, '+15551234567', 'en');

    expect(mockSendWhatsAppFreeForm).toHaveBeenCalledWith('+15551234567', expect.stringContaining('Your appointment is confirmed'));
  });
});

describe('TwilioWebhookService.cancelAppointment', () => {
  it('cancels appointment and sends WhatsApp reply', async () => {
    mockPrisma.$transaction.mockResolvedValue(true);
    mockSendWhatsAppFreeForm.mockResolvedValue({} as never);

    const reminder = { id: 'rem-1', appointmentId: 'appt-1' } as Parameters<typeof service.cancelAppointment>[0];
    await service.cancelAppointment(reminder, '+15551234567');

    expect(mockPrisma.$transaction).toHaveBeenCalled();
    expect(mockSendWhatsAppFreeForm).toHaveBeenCalledWith('+15551234567', expect.stringContaining('cancelada'));
  });

  it('succeeds even if WhatsApp reply fails', async () => {
    mockPrisma.$transaction.mockResolvedValue(true);
    mockSendWhatsAppFreeForm.mockRejectedValue(new Error('Twilio error'));

    const reminder = { id: 'rem-1', appointmentId: 'appt-1' } as Parameters<typeof service.cancelAppointment>[0];
    await expect(service.cancelAppointment(reminder, '+15551234567')).resolves.not.toThrow();
  });

  describe('rebooking reply', () => {
    const reminder = { id: 'rem-1', appointmentId: 'appt-1', userId: 'user-1' } as Parameters<typeof service.cancelAppointment>[0];
    const provider = { language: 'es', displayName: 'Dra. Ana', firstName: 'Ana', lastName: 'Pérez', bookingSlug: 'ana', publicWhatsapp: null, publicPhone: null };
    const GENERIC = '❌ Tu cita ha sido cancelada. Para agendar una nueva, por favor comunícate con tu profesional de la salud.';

    beforeEach(() => {
      mockPrisma.$transaction.mockResolvedValue(true);
      mockSendWhatsAppFreeForm.mockResolvedValue({} as never);
      mockBookingUrl.mockImplementation((slug: string | null) => (slug ? `https://portal.test/book/${slug}` : null));
    });

    it('links the booking page when booking is live', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ ...provider, publicWhatsapp: '+57 300 111 2233' });
      mockIsBookingLive.mockResolvedValue(true);

      await service.cancelAppointment(reminder, '+15551234567');

      expect(mockIsBookingLive).toHaveBeenCalledWith('user-1');
      expect(mockSendWhatsAppFreeForm).toHaveBeenCalledWith(
        '+15551234567',
        '❌ Tu cita con Dra. Ana quedó cancelada. Si quieres, puedes agendar una nueva aquí: https://portal.test/book/ana',
      );
    });

    it('prefers the public WhatsApp as a wa.me link when booking is not live', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ ...provider, publicWhatsapp: '+57 300 111 2233', publicPhone: '+576015550000' });
      mockIsBookingLive.mockResolvedValue(false);

      await service.cancelAppointment(reminder, '+15551234567');

      expect(mockSendWhatsAppFreeForm).toHaveBeenCalledWith(
        '+15551234567',
        '❌ Tu cita con Dra. Ana quedó cancelada. Para agendar una nueva, comunícate con Dra. Ana: https://wa.me/573001112233',
      );
    });

    it('falls back to the public phone when there is no WhatsApp', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ ...provider, publicPhone: '+576015550000' });
      mockIsBookingLive.mockResolvedValue(false);

      await service.cancelAppointment(reminder, '+15551234567');

      expect(mockSendWhatsAppFreeForm).toHaveBeenCalledWith(
        '+15551234567',
        '❌ Tu cita con Dra. Ana quedó cancelada. Para agendar una nueva, comunícate con Dra. Ana: +576015550000',
      );
    });

    it('sends the generic reply when booking is not live and there is no public contact', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(provider);
      mockIsBookingLive.mockResolvedValue(false);

      await service.cancelAppointment(reminder, '+15551234567');

      expect(mockSendWhatsAppFreeForm).toHaveBeenCalledWith('+15551234567', GENERIC);
    });

    it('sends the generic reply when the booking-state lookup throws', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(provider);
      mockIsBookingLive.mockRejectedValue(new Error('db down'));

      await expect(service.cancelAppointment(reminder, '+15551234567')).resolves.toBe(true);

      expect(mockSendWhatsAppFreeForm).toHaveBeenCalledWith('+15551234567', GENERIC);
    });

    it('sends the generic reply when loading the user throws', async () => {
      mockPrisma.user.findUnique.mockRejectedValue(new Error('db down'));

      await service.cancelAppointment(reminder, '+15551234567');

      expect(mockSendWhatsAppFreeForm).toHaveBeenCalledWith('+15551234567', GENERIC);
    });
  });
});

describe('TwilioWebhookService.notifyUserOfStatusUpdate', () => {
  const fakeAppointment = {
    id: 'appt-1',
    startAt: new Date('2024-06-15T10:00:00Z'),
    patient: {
      name: 'John',
      lastName: 'Doe',
    },
    user: {
      id: 'user-1',
      displayName: 'Dr. Smith',
      language: 'es',
      reminderActive: true,
      reminderChannel: 'WHATSAPP',
      whatsappNumber: '+15559876543',
      phoneNumber: '+15551112222',
      email: 'dr.smith@example.com',
    },
  };

  it('sends WhatsApp notification when user has WhatsApp channel', async () => {
    mockPrisma.appointment.findUnique.mockResolvedValue(fakeAppointment);
    mockSendWhatsApp.mockResolvedValue({} as never);

    await service.notifyUserOfStatusUpdate('appt-1', 'CONFIRMED');

    expect(mockSendWhatsApp).toHaveBeenCalledWith(expect.objectContaining({
      to: '+15559876543',
      contentSid: WHATSAPP_TEMPLATES.es.appointmentStatusUpdateSid,
    }));
  });

  it('sends SMS notification when user has SMS channel', async () => {
    const smsAppointment = {
      ...fakeAppointment,
      user: { ...fakeAppointment.user, reminderChannel: 'SMS' },
    };
    mockPrisma.appointment.findUnique.mockResolvedValue(smsAppointment);
    mockSendSms.mockResolvedValue({} as never);

    await service.notifyUserOfStatusUpdate('appt-1', 'CONFIRMED');

    expect(mockSendSms).toHaveBeenCalledWith(expect.objectContaining({ to: '+15551112222' }));
  });

  it('writes no full stop right after the formatted time', async () => {
    mockPrisma.appointment.findUnique.mockResolvedValue({
      ...fakeAppointment,
      user: { ...fakeAppointment.user, reminderChannel: 'SMS', timezone: 'America/Bogota' },
    });
    mockSendSms.mockResolvedValue({} as never);

    await service.notifyUserOfStatusUpdate('appt-1', 'CONFIRMED');

    const { body } = mockSendSms.mock.calls[0]![0] as { body: string };
    expect(body).toContain('de las 05:00 a. m. del día 15 de junio.');
    expect(body).not.toContain('..');
  });

  it('sends an email notification when user has EMAIL channel', async () => {
    const emailAppointment = {
      ...fakeAppointment,
      user: { ...fakeAppointment.user, reminderChannel: 'EMAIL' },
    };
    mockPrisma.appointment.findUnique.mockResolvedValue(emailAppointment);
    mockSendEmail.mockResolvedValue({} as never);

    await service.notifyUserOfStatusUpdate('appt-1', 'CONFIRMED');

    expect(mockSendEmail).toHaveBeenCalledWith(expect.objectContaining({
      to: 'dr.smith@example.com',
      subject: expect.stringContaining('John Doe'),
      body: expect.stringContaining('John Doe'),
    }));
    expect(mockSendSms).not.toHaveBeenCalled();
    expect(mockSendWhatsApp).not.toHaveBeenCalled();
  });

  it('skips notification when user has reminderActive=false', async () => {
    const inactiveAppointment = {
      ...fakeAppointment,
      user: { ...fakeAppointment.user, reminderActive: false },
    };
    mockPrisma.appointment.findUnique.mockResolvedValue(inactiveAppointment);

    await service.notifyUserOfStatusUpdate('appt-1', 'CONFIRMED');

    expect(mockSendWhatsApp).not.toHaveBeenCalled();
    expect(mockSendSms).not.toHaveBeenCalled();
  });

  it('skips WhatsApp when user has no whatsappNumber', async () => {
    const noNumberAppointment = {
      ...fakeAppointment,
      user: { ...fakeAppointment.user, whatsappNumber: null },
    };
    mockPrisma.appointment.findUnique.mockResolvedValue(noNumberAppointment);

    await service.notifyUserOfStatusUpdate('appt-1', 'CONFIRMED');

    expect(mockSendWhatsApp).not.toHaveBeenCalled();
  });

  it('returns early when appointment not found', async () => {
    mockPrisma.appointment.findUnique.mockResolvedValue(null);

    await service.notifyUserOfStatusUpdate('bad-id', 'CONFIRMED');

    expect(mockSendWhatsApp).not.toHaveBeenCalled();
    expect(mockSendSms).not.toHaveBeenCalled();
  });

  it('skips SMS when user has no phoneNumber', async () => {
    const noPhoneAppointment = {
      ...fakeAppointment,
      user: { ...fakeAppointment.user, reminderChannel: 'SMS', phoneNumber: null },
    };
    mockPrisma.appointment.findUnique.mockResolvedValue(noPhoneAppointment);

    await service.notifyUserOfStatusUpdate('appt-1', 'CONFIRMED');

    expect(mockSendSms).not.toHaveBeenCalled();
  });

  it('sends CANCELLED status text as cancelado', async () => {
    mockPrisma.appointment.findUnique.mockResolvedValue(fakeAppointment);
    mockSendWhatsApp.mockResolvedValue({} as never);

    await service.notifyUserOfStatusUpdate('appt-1', 'CANCELLED');

    expect(mockSendWhatsApp).toHaveBeenCalledWith(expect.objectContaining({
      contentVariables: expect.objectContaining({ '3': 'cancelado' }),
    }));
  });

  it('returns early when appointment has no patient relation', async () => {
    mockPrisma.appointment.findUnique.mockResolvedValue({ id: 'appt-1', patient: null, user: fakeAppointment.user });

    await service.notifyUserOfStatusUpdate('appt-1', 'CONFIRMED');

    expect(mockSendWhatsApp).not.toHaveBeenCalled();
    expect(mockSendSms).not.toHaveBeenCalled();
  });

  it('returns early when appointment has patient but no user relation', async () => {
    mockPrisma.appointment.findUnique.mockResolvedValue({ id: 'appt-1', patient: { name: 'J' }, user: null });

    await service.notifyUserOfStatusUpdate('appt-1', 'CONFIRMED');

    expect(mockSendWhatsApp).not.toHaveBeenCalled();
    expect(mockSendSms).not.toHaveBeenCalled();
  });

  it('rethrows errors', async () => {
    mockPrisma.appointment.findUnique.mockRejectedValue(new Error('DB error'));

    await expect(service.notifyUserOfStatusUpdate('appt-1', 'CONFIRMED')).rejects.toThrow('DB error');
  });
});

describe('TwilioWebhookService.sendErrorMessage', () => {
  it('sends error message to phone number', async () => {
    mockSendWhatsAppFreeForm.mockResolvedValue({} as never);
    await service.sendErrorMessage('+15551234567');
    expect(mockSendWhatsAppFreeForm).toHaveBeenCalledWith('+15551234567', expect.any(String));
  });

  it('does not throw when sending fails', async () => {
    mockSendWhatsAppFreeForm.mockRejectedValue(new Error('fail'));
    await expect(service.sendErrorMessage('+15551234567')).resolves.not.toThrow();
  });
});

describe('TwilioWebhookService.processWhatsAppReply', () => {
  it('processes a confirm intent successfully', async () => {
    mockPrisma.reminder.findFirst.mockResolvedValue({
      id: 'rem-1', appointmentId: 'appt-1', status: 'PENDING',
      appointment: { status: 'SCHEDULED' },
    });
    mockPrisma.$transaction.mockResolvedValue(true);
    mockSendWhatsAppFreeForm.mockResolvedValue({} as never);
    mockPrisma.appointment.findUnique.mockResolvedValue({
      id: 'appt-1', startAt: new Date(), patient: { name: 'J', lastName: 'D', user: { displayName: 'Dr', reminderActive: true, reminderChannel: 'WHATSAPP', whatsappNumber: '+1' } },
    });

    const result = await service.processWhatsAppReply({
      from: 'whatsapp:+15551234567',
      buttonPayload: 'confirm',
      repliedToSid: 'SMreplied',
    });

    expect(result.success).toBe(true);
  });

  it('does not notify and tells the patient when the appointment is no longer modifiable', async () => {
    mockPrisma.reminder.findFirst.mockResolvedValue({
      id: 'rem-1', appointmentId: 'appt-1', userId: 'user-1', status: 'SENT',
      appointment: { status: 'CANCELLED' },
    });
    mockPrisma.$transaction.mockResolvedValue(false);
    mockSendWhatsAppFreeForm.mockResolvedValue({} as never);

    const result = await service.processWhatsAppReply({ from: 'whatsapp:+15551234567', buttonPayload: 'confirm', repliedToSid: 'SMreplied' });

    expect(result).toEqual({ success: false, message: 'Appointment not modifiable' });
    expect(mockSendWhatsAppFreeForm).toHaveBeenCalledWith('+15551234567', expect.stringContaining('ya no se puede modificar'));
    expect(mockPrisma.appointment.findUnique).not.toHaveBeenCalled();
  });

  it('returns failure when payload is invalid', async () => {
    const result = await service.processWhatsAppReply({});
    expect(result.success).toBe(false);
  });

  it('returns failure when intent is unrecognised', async () => {
    mockSendWhatsAppFreeForm.mockResolvedValue({} as never);
    const result = await service.processWhatsAppReply({
      from: 'whatsapp:+15551234567',
      buttonPayload: 'maybe',
    });
    expect(result.success).toBe(false);
    expect(result.message).toBe('Unknown intent');
  });

  it('returns failure when no active reminder found', async () => {
    mockPrisma.reminder.findFirst.mockResolvedValue(null);
    mockSendWhatsAppFreeForm.mockResolvedValue({} as never);
    const result = await service.processWhatsAppReply({
      from: 'whatsapp:+15551234567',
      buttonPayload: 'confirm',
      repliedToSid: 'SMreplied',
    });
    expect(result.success).toBe(false);
    expect(result.message).toBe('No active reminder found');
  });

  it('sends error message when validation fails with a phone number', async () => {
    mockSendWhatsAppFreeForm.mockResolvedValue({} as never);
    const result = await service.processWhatsAppReply({
      from: 'whatsapp:+15551234567',
    });
    expect(result.success).toBe(false);
    expect(result.message).toBe('Missing phone number or button payload');
  });

  it('sends error message when confirm transaction fails', async () => {
    mockPrisma.reminder.findFirst.mockResolvedValue({
      id: 'rem-1', appointmentId: 'appt-1', status: 'PENDING',
      appointment: { status: 'SCHEDULED' },
    });
    mockPrisma.$transaction.mockRejectedValue(new Error('DB timeout'));
    mockSendWhatsAppFreeForm.mockResolvedValue({} as never);

    const result = await service.processWhatsAppReply({
      from: 'whatsapp:+15551234567',
      buttonPayload: 'confirm',
      repliedToSid: 'SMreplied',
    });

    expect(result.success).toBe(false);
    expect(result.message).toBe('Internal error');
    expect(mockSendWhatsAppFreeForm).toHaveBeenCalledWith('+15551234567', expect.any(String));
  });

  it('sends error message when cancel transaction fails', async () => {
    mockPrisma.reminder.findFirst.mockResolvedValue({
      id: 'rem-1', appointmentId: 'appt-1', status: 'PENDING',
      appointment: { status: 'SCHEDULED' },
    });
    mockPrisma.$transaction.mockRejectedValue(new Error('DB timeout'));
    mockSendWhatsAppFreeForm.mockResolvedValue({} as never);

    const result = await service.processWhatsAppReply({
      from: 'whatsapp:+15551234567',
      buttonPayload: 'cancel',
      repliedToSid: 'SMreplied',
    });

    expect(result.success).toBe(false);
    expect(result.message).toBe('Internal error');
  });

  it('returns success when notifyUserOfStatusUpdate throws after confirm', async () => {
    mockPrisma.reminder.findFirst.mockResolvedValue({
      id: 'rem-1', appointmentId: 'appt-1', status: 'PENDING',
      appointment: { status: 'SCHEDULED' },
    });
    mockPrisma.$transaction.mockResolvedValue(true);
    mockSendWhatsAppFreeForm.mockResolvedValue({} as never);
    mockPrisma.appointment.findUnique.mockRejectedValue(new Error('DB error'));

    const result = await service.processWhatsAppReply({
      from: 'whatsapp:+15551234567',
      buttonPayload: 'confirm',
      repliedToSid: 'SMreplied',
    });

    expect(result.success).toBe(true);
  });

  it('returns success when notifyUserOfStatusUpdate throws after cancel', async () => {
    mockPrisma.reminder.findFirst.mockResolvedValue({
      id: 'rem-1', appointmentId: 'appt-1', status: 'PENDING',
      appointment: { status: 'SCHEDULED' },
    });
    mockPrisma.$transaction.mockResolvedValue(true);
    mockSendWhatsAppFreeForm.mockResolvedValue({} as never);
    mockPrisma.appointment.findUnique.mockRejectedValue(new Error('DB error'));

    const result = await service.processWhatsAppReply({
      from: 'whatsapp:+15551234567',
      buttonPayload: 'cancel',
      repliedToSid: 'SMreplied',
    });

    expect(result.success).toBe(true);
  });
});
