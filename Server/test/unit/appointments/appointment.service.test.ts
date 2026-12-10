import { describe, it, expect, vi, beforeEach } from 'vitest';
import { appointmentService } from '../../../src/appointments/appointment.service.js';

const schedulerMocks = vi.hoisted(() => ({
  send: vi.fn(),
  fromPrisma: vi.fn(() => ({})),
}));

vi.mock('../../../src/utils/prisma/prisma-client.js', () => ({
  prisma: {
    patient: { findFirst: vi.fn() },
    user: { findUniqueOrThrow: vi.fn() },
    appointmentLocation: { findFirst: vi.fn() },
    appointmentType: { findFirst: vi.fn() },
    reminder: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    appointment: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock('../../../src/audit-log/audit-log.utils.js', () => ({
  logAudit: vi.fn(),
  computeDiff: vi.fn(() => ({ affectedFields: [], fieldsBefore: null, fieldsAfter: null })),
}));
vi.mock('../../../src/utils/prisma/provider-lock.js', () => ({ withProviderLock: vi.fn() }));
vi.mock('pg-boss', () => ({ fromPrisma: schedulerMocks.fromPrisma }));
vi.mock('../../../src/scheduler/pg-boss.js', () => ({
  getBoss: vi.fn(() => ({ send: schedulerMocks.send })),
}));

vi.mock('../../../src/blocked-time/blocked-time.repository.js', () => ({
  blockedTimeRepository: {
    hasBlockedTimeOverlap: vi.fn(),
  },
}));

import { prisma } from '../../../src/utils/prisma/prisma-client.js';
import { blockedTimeRepository } from '../../../src/blocked-time/blocked-time.repository.js';

const mockPrisma = vi.mocked(prisma) as any;
const mockBlockedTimeRepo = vi.mocked(blockedTimeRepository);

function mockTx(existingOverride?: Record<string, unknown>) {
  const tx = {
    patient: { findFirst: vi.fn().mockResolvedValue({ id: 'patient-1', userId: 'user-1', name: 'John', lastName: 'Doe' }) },
    user: { findUniqueOrThrow: vi.fn().mockResolvedValue({ displayName: 'Dr. Test', firstName: 'Test', lastName: 'Doctor', language: 'es' }) },
    appointmentLocation: { findFirst: vi.fn().mockResolvedValue({ id: 'loc-1', isVirtual: false }) },
    appointmentType: { findFirst: vi.fn().mockResolvedValue({ id: 'type-1' }) },
    bookingRequest: { findFirst: vi.fn().mockResolvedValue(null) },
    reminder: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'reminder-new-1', contentVariables: {} }),
      update: vi.fn().mockResolvedValue({}),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    appointment: {
      findFirst: vi.fn().mockImplementation(async (args?: { where?: { startAt?: unknown } }) => (args?.where?.startAt ? null : existingOverride ?? {
        id: 'appt-1',
        startAt: new Date(),
        endAt: new Date(),
        timezone: 'America/Bogota',
        patientId: 'patient-1',
        userId: 'user-1',
        reminderId: null,
        meetingUrl: null,
        patient: { id: 'patient-1', name: 'John', lastName: 'Doe', email: 'john@test.com' },
        reminder: null,
        appointmentLocation: { id: 'loc-1', name: 'Office', isVirtual: false },
        appointmentType: { id: 'type-1', name: 'Consult' },
      })),
      create: vi.fn().mockResolvedValue({
        id: 'appt-1',
        startAt: new Date(),
        endAt: new Date(),
        patientId: 'patient-1',
        userId: 'user-1',
        reminderId: null,
        patient: { id: 'patient-1', name: 'John', lastName: 'Doe', email: 'john@test.com' },
        reminder: null,
        appointmentLocation: { id: 'loc-1', name: 'Office', isVirtual: false },
        appointmentType: { id: 'type-1', name: 'Consult' },
      }),
      update: vi.fn().mockImplementation((_args: unknown) =>
        Promise.resolve({
          id: 'appt-1',
          startAt: new Date(),
          endAt: new Date(),
          patientId: 'patient-1',
          userId: 'user-1',
          reminderId: null,
          patient: { id: 'patient-1', name: 'John', lastName: 'Doe', email: 'john@test.com' },
          reminder: null,
          appointmentLocation: { id: 'loc-1', name: 'Office', isVirtual: false },
          appointmentType: { id: 'type-1', name: 'Consult' },
        })
      ),
    },
  };
  return tx;
}

const futureDate = new Date(Date.now() + 86400000).toISOString();
const validDto = {
  startAt: futureDate,
  endAt: new Date(Date.now() + 2 * 86400000).toISOString(),
  price: 100,
  paid: false,
  status: 'SCHEDULED' as const,
  patientId: 'patient-1',
  locationId: 'loc-1',
  typeId: 'type-1',
};

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.appointmentType.findFirst.mockResolvedValue({ id: 'type-1' });
  mockPrisma.appointment.findFirst.mockResolvedValue(null);
  mockPrisma.patient.findFirst.mockResolvedValue({ id: 'patient-1', userId: 'user-1' });
  mockPrisma.appointmentLocation.findFirst.mockResolvedValue({ id: 'loc-1', isVirtual: false });
  mockPrisma.user.findUniqueOrThrow.mockResolvedValue({ displayName: 'Dr. Test', firstName: 'Test', lastName: 'Doctor', language: 'es' });
  mockBlockedTimeRepo.hasBlockedTimeOverlap.mockResolvedValue(null);
});

describe('appointmentService.create', () => {
  it('creates appointment without reminder in a transaction', async () => {
    const tx = mockTx();
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn(tx));

    const result = await appointmentService.create(validDto, 'user-1');

    expect(mockPrisma.$transaction).toHaveBeenCalled();
    expect(tx.appointment.create).toHaveBeenCalled();
    expect(tx.reminder.create).not.toHaveBeenCalled();
    expect(tx.user.findUniqueOrThrow).not.toHaveBeenCalled();
    expect(result.id).toBe('appt-1');
  });

  it('creates reminder and appointment atomically', async () => {
    const tx = mockTx();
    tx.reminder.create.mockResolvedValue({ id: 'reminder-new-1', contentVariables: {} });
    tx.appointment.create.mockResolvedValue({
      id: 'appt-1',
      reminderId: 'reminder-new-1',
      patient: { id: 'patient-1', name: 'John', lastName: 'Doe', email: 'john@test.com' },
      reminder: { id: 'reminder-new-1' },
      appointmentLocation: { id: 'loc-1', name: 'Office', isVirtual: false },
      appointmentType: { id: 'type-1', name: 'Consult' },
    });
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn(tx));

    const dtoWithReminder = {
      ...validDto,
      reminder: {
        channel: 'WHATSAPP' as const,
        to: '+15551234567',
        sendMode: 'SCHEDULED' as const,
        status: 'PENDING' as const,
        sendAt: futureDate,
      },
    };

    await appointmentService.create(dtoWithReminder, 'user-1');

    expect(tx.reminder.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        channel: 'WHATSAPP',
        to: '+15551234567',
        sendMode: 'SCHEDULED',
        patientId: 'patient-1',
        userId: 'user-1',
      }),
    }));
    expect(tx.appointment.create).toHaveBeenCalled();
    expect(tx.reminder.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'reminder-new-1' },
      data: { appointmentId: 'appt-1' },
    }));
  });

  it('throws when virtual appointment has no meeting URL', async () => {
    const tx = mockTx();
    tx.reminder.create.mockResolvedValue({ id: 'reminder-new-1', contentVariables: {} });
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn(tx));
    tx.appointmentLocation.findFirst.mockResolvedValue({ id: 'loc-1', isVirtual: true });

    const dtoWithReminder = {
      ...validDto,
      reminder: {
        channel: 'WHATSAPP' as const,
        to: '+15551234567',
        sendMode: 'SCHEDULED' as const,
        status: 'PENDING' as const,
        sendAt: futureDate,
        contentVariables: { '1': 'John' },
      },
    };

    await expect(appointmentService.create(dtoWithReminder, 'user-1')).rejects.toThrow('A meeting URL is required for virtual appointments');
  });

  it('creates virtual appointment with explicit meeting URL', async () => {
    const tx = mockTx();
    tx.reminder.create.mockResolvedValue({ id: 'reminder-new-1', contentVariables: {} });
    tx.appointment.create.mockResolvedValue({
      id: 'appt-1',
      reminderId: 'reminder-new-1',
      patient: { id: 'patient-1', name: 'John', lastName: 'Doe', email: 'john@test.com' },
      reminder: { id: 'reminder-new-1', channel: 'WHATSAPP', status: 'PENDING' },
      appointmentLocation: { id: 'loc-1', name: 'Virtual', isVirtual: true },
      appointmentType: { id: 'type-1', name: 'Consult' },
      meetingUrl: 'https://meet.google.com/manual-url',
    });
    tx.appointment.findFirst.mockImplementation(async (args?: { where?: { startAt?: unknown } }) => (args?.where?.startAt ? null : {
      id: 'appt-1',
      startAt: new Date(futureDate),
      endAt: new Date(validDto.endAt),
      timezone: 'America/Bogota',
      patientId: 'patient-1',
      userId: 'user-1',
      meetingUrl: 'https://meet.google.com/manual-url',
      patient: { id: 'patient-1', name: 'John', lastName: 'Doe', email: 'john@test.com' },
      reminder: { id: 'reminder-new-1', channel: 'WHATSAPP', status: 'PENDING' },
      appointmentLocation: { id: 'loc-1', name: 'Virtual', isVirtual: true },
      appointmentType: { id: 'type-1', name: 'Consult' },
    }));
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn(tx));
    tx.appointmentLocation.findFirst.mockResolvedValue({ id: 'loc-1', isVirtual: true });

    const dtoWithReminder = {
      ...validDto,
      meetingUrl: 'https://meet.google.com/manual-url',
      reminder: {
        channel: 'WHATSAPP' as const,
        to: '+15551234567',
        sendMode: 'SCHEDULED' as const,
        status: 'PENDING' as const,
        sendAt: futureDate,
        contentVariables: { '1': 'John' },
      },
    };

    await appointmentService.create(dtoWithReminder, 'user-1');

    expect(tx.reminder.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'reminder-new-1', status: { in: [ 'PENDING', 'FAILED' ] } },
      data: expect.objectContaining({ contentVariables: expect.objectContaining({ '5': 'https://meet.google.com/manual-url' }) }),
    }));
  });

  it('rolls back if appointment creation fails after reminder creation', async () => {
    const tx = mockTx();
    tx.reminder.create.mockResolvedValue({ id: 'reminder-new-1', contentVariables: {} });
    tx.appointment.create.mockRejectedValue(new Error('DB error'));
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn(tx));

    const dtoWithReminder = {
      ...validDto,
      reminder: {
        channel: 'WHATSAPP' as const,
        to: '+15551234567',
        sendMode: 'IMMEDIATE' as const,
        status: 'PENDING' as const,
      },
    };

    await expect(appointmentService.create(dtoWithReminder, 'user-1')).rejects.toThrow('DB error');
    expect(tx.reminder.create).toHaveBeenCalled();
    expect(tx.appointment.create).toHaveBeenCalled();
  });

  it('creates IMMEDIATE reminder without sendAt', async () => {
    const tx = mockTx();
    tx.reminder.create.mockResolvedValue({ id: 'reminder-new-1', contentVariables: {} });
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn(tx));

    const dtoWithImmediate = {
      ...validDto,
      reminder: {
        channel: 'SMS' as const,
        to: '+15559876543',
        sendMode: 'IMMEDIATE' as const,
        status: 'PENDING' as const,
      },
    };

    await appointmentService.create(dtoWithImmediate, 'user-1');

    expect(tx.reminder.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        sendMode: 'IMMEDIATE',
        sendAt: expect.any(Date),
      }),
    }));
  });

  it('throws when type is not found', async () => {
    const tx = mockTx();
    tx.appointmentType.findFirst.mockResolvedValue(null);
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn(tx));

    await expect(
      appointmentService.create({ ...validDto, typeId: 'bad' }, 'user-1')
    ).rejects.toThrow();
  });

  it('throws when patient is not found', async () => {
    const tx = mockTx();
    tx.patient.findFirst.mockResolvedValue(null);
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn(tx));

    await expect(
      appointmentService.create(validDto, 'user-1')
    ).rejects.toThrow();
  });

});

describe('appointmentService.update', () => {
  const existingAppt = {
    id: 'appt-1',
    startAt: new Date(),
    endAt: new Date(),
    patientId: 'patient-1',
    userId: 'user-1',
    reminderId: null,
    meetingUrl: null,
    patient: { id: 'patient-1', name: 'John', lastName: 'Doe', email: 'john@test.com' },
    reminder: null,
    appointmentLocation: { id: 'loc-1', name: 'Office', isVirtual: false },
    appointmentType: { id: 'type-1', name: 'Consult' },
  };

  it('updates appointment without reminder change', async () => {
    const tx = mockTx(existingAppt);
    const updatedAppt = { ...existingAppt, price: 200 };
    tx.appointment.update.mockResolvedValue(updatedAppt);
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn(tx));

    const result = await appointmentService.update('appt-1', { price: 200 }, 'user-1');

    expect(tx.appointment.update).toHaveBeenCalled();
    expect(tx.user.findUniqueOrThrow).not.toHaveBeenCalled();
    expect(result.id).toBe('appt-1');
  });

  it('creates reminder when adding to existing appointment', async () => {
    const tx = mockTx(existingAppt);
    tx.reminder.create.mockResolvedValue({ id: 'reminder-new-1', contentVariables: {} });
    tx.appointment.update.mockResolvedValue({ ...existingAppt, reminderId: 'reminder-new-1' });
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn(tx));

    await appointmentService.update('appt-1', {
      reminder: {
        channel: 'WHATSAPP',
        to: '+15551234567',
        sendMode: 'IMMEDIATE',
        status: 'PENDING',
      },
    } as Parameters<typeof appointmentService.update>[1], 'user-1');

    expect(tx.reminder.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ channel: 'WHATSAPP', to: '+15551234567' }),
    }));
    expect(tx.appointment.update).toHaveBeenCalled();
  });

  it('cancels existing reminder when sending null', async () => {
    const apptWithReminder = {
      ...existingAppt,
      reminderId: 'reminder-1',
      reminder: { id: 'reminder-1', status: 'PENDING', contentVariables: {} },
    };
    const tx = mockTx(apptWithReminder);
    tx.appointment.update.mockResolvedValue({ ...apptWithReminder, reminderId: null });
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn(tx));

    await appointmentService.update('appt-1', { reminder: null } as Parameters<typeof appointmentService.update>[1], 'user-1');

    expect(tx.reminder.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'reminder-1' },
      data: { status: 'CANCELLED' },
    }));
    expect(tx.appointment.update).toHaveBeenCalled();
  });

  it('unlinks non-PENDING reminder without cancelling it', async () => {
    const apptWithSentReminder = {
      ...existingAppt,
      reminderId: 'reminder-1',
      reminder: { id: 'reminder-1', status: 'SENT', contentVariables: {} },
    };
    const tx = mockTx(apptWithSentReminder);
    tx.appointment.update.mockResolvedValue({ ...apptWithSentReminder, reminderId: null });
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn(tx));

    await appointmentService.update('appt-1', { reminder: null } as Parameters<typeof appointmentService.update>[1], 'user-1');

    expect(tx.reminder.update).not.toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'CANCELLED' }),
    }));
    expect(tx.appointment.update).toHaveBeenCalled();
  });

  it('updates existing reminder fields', async () => {
    const apptWithReminder = {
      ...existingAppt,
      reminderId: 'reminder-1',
      reminder: { id: 'reminder-1', status: 'PENDING', sendMode: 'IMMEDIATE', sendAt: new Date('2026-11-01T12:00:00Z'), contentVariables: { '1': 'old' } },
    };
    const tx = mockTx(apptWithReminder);
    tx.appointment.update.mockResolvedValue(apptWithReminder);
    tx.reminder.update.mockResolvedValue({ ...apptWithReminder.reminder, channel: 'SMS', to: '+15559876543' });
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn(tx));

    await appointmentService.update('appt-1', {
      reminder: {
        channel: 'SMS',
        to: '+15559876543',
        sendMode: 'IMMEDIATE',
        status: 'PENDING',
      },
    } as Parameters<typeof appointmentService.update>[1], 'user-1');

    expect(tx.reminder.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'reminder-1' },
      data: expect.objectContaining({ channel: 'SMS', to: '+15559876543' }),
    }));
  });

});
