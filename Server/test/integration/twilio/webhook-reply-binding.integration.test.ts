import { describe, it, expect, beforeEach, vi } from 'vitest';

// GHSA-48mj-jchr-cvrg: every provider sends from one WhatsApp number, so a quick reply must change
// only the appointment behind the message it answers.

vi.mock('../../../src/twilio/client.js', () => ({
  sendWhatsApp: vi.fn().mockResolvedValue({ success: true, messageSid: 'SMmock', channel: 'WHATSAPP', to: '+10000000000' }),
  sendWhatsAppFreeForm: vi.fn().mockResolvedValue({ success: true, messageSid: 'SMmock', channel: 'WHATSAPP', to: '+10000000000' }),
  sendSms: vi.fn().mockResolvedValue({ success: true, messageSid: 'SMmock', channel: 'SMS', to: '+10000000000' }),
  getMessageStatus: vi.fn().mockResolvedValue({ sid: 'SMmock', status: 'delivered' }),
}));
vi.mock('../../../src/scheduler/pg-boss.js', () => ({
  getBoss: () => ({ send: vi.fn().mockResolvedValue(undefined) }),
}));
vi.mock('../../../src/scheduler/reminder-job-manager.js', () => ({
  reminderJobManager: {
    enqueue: vi.fn().mockResolvedValue(undefined),
    enqueueImmediate: vi.fn().mockResolvedValue(undefined),
    cancel: vi.fn().mockResolvedValue(undefined),
    reschedule: vi.fn().mockResolvedValue(undefined),
    hasQueuedJob: vi.fn().mockResolvedValue(false),
  },
}));

import { prisma } from '../../../src/utils/prisma/prisma-client.js';
import { twilioWebhookService } from '../../../src/twilio/webhook.service.js';
import { appointmentRepository } from '../../../src/appointments/appointment.repository.js';
import { reminderRouter } from '../../../src/reminders/reminder.routes.js';
import { sendWhatsAppFreeForm } from '../../../src/twilio/client.js';
import {
  createTestUser, createTestPatient, createTestLocation, createTestAppointmentType,
  appointmentTimeRange, invokeRoute,
} from '../helpers.js';
import { AppointmentStatus, CancelledBy, Channel, ReminderMode, ReminderStatus } from '../../../generated/prisma/client.ts';

const PHONE = '+573001234567';
const FROM = `whatsapp:${PHONE}`;

type Tenant = Awaited<ReturnType<typeof seedTenant>>;

async function seedTenant(offsetMinutes: number) {
  const user = await createTestUser();
  const patient = await createTestPatient(user.id);
  const loc = await createTestLocation(user.id);
  const type = await createTestAppointmentType(user.id);
  const { start, end } = appointmentTimeRange(offsetMinutes, 30);
  const appt = await appointmentRepository.create(
    {
      startAt: start.toISOString(),
      endAt: end.toISOString(),
      price: 0,
      paid: false,
      status: AppointmentStatus.SCHEDULED,
      patientId: patient.id,
      locationId: loc.id,
      typeId: type.id,
    },
    user.id,
  );
  return { user, patient, appt };
}

async function seedSentReminder(t: Tenant, sentMinutesAgo: number, sid: string, status: ReminderStatus = ReminderStatus.SENT) {
  const at = new Date(Date.now() - sentMinutesAgo * 60_000);
  return prisma.reminder.create({
    data: {
      channel: Channel.WHATSAPP,
      to: PHONE,
      sendMode: ReminderMode.IMMEDIATE,
      sendAt: at,
      sentAt: at,
      status,
      messageId: sid,
      patientId: t.patient.id,
      userId: t.user.id,
      appointmentId: t.appt.id,
    },
  });
}

async function statusOf(t: Tenant) {
  return (await prisma.appointment.findUniqueOrThrow({ where: { id: t.appt.id } })).status;
}

function lastReply(): string | undefined {
  return vi.mocked(sendWhatsAppFreeForm).mock.calls.at(-1)?.[1];
}

beforeEach(() => {
  vi.mocked(sendWhatsAppFreeForm).mockClear();
});

describe('WhatsApp quick replies are bound to the replied-to message', () => {
  it("a reply to the older of two providers' reminders changes only that provider's appointment", async () => {
    const a = await seedTenant(24 * 60);
    const b = await seedTenant(48 * 60);
    await seedSentReminder(a, 120, 'SMreminderA');
    await seedSentReminder(b, 60, 'SMreminderB');

    const result = await twilioWebhookService.processWhatsAppReply({ from: FROM, buttonPayload: 'cancel', repliedToSid: 'SMreminderA' });

    expect(result.success).toBe(true);
    const apptA = await prisma.appointment.findUniqueOrThrow({ where: { id: a.appt.id } });
    expect(apptA.status).toBe(AppointmentStatus.CANCELLED);
    expect(apptA.cancelledBy).toBe(CancelledBy.PATIENT);
    expect(await statusOf(b)).toBe(AppointmentStatus.SCHEDULED);
  });

  it('a reply to the older of two reminders at one provider changes only that appointment', async () => {
    const first = await seedTenant(24 * 60);
    const user = first.user;
    const loc = await createTestLocation(user.id);
    const type = await createTestAppointmentType(user.id);
    const { start, end } = appointmentTimeRange(72 * 60, 30);
    const secondAppt = await appointmentRepository.create(
      {
        startAt: start.toISOString(), endAt: end.toISOString(), price: 0, paid: false,
        status: AppointmentStatus.SCHEDULED, patientId: first.patient.id, locationId: loc.id, typeId: type.id,
      },
      user.id,
    );
    const second = { ...first, appt: secondAppt };
    await seedSentReminder(first, 120, 'SMfirst');
    await seedSentReminder(second, 60, 'SMsecond');

    await twilioWebhookService.processWhatsAppReply({ from: FROM, buttonPayload: 'confirm', repliedToSid: 'SMfirst' });

    expect(await statusOf(first)).toBe(AppointmentStatus.CONFIRMED);
    expect(await statusOf(second)).toBe(AppointmentStatus.SCHEDULED);
  });

  it('binds a reply to a reminder still QUEUED (delivery status not yet received)', async () => {
    const a = await seedTenant(24 * 60);
    await seedSentReminder(a, 1, 'SMqueued', ReminderStatus.QUEUED);

    const result = await twilioWebhookService.processWhatsAppReply({ from: FROM, buttonPayload: 'confirm', repliedToSid: 'SMqueued' });

    expect(result.success).toBe(true);
    expect(await statusOf(a)).toBe(AppointmentStatus.CONFIRMED);
  });

  it('a provider cannot plant a never-sent reminder that captures replies to another provider', async () => {
    const a = await seedTenant(24 * 60);
    const b = await seedTenant(48 * 60);
    const reqA = (extra: Record<string, unknown>) => ({ user: { id: a.user.id, timezone: 'America/Bogota' }, ip: '127.0.0.1', ...extra });

    const created = await invokeRoute(reminderRouter, 'post', '/', reqA({
      body: {
        channel: Channel.WHATSAPP,
        to: PHONE,
        sendMode: ReminderMode.SCHEDULED,
        sendAt: '2099-01-01T00:00:00.000Z',
        patientId: a.patient.id,
        appointmentId: a.appt.id,
        contentSid: 'HXdummy',
        status: ReminderStatus.SENT,
        messageId: 'SMreminderB',
      },
    }));
    expect(created.statusCode).toBe(201);
    const id = (created.body as any).data.id as string;
    const patched = await invokeRoute(reminderRouter, 'patch', `/${id}`, reqA({ params: { id }, body: { status: ReminderStatus.SENT } }));
    expect(patched.statusCode).toBe(400);

    await seedSentReminder(b, 60, 'SMreminderB');
    const result = await twilioWebhookService.processWhatsAppReply({ from: FROM, buttonPayload: 'confirm', repliedToSid: 'SMreminderB' });

    expect(result.success).toBe(true);
    expect(await statusOf(a)).toBe(AppointmentStatus.SCHEDULED);
    expect(await statusOf(b)).toBe(AppointmentStatus.CONFIRMED);
    const planted = await prisma.reminder.findUniqueOrThrow({ where: { id } });
    expect(planted).toMatchObject({ status: ReminderStatus.PENDING, messageId: null, sentAt: null });
  });

  describe('changes nothing and tells the patient to contact the provider', () => {
    let a: Tenant;

    beforeEach(async () => {
      a = await seedTenant(24 * 60);
    });

    async function expectIgnored(payload: { repliedToSid?: string; from?: string }) {
      const result = await twilioWebhookService.processWhatsAppReply({ from: FROM, buttonPayload: 'cancel', ...payload });

      expect(result).toEqual({ success: false, message: 'No active reminder found' });
      expect(await statusOf(a)).toBe(AppointmentStatus.SCHEDULED);
      expect(lastReply()).toContain('comunícate con tu profesional de la salud');
    }

    it('when the reply carries no replied-to SID', async () => {
      await seedSentReminder(a, 60, 'SMreminderA');
      await expectIgnored({});
    });

    it('when the SID matches no reminder', async () => {
      await seedSentReminder(a, 60, 'SMreminderA');
      await expectIgnored({ repliedToSid: 'SMunknown' });
    });

    it('when the SID belongs to a reminder sent to another number', async () => {
      await seedSentReminder(a, 60, 'SMreminderA');
      await expectIgnored({ repliedToSid: 'SMreminderA', from: 'whatsapp:+573009999999' });
    });

    it('when the replied-to reminder is deleted', async () => {
      const reminder = await seedSentReminder(a, 60, 'SMreminderA');
      await prisma.reminder.update({ where: { id: reminder.id }, data: { isDeleted: true } });
      await expectIgnored({ repliedToSid: 'SMreminderA' });
    });

    it.each([ ReminderStatus.PENDING, ReminderStatus.FAILED, ReminderStatus.CANCELLED ])('when the replied-to reminder is %s', async (status) => {
      await seedSentReminder(a, 60, 'SMreminderA', status);
      await expectIgnored({ repliedToSid: 'SMreminderA' });
    });
  });
});
