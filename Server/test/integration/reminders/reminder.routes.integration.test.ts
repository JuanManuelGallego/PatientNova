import { describe, it, expect, beforeEach, vi } from 'vitest';

// The reminder route's create path enqueues to pg-boss (getBoss().send).
// Mock the boss so no real queue/connection is used in this route test.
vi.mock('../../../src/scheduler/pg-boss.js', () => ({
  getBoss: () => ({
    send: vi.fn().mockResolvedValue(undefined),
  }),
}));

// update/cancel touch the job manager; mock it to avoid a live pg-boss instance.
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
import { reminderRouter } from '../../../src/reminders/reminder.routes.js';
import { appointmentService } from '../../../src/appointments/appointment.service.js';
import {
  appointmentTimeRange,
  createTestAppointmentType,
  createTestLocation,
  createTestPatient,
  createTestUser,
  futureDate,
  invokeRoute,
} from '../helpers.js';
import { AppointmentStatus, Channel, ReminderMode, ReminderStatus } from '../../../generated/prisma/client.ts';

let userId: string;
let patientId: string;

beforeEach(async () => {
  const user = await createTestUser();
  userId = user.id;
  const patient = await createTestPatient(userId);
  patientId = patient.id;
});

function baseReq(extra: Record<string, unknown> = {}) {
  return {
    user: { id: userId, timezone: 'America/Bogota' },
    ip: '127.0.0.1',
    ...extra,
  };
}

function createBody(overrides: Record<string, unknown> = {}) {
  return {
    channel: Channel.WHATSAPP,
    to: '+57300123456',
    sendMode: ReminderMode.SCHEDULED,
    sendAt: futureDate(120).toISOString(),
    status: ReminderStatus.PENDING,
    patientId,
    contentSid: 'HXdummy',
    ...overrides,
  };
}

describe('reminder routes (integration)', () => {
  it('POST / creates a reminder and returns 201', async () => {
    const res = await invokeRoute(reminderRouter, 'post', '/', baseReq({ body: createBody() }));
    expect(res.statusCode).toBe(201);
    const id = (res.body as any).data.id;
    expect(id).toBeTruthy();

    const stored = await prisma.reminder.findUnique({ where: { id } });
    expect(stored!.userId).toBe(userId);
    expect(stored!.status).toBe(ReminderStatus.PENDING);
  });

  it('POST / returns 400 when sendAt is missing for SCHEDULED mode', async () => {
    const { sendAt, ...rest } = createBody();
    const res = await invokeRoute(reminderRouter, 'post', '/', baseReq({ body: rest }));
    expect(res.statusCode).toBe(400);
  });

  it('GET /:id returns the reminder', async () => {
    const created = await invokeRoute(reminderRouter, 'post', '/', baseReq({ body: createBody() }));
    const id = (created.body as any).data.id;

    const res = await invokeRoute(reminderRouter, 'get', `/${id}`, baseReq({ params: { id } }));
    expect(res.statusCode).toBe(200);
    expect((res.body as any).data.id).toBe(id);
  });

  it('GET /:id returns 404 for a non-owned reminder', async () => {
    const otherPatient = await createTestPatient((await createTestUser()).id);
    const reminder = await prisma.reminder.create({
      data: {
        channel: Channel.SMS,
        to: '+57300123456',
        sendMode: ReminderMode.IMMEDIATE,
        sendAt: futureDate(60),
        status: ReminderStatus.PENDING,
        patientId: otherPatient.id,
        userId: otherPatient.userId,
      },
    });

    const res = await invokeRoute(
      reminderRouter,
      'get',
      `/${reminder.id}`,
      baseReq({ params: { id: reminder.id } }),
    );
    expect(res.statusCode).toBe(404);
  });

  it('PATCH /:id updates the reminder', async () => {
    const created = await invokeRoute(reminderRouter, 'post', '/', baseReq({ body: createBody() }));
    const id = (created.body as any).data.id;

    const res = await invokeRoute(
      reminderRouter,
      'patch',
      `/${id}`,
      baseReq({ params: { id }, body: { body: 'Updated text' } }),
    );
    expect(res.statusCode).toBe(200);
    expect((res.body as any).data.body).toBe('Updated text');
  });

  describe('delivery state is not provider-writable', () => {
    it.each([ ReminderStatus.SENT, ReminderStatus.QUEUED, ReminderStatus.FAILED ])('PATCH /:id refuses status %s', async (status) => {
      const created = await invokeRoute(reminderRouter, 'post', '/', baseReq({ body: createBody() }));
      const id = (created.body as any).data.id;

      const res = await invokeRoute(reminderRouter, 'patch', `/${id}`, baseReq({ params: { id }, body: { status } }));

      expect(res.statusCode).toBe(400);
      const stored = await prisma.reminder.findUniqueOrThrow({ where: { id } });
      expect(stored.status).toBe(ReminderStatus.PENDING);
      expect(stored.sentAt).toBeNull();
    });

    it('PATCH /:id ignores messageId and error', async () => {
      const created = await invokeRoute(reminderRouter, 'post', '/', baseReq({ body: createBody() }));
      const id = (created.body as any).data.id;

      const res = await invokeRoute(
        reminderRouter, 'patch', `/${id}`,
        baseReq({ params: { id }, body: { body: 'Updated text', messageId: 'SMforged', error: 'forged' } }),
      );

      expect(res.statusCode).toBe(200);
      const stored = await prisma.reminder.findUniqueOrThrow({ where: { id } });
      expect(stored.messageId).toBeNull();
      expect(stored.error).toBeNull();
    });

    it('POST / ignores status and messageId', async () => {
      const res = await invokeRoute(
        reminderRouter, 'post', '/',
        baseReq({ body: createBody({ status: ReminderStatus.SENT, messageId: 'SMforged' }) }),
      );

      expect(res.statusCode).toBe(201);
      const stored = await prisma.reminder.findUniqueOrThrow({ where: { id: (res.body as any).data.id } });
      expect(stored.status).toBe(ReminderStatus.PENDING);
      expect(stored.messageId).toBeNull();
      expect(stored.sentAt).toBeNull();
    });

    it.each([ ReminderStatus.PENDING, ReminderStatus.CANCELLED ])('PATCH /:id still accepts status %s', async (status) => {
      const created = await invokeRoute(reminderRouter, 'post', '/', baseReq({ body: createBody() }));
      const id = (created.body as any).data.id;

      const res = await invokeRoute(reminderRouter, 'patch', `/${id}`, baseReq({ params: { id }, body: { status } }));

      expect(res.statusCode).toBe(200);
      expect((res.body as any).data.status).toBe(status);
    });
  });

  it('POST /:id/cancel cancels a PENDING reminder', async () => {
    const created = await invokeRoute(reminderRouter, 'post', '/', baseReq({ body: createBody() }));
    const id = (created.body as any).data.id;

    const res = await invokeRoute(
      reminderRouter,
      'post',
      `/${id}/cancel`,
      baseReq({ params: { id } }),
    );
    expect(res.statusCode).toBe(200);
    expect((res.body as any).data.status).toBe(ReminderStatus.CANCELLED);
  });

  it('DELETE /:id soft-deletes and POST /:id/restore recovers it', async () => {
    const created = await invokeRoute(reminderRouter, 'post', '/', baseReq({ body: createBody() }));
    const id = (created.body as any).data.id;

    const del = await invokeRoute(reminderRouter, 'delete', `/${id}`, baseReq({ params: { id } }));
    expect(del.statusCode).toBe(200);
    expect((del.body as any).data.deleted).toBe(true);

    const raw = await prisma.reminder.findUnique({ where: { id } });
    expect(raw!.isDeleted).toBe(true);

    const restored = await invokeRoute(
      reminderRouter,
      'post',
      `/${id}/restore`,
      baseReq({ params: { id }, user: { id: userId, role: 'SUPER_ADMIN', timezone: 'America/Bogota' } }),
    );
    expect(restored.statusCode).toBe(200);
    expect((restored.body as any).data.isDeleted).toBe(false);
  });

  it('GET /stats aggregates by status and channel', async () => {
    await invokeRoute(reminderRouter, 'post', '/', baseReq({ body: createBody() }));
    // An explicit range: the default (this month in Bogotá) misses the reminder when the run is near a month's end.
    const query = { dateFrom: new Date().toISOString(), dateTo: futureDate(240).toISOString() };
    const res = await invokeRoute(reminderRouter, 'get', '/stats', baseReq({ query }));
    expect(res.statusCode).toBe(200);
    const stats = (res.body as any).data;
    expect(stats.total).toBe(1);
    expect(stats.byStatus[ReminderStatus.PENDING]).toBe(1);
    expect(stats.byChannel[Channel.WHATSAPP]).toBe(1);
  });

  it('POST /:id/retry retries a FAILED reminder and returns 200', async () => {
    const created = await invokeRoute(reminderRouter, 'post', '/', baseReq({ body: createBody() }));
    const id = (created.body as any).data.id;

    await prisma.reminder.update({
      where: { id },
      data: { status: ReminderStatus.FAILED, error: 'Test error' },
    });

    const res = await invokeRoute(reminderRouter, 'post', `/${id}/retry`, baseReq({ params: { id } }));
    expect(res.statusCode).toBe(200);
    expect((res.body as any).data.status).toBe(ReminderStatus.PENDING);
    expect((res.body as any).data.retryCount).toBe(1);
    expect((res.body as any).data.error).toBeNull();
  });

  it('POST /:id/retry returns 409 for non-FAILED reminder', async () => {
    const created = await invokeRoute(reminderRouter, 'post', '/', baseReq({ body: createBody() }));
    const id = (created.body as any).data.id;

    const res = await invokeRoute(reminderRouter, 'post', `/${id}/retry`, baseReq({ params: { id } }));
    expect(res.statusCode).toBe(409);
  });

  it('POST /:id/retry returns 404 for non-owned reminder', async () => {
    const otherPatient = await createTestPatient((await createTestUser()).id);
    const reminder = await prisma.reminder.create({
      data: {
        channel: Channel.SMS,
        to: '+57300123456',
        sendMode: ReminderMode.IMMEDIATE,
        sendAt: futureDate(60),
        status: ReminderStatus.FAILED,
        patientId: otherPatient.id,
        userId: otherPatient.userId,
      },
    });

    const res = await invokeRoute(
      reminderRouter,
      'post',
      `/${reminder.id}/retry`,
      baseReq({ params: { id: reminder.id } }),
    );
    expect(res.statusCode).toBe(404);
  });

  describe('POST / with appointmentId', () => {
    async function createAppointment(ownerId: string, ownerPatientId: string) {
      const location = await createTestLocation(ownerId);
      const type = await createTestAppointmentType(ownerId);
      const { start, end } = appointmentTimeRange(3 * 24 * 60, 30);
      return appointmentService.create({
        startAt: start.toISOString(),
        endAt: end.toISOString(),
        price: 0,
        paid: false,
        status: AppointmentStatus.SCHEDULED,
        patientId: ownerPatientId,
        locationId: location.id,
        typeId: type.id,
      }, ownerId);
    }

    async function expectNotLinked(appointmentId: string, res: { statusCode: number }, status: number) {
      expect(res.statusCode).toBe(status);
      expect(await prisma.reminder.count({ where: { userId } })).toBe(0);
      expect(await prisma.reminder.count({ where: { appointmentId } })).toBe(0);
    }

    it('links an appointment of the same patient', async () => {
      const appt = await createAppointment(userId, patientId);
      const res = await invokeRoute(reminderRouter, 'post', '/', baseReq({ body: createBody({ appointmentId: appt.id }) }));
      expect(res.statusCode).toBe(201);
      expect((await prisma.reminder.findUniqueOrThrow({ where: { id: (res.body as any).data.id } })).appointmentId).toBe(appt.id);
    });

    it("refuses another provider's appointment with 404 and links nothing", async () => {
      const other = await createTestUser();
      const otherPatient = await createTestPatient(other.id);
      const appt = await createAppointment(other.id, otherPatient.id);
      const res = await invokeRoute(reminderRouter, 'post', '/', baseReq({ body: createBody({ appointmentId: appt.id }) }));
      await expectNotLinked(appt.id, res, 404);
      expect(JSON.stringify(res.body)).not.toContain(appt.appointmentLocation!.name);
    });

    it("refuses an appointment of another of the provider's patients with 404", async () => {
      const otherPatient = await createTestPatient(userId);
      const appt = await createAppointment(userId, otherPatient.id);
      const res = await invokeRoute(reminderRouter, 'post', '/', baseReq({ body: createBody({ appointmentId: appt.id }) }));
      await expectNotLinked(appt.id, res, 404);
    });

    it('refuses a deleted appointment with 404', async () => {
      const appt = await createAppointment(userId, patientId);
      await prisma.appointment.update({ where: { id: appt.id }, data: { isDeleted: true, deletedAt: new Date() } });
      const res = await invokeRoute(reminderRouter, 'post', '/', baseReq({ body: createBody({ appointmentId: appt.id }) }));
      await expectNotLinked(appt.id, res, 404);
    });

    it('refuses an appointment that already has a reminder with 409', async () => {
      const appt = await createAppointment(userId, patientId);
      const first = await invokeRoute(reminderRouter, 'post', '/', baseReq({ body: createBody({ appointmentId: appt.id }) }));
      expect(first.statusCode).toBe(201);

      const res = await invokeRoute(reminderRouter, 'post', '/', baseReq({ body: createBody({ appointmentId: appt.id }) }));
      expect(res.statusCode).toBe(409);
      expect(await prisma.reminder.count({ where: { userId } })).toBe(1);
    });
  });
});
