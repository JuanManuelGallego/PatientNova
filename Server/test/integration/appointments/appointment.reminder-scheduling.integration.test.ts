import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ send: vi.fn(), dispatch: vi.fn() }));
vi.mock('../../../src/scheduler/pg-boss.js', () => ({ getBoss: () => ({ send: mocks.send }) }));
vi.mock('../../../src/scheduler/dispatch.js', () => ({ dispatchMessage: mocks.dispatch }));

import { prisma } from '../../../src/utils/prisma/prisma-client.js';
import { config } from '../../../src/utils/config/config.js';
import { appointmentService } from '../../../src/appointments/appointment.service.js';
import { sendReminderWorker } from '../../../src/scheduler/workers/send-reminder.js';
import { ActionSource, ActionType, AppointmentStatus, Channel, EntityType, ReminderMode, ReminderStatus } from '../../../generated/prisma/enums.js';
import { appointmentTimeRange, createTestAppointmentType, createTestLocation, createTestPatient, createTestUser } from '../helpers.js';

const scheduler = config.scheduler as { enabled: boolean };
const schedulerWas = scheduler.enabled;
afterAll(() => { scheduler.enabled = schedulerWas; });
beforeEach(() => {
  scheduler.enabled = true;
  mocks.send.mockReset().mockResolvedValue('job-1');
  mocks.dispatch.mockReset().mockResolvedValue({ success: true, messageSid: 'msg-1' });
});

async function setup() {
  const user = await createTestUser();
  const patient = await createTestPatient(user.id);
  const location = await createTestLocation(user.id);
  const type = await createTestAppointmentType(user.id);
  return { user, patient, location, type };
}

function createDto(ctx: Awaited<ReturnType<typeof setup>>, reminder: { sendMode: ReminderMode; sendAt?: string }) {
  const { start, end } = appointmentTimeRange(3 * 24 * 60, 60);
  return {
    startAt: start.toISOString(), endAt: end.toISOString(), price: 0, paid: false, status: AppointmentStatus.SCHEDULED,
    patientId: ctx.patient.id, locationId: ctx.location.id, typeId: ctx.type.id,
    reminder: { channel: Channel.EMAIL, to: ctx.patient.email!, status: ReminderStatus.PENDING, ...reminder },
  };
}

const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

describe('linked reminder scheduling', () => {
  it('enqueues a SCHEDULED reminder at its sendAt, in the same transaction', async () => {
    const ctx = await setup();
    const sendAt = inHours(48);
    const appt = await appointmentService.create(createDto(ctx, { sendMode: ReminderMode.SCHEDULED, sendAt }), ctx.user.id);

    expect(mocks.send).toHaveBeenCalledWith('send-reminder', { reminderId: appt.reminder!.id }, {
      db: expect.anything(),
      startAfter: new Date(sendAt),
    });
  });

  it('enqueues an IMMEDIATE reminder without a start time', async () => {
    const ctx = await setup();
    const appt = await appointmentService.create(createDto(ctx, { sendMode: ReminderMode.IMMEDIATE }), ctx.user.id);
    expect(mocks.send).toHaveBeenCalledWith('send-reminder', { reminderId: appt.reminder!.id }, { db: expect.anything() });
  });

  it('enqueues again when an update moves the reminder, and not for unrelated edits', async () => {
    const ctx = await setup();
    const appt = await appointmentService.create(createDto(ctx, { sendMode: ReminderMode.SCHEDULED, sendAt: inHours(48) }), ctx.user.id);
    mocks.send.mockClear();

    const reminder = { channel: Channel.EMAIL, to: ctx.patient.email!, sendMode: ReminderMode.SCHEDULED, status: ReminderStatus.PENDING };
    await appointmentService.update(appt.id, { notes: 'traer exámenes' }, ctx.user.id);
    await appointmentService.update(appt.id, { reminder: { ...reminder, sendAt: appt.reminder!.sendAt.toISOString() } }, ctx.user.id);
    expect(mocks.send).not.toHaveBeenCalled();

    const later = inHours(60);
    await appointmentService.update(appt.id, { reminder: { ...reminder, sendAt: later } }, ctx.user.id);
    expect(mocks.send).toHaveBeenCalledWith('send-reminder', { reminderId: appt.reminder!.id }, {
      db: expect.anything(),
      startAfter: new Date(later),
    });
  });

  it('audits only the reminder fields that changed, never its ids, template or address, and nothing for no change', async () => {
    const ctx = await setup();
    const before = inHours(48);
    const appt = await appointmentService.create(createDto(ctx, { sendMode: ReminderMode.SCHEDULED, sendAt: before }), ctx.user.id);
    const reminder = { channel: Channel.EMAIL, to: ctx.patient.email!, sendMode: ReminderMode.SCHEDULED, status: ReminderStatus.PENDING };

    await appointmentService.update(appt.id, { reminder: { ...reminder, sendAt: before } }, ctx.user.id);
    const later = inHours(60);
    await appointmentService.update(appt.id, { reminder: { ...reminder, sendAt: later } }, ctx.user.id);

    const audits = await prisma.auditLog.findMany({
      where: { entityType: EntityType.APPOINTMENT, entityId: appt.id, actionType: ActionType.UPDATE },
      orderBy: { eventTimeUtc: 'asc' },
    });
    expect(audits).toHaveLength(2);
    const [ unchanged, moved ] = audits;
    expect(unchanged?.affectedFields).not.toContain('reminder');
    expect(moved?.affectedFields).toEqual([ 'reminder' ]);
    expect(moved?.fieldsBefore).toEqual({ reminder: { sendAt: new Date(before).toISOString() } });
    expect(moved?.fieldsAfter).toEqual({ reminder: { sendAt: new Date(later).toISOString() } });

    const reminderAudits = await prisma.auditLog.findMany({
      where: { entityType: EntityType.REMINDER, entityId: appt.reminder!.id, actionType: ActionType.UPDATE },
      orderBy: { eventTimeUtc: 'asc' },
    });
    expect(reminderAudits.map((row) => row.affectedFields)).toEqual([ [ 'appointmentId' ], [ 'sendAt' ] ]);
    expect(JSON.stringify(reminderAudits)).not.toContain(ctx.patient.email!);
  });

  describe('a reminder that was already sent', () => {
    async function sentAppointment() {
      const ctx = await setup();
      const sendAt = inHours(48);
      const appt = await appointmentService.create(createDto(ctx, { sendMode: ReminderMode.SCHEDULED, sendAt }), ctx.user.id);
      const sentAt = new Date(Date.now() - 3600_000);
      await prisma.reminder.update({ where: { id: appt.reminder!.id }, data: { status: ReminderStatus.SENT, sentAt, messageId: 'msg-old' } });
      mocks.send.mockClear();
      const reminder = { channel: Channel.EMAIL, to: ctx.patient.email!, sendMode: ReminderMode.SCHEDULED, status: ReminderStatus.PENDING };
      return { ctx, appt, sendAt, reminder };
    }

    it('keeps the original email when the appointment moves with the same reminder timing', async () => {
      const { ctx, appt, sendAt, reminder } = await sentAppointment();
      await appointmentService.update(appt.id, { startAt: inHours(96), endAt: inHours(97), reminder: { ...reminder, sendAt } }, ctx.user.id);

      const row = await prisma.reminder.findUniqueOrThrow({ where: { id: appt.reminder!.id } });
      expect(row.status).toBe(ReminderStatus.SENT);
      expect(row.body).toBe(appt.reminder!.body);
      expect(row.contentVariables).toEqual(appt.reminder!.contentVariables);
      expect(row.appointmentId).toBe(appt.id);
      expect(mocks.send).not.toHaveBeenCalled();
    });

    it('is kept as history and replaced by a fresh, enqueued reminder when its time changes', async () => {
      const { ctx, appt, reminder } = await sentAppointment();
      const later = inHours(60);
      const updated = await appointmentService.update(appt.id, { reminder: { ...reminder, sendAt: later } }, ctx.user.id);

      const old = await prisma.reminder.findUniqueOrThrow({ where: { id: appt.reminder!.id } });
      expect(old.status).toBe(ReminderStatus.SENT);
      expect(old.appointmentId).toBeNull();
      expect(old.messageId).toBe('msg-old');

      expect(updated.reminder!.id).not.toBe(appt.reminder!.id);
      expect(updated.reminder!.status).toBe(ReminderStatus.PENDING);
      expect(updated.reminder!.sendAt).toEqual(new Date(later));
      expect((await prisma.reminder.findUniqueOrThrow({ where: { id: updated.reminder!.id } })).sentAt).toBeNull();
      expect(mocks.send).toHaveBeenCalledWith('send-reminder', { reminderId: updated.reminder!.id }, {
        db: expect.anything(),
        startAfter: new Date(later),
      });
    });
  });

  it('re-renders a FAILED reminder when the appointment moves, so a retry sends the new time', async () => {
    const ctx = await setup();
    const appt = await appointmentService.create(createDto(ctx, { sendMode: ReminderMode.SCHEDULED, sendAt: inHours(48) }), ctx.user.id);
    await prisma.reminder.update({ where: { id: appt.reminder!.id }, data: { status: ReminderStatus.FAILED } });

    await appointmentService.update(appt.id, { startAt: inHours(24 * 5), endAt: inHours(24 * 5 + 1) }, ctx.user.id);

    const row = await prisma.reminder.findUniqueOrThrow({ where: { id: appt.reminder!.id } });
    expect(row.status).toBe(ReminderStatus.FAILED);
    expect(row.body).not.toBe(appt.reminder!.body);
    expect(row.contentVariables).not.toEqual(appt.reminder!.contentVariables);
  });

  describe('swapping the linked reminder through reminderId', () => {
    async function swap(previousStatus: ReminderStatus) {
      const ctx = await setup();
      const appt = await appointmentService.create(createDto(ctx, { sendMode: ReminderMode.SCHEDULED, sendAt: inHours(48) }), ctx.user.id);
      const previousId = appt.reminder!.id;
      await prisma.reminder.update({ where: { id: previousId }, data: { status: previousStatus } });
      const next = await prisma.reminder.create({
        data: {
          channel: Channel.EMAIL, to: ctx.patient.email!, sendMode: ReminderMode.SCHEDULED, sendAt: new Date(inHours(50)),
          status: ReminderStatus.PENDING, patientId: ctx.patient.id, userId: ctx.user.id,
        },
      });
      await appointmentService.update(appt.id, { reminderId: next.id }, ctx.user.id);
      const previous = await prisma.reminder.findUniqueOrThrow({ where: { id: previousId } });
      const audits = await prisma.auditLog.findMany({
        where: { entityType: EntityType.REMINDER, entityId: previousId, actionType: ActionType.UPDATE },
        orderBy: { eventTimeUtc: 'asc' },
      });
      return { appt, previous, audits };
    }

    it('cancels and unlinks a PENDING previous reminder, with an audit row', async () => {
      const { appt, previous, audits } = await swap(ReminderStatus.PENDING);
      expect(previous.status).toBe(ReminderStatus.CANCELLED);
      expect(previous.appointmentId).toBeNull();
      const row = audits.at(-1)!;
      expect(row.affectedFields).toEqual([ 'status', 'appointmentId' ]);
      expect(row.fieldsBefore).toEqual({ appointmentId: appt.id, status: ReminderStatus.PENDING });
      expect(row.fieldsAfter).toEqual({ appointmentId: null, status: ReminderStatus.CANCELLED });
    });

    it('only unlinks a settled previous reminder, with an audit row', async () => {
      const { appt, previous, audits } = await swap(ReminderStatus.SENT);
      expect(previous.status).toBe(ReminderStatus.SENT);
      expect(previous.appointmentId).toBeNull();
      const row = audits.at(-1)!;
      expect(row.affectedFields).toEqual([ 'appointmentId' ]);
      expect(row.fieldsBefore).toEqual({ appointmentId: appt.id });
      expect(row.fieldsAfter).toEqual({ appointmentId: null });
      expect(row.messageKey).toBe('reminderUnlinkedReplaced');
    });

    it('records a plain unlink when reminderId is null', async () => {
      const ctx = await setup();
      const appt = await appointmentService.create(createDto(ctx, { sendMode: ReminderMode.SCHEDULED, sendAt: inHours(48) }), ctx.user.id);
      const previousId = appt.reminder!.id;
      await prisma.reminder.update({ where: { id: previousId }, data: { status: ReminderStatus.SENT } });

      const updated = await appointmentService.update(appt.id, { reminderId: null }, ctx.user.id);

      expect(updated.reminder).toBeNull();
      const row = await prisma.auditLog.findFirstOrThrow({
        where: { entityType: EntityType.REMINDER, entityId: previousId, actionType: ActionType.UPDATE },
        orderBy: { eventTimeUtc: 'desc' },
      });
      expect(row.affectedFields).toEqual([ 'appointmentId' ]);
      expect(row.messageKey).toBe('reminderUnlinked');
    });
  });

  it('does not enqueue without the scheduler', async () => {
    scheduler.enabled = false;
    const ctx = await setup();
    await appointmentService.create(createDto(ctx, { sendMode: ReminderMode.SCHEDULED, sendAt: inHours(48) }), ctx.user.id);
    expect(mocks.send).not.toHaveBeenCalled();
  });
});

describe('send-reminder worker', () => {
  async function scheduledReminder(sendAt: string) {
    const { user, patient } = await setup();
    return prisma.reminder.create({
      data: {
        userId: user.id, patientId: patient.id, channel: Channel.EMAIL, to: patient.email!, body: 'Hola', subject: 'Recordatorio',
        sendMode: ReminderMode.SCHEDULED, sendAt: new Date(sendAt), status: ReminderStatus.PENDING,
      },
    });
  }

  it('skips a stale job that fires before a later sendAt', async () => {
    const reminder = await scheduledReminder(inHours(2));
    await sendReminderWorker([ { data: { reminderId: reminder.id } } ]);
    expect(mocks.dispatch).not.toHaveBeenCalled();
    expect((await prisma.reminder.findUniqueOrThrow({ where: { id: reminder.id } })).status).toBe(ReminderStatus.PENDING);
  });

  it('sends a reminder whose sendAt has come', async () => {
    const reminder = await scheduledReminder(new Date(Date.now() - 1000).toISOString());
    await sendReminderWorker([ { data: { reminderId: reminder.id } } ]);
    expect(mocks.dispatch).toHaveBeenCalledWith(Channel.EMAIL, expect.objectContaining({ to: reminder.to }));
  });

  it('cancels (never sends) a due PENDING reminder whose linked appointment is cancelled, completed or deleted', async () => {
    const inactive = [
      { status: AppointmentStatus.CANCELLED },
      { status: AppointmentStatus.COMPLETED },
      { status: AppointmentStatus.SCHEDULED, isDeleted: true, deletedAt: new Date() },
    ];
    for (const [ i, state ] of inactive.entries()) {
      const reminder = await scheduledReminder(new Date(Date.now() - 1000).toISOString());
      const start = new Date(Date.now() + (i + 1) * 86_400_000);
      await prisma.appointment.create({
        data: {
          userId: reminder.userId, patientId: reminder.patientId!, startAt: start, endAt: new Date(start.getTime() + 3600_000),
          price: 0, ...state, reminder: { connect: { id: reminder.id } },
        },
      });
      await sendReminderWorker([ { data: { reminderId: reminder.id } } ]);
      expect((await prisma.reminder.findUniqueOrThrow({ where: { id: reminder.id } })).status).toBe(ReminderStatus.CANCELLED);
      const audit = await prisma.auditLog.findFirstOrThrow({ where: { entityId: reminder.id, source: ActionSource.JOB } });
      expect(audit.fieldsAfter).toEqual({ status: ReminderStatus.CANCELLED });
    }
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });
});
