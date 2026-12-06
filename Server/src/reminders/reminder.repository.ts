import { Prisma, ReminderStatus, type Reminder, Channel } from '../../generated/prisma/client.ts';
import { prisma, type TransactionClient } from '../utils/prisma/prisma-client.js';
import type { CreateReminderDto, UpdateReminderDto, ListRemindersQuery, ReminderStatsQuery } from './reminder.schemas.js';
import { PatientNotFoundError } from '../utils/errors/errors.js';
import { ReminderAppointmentLinkedError, ReminderNotFoundError } from './reminder.errors.js';
import { AppointmentNotFoundError } from '../appointments/appointment.errors.js';
import { paginate, type Paginated } from '../utils/api/pagination.js';
import { reminderInclude, type ReminderWithRelations, type ReminderStats } from './reminder.types.js';
import { buildUpdateData } from '../utils/prisma/build-update-data.js';
import { getCurrentMonthBoundsInTz } from '../utils/time/time-utils.js';
import { softDelete, restore } from '../utils/prisma/softDelete.js';
import { contactHash } from '../utils/encryption/blind-index.js';
import { MATCH_NOTHING, patientSearchWhere } from '../utils/encryption/pii-search.js';

export const reminderRepository = {
  async create(dto: CreateReminderDto, userId: string, tx: TransactionClient = prisma): Promise<ReminderWithRelations> {
    const patient = await tx.patient.findFirst({ where: { id: dto.patientId, userId } });
    if (!patient) throw new PatientNotFoundError(dto.patientId);
    if (dto.appointmentId) {
      const appointment = await tx.appointment.findFirst({
        where: { id: dto.appointmentId, userId, patientId: dto.patientId, isDeleted: false },
        select: { reminder: { select: { id: true } } },
      });
      if (!appointment) throw new AppointmentNotFoundError(dto.appointmentId);
      if (appointment.reminder) throw new ReminderAppointmentLinkedError(dto.appointmentId);
    }
    return tx.reminder.create({
      data: {
        channel: dto.channel,
        contentSid: dto.contentSid || null,
        ...(dto.contentVariables && { contentVariables: dto.contentVariables }),
        messageId: dto.messageId || null,
        sendMode: dto.sendMode,
        patientId: dto.patientId,
        userId,
        appointmentId: dto.appointmentId || null,
        sendAt: new Date(dto.sendAt),
        status: dto.status ?? ReminderStatus.PENDING,
        to: dto.to,
        body: dto.body || null,
        subject: dto.subject || null,
      },
      include: reminderInclude,
    });
  },

  async findById(id: string, userId: string): Promise<Reminder> {
    const reminder = await prisma.reminder.findFirst({
      where: { id, userId },
      include: reminderInclude,
    });
    if (!reminder) throw new ReminderNotFoundError(id);
    return reminder;
  },

  async findMany(query: ListRemindersQuery, userId: string): Promise<Paginated<ReminderWithRelations>> {
    const { status, search, patientId, dateTo, dateFrom, page, pageSize, orderBy, order, includeDeleted } = query;
    const skip = (page - 1) * pageSize;

    const where: Prisma.ReminderWhereInput = {
      userId,
      ...(includeDeleted ? {} : { isDeleted: false }),
      ...(status && {
        status: Array.isArray(status) ? { in: status } : status
      }),
      ...(search && {
        OR: [
          ...((Object.values(Channel) as Channel[])
            .filter(c => c.toLowerCase().includes(search.toLowerCase()))
            .map(c => ({ channel: c }))),
          ...(contactHash(search.trim()) ? [ { toHash: contactHash(search.trim()) } ] : []),
          ...(patientSearchWhere(search) ? [ { patient: patientSearchWhere(search)! } ] : []),
          MATCH_NOTHING,
        ]
      }),
      ...(patientId && { patientId: patientId }),
      ...(dateFrom || dateTo
        ? {
          sendAt: {
            ...(dateFrom && { gte: dateFrom }),
            ...(dateTo && { lte: dateTo }),
          },
        } : {})
    };

    return paginate(
      prisma.reminder.findMany({ where, skip, take: pageSize, orderBy: { [ orderBy ]: order }, include: reminderInclude }),
      prisma.reminder.count({ where }),
      page,
      pageSize,
    );
  },

  async update(id: string, dto: UpdateReminderDto, userId: string): Promise<ReminderWithRelations> {
    await reminderRepository.findById(id, userId);

    const data = buildUpdateData(
      dto,
      [ 'channel', 'contentSid', 'contentVariables', 'error', 'errorCode', 'messageId', 'sendMode', 'sendAt', 'status', 'body', 'subject' ],
    );

    // Handle status-based timestamp field
    if (dto.status === ReminderStatus.SENT) {
      (data as Record<string, unknown>).sentAt = new Date();
    }

    return prisma.reminder.update({
      where: { id },
      data,
      include: reminderInclude,
    });
  },

  async cancel(id: string, userId: string): Promise<ReminderWithRelations> {
    await reminderRepository.findById(id, userId);
    return prisma.reminder.update({ where: { id }, data: { status: 'CANCELLED' }, include: reminderInclude });
  },

  async delete(id: string, userId: string): Promise<ReminderWithRelations> {
    await reminderRepository.findById(id, userId);
    return softDelete(prisma.reminder, id, userId, reminderInclude) as Promise<ReminderWithRelations>;
  },

  async restore(id: string, userId: string): Promise<ReminderWithRelations> {
    await reminderRepository.findById(id, userId);
    return restore(prisma.reminder, id, userId, reminderInclude) as Promise<ReminderWithRelations>;
  },

  async retry(id: string, sendAt: Date): Promise<ReminderWithRelations> {
    return prisma.reminder.update({
      where: { id },
      data: {
        status: ReminderStatus.PENDING,
        error: null,
        errorCode: null,
        retryCount: { increment: 1 },
        messageId: null,
        sentAt: null,
        sendAt,
      },
      include: reminderInclude,
    });
  },

  async getStats(query: ReminderStatsQuery, userId: string, timezone = 'UTC'): Promise<ReminderStats> {
    const { patientId, dateFrom, dateTo } = query;

    // Default to current month in user's timezone when no range specified
    let effectiveFrom = dateFrom;
    let effectiveTo = dateTo;
    if (!dateFrom && !dateTo) {
      const { start, end } = getCurrentMonthBoundsInTz(timezone);
      effectiveFrom = start.toISOString();
      effectiveTo = end.toISOString();
    }

    const where: Prisma.ReminderWhereInput = {
      userId,
      ...(patientId && { patientId }),
      ...(effectiveFrom || effectiveTo
        ? {
          sendAt: {
            ...(effectiveFrom && { gte: new Date(effectiveFrom) }),
            ...(effectiveTo && { lte: new Date(effectiveTo) }),
          },
        }
        : {}),
    };

    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setUTCHours(23, 59, 59, 999);

    const [ statusGroups, channelGroups, todayCount ] = await prisma.$transaction([
      prisma.reminder.groupBy({
        by: [ 'status' ],
        _count: { id: true },
        orderBy: { status: 'asc' },
        where,
      }),
      prisma.reminder.groupBy({
        by: [ 'channel' ],
        _count: { id: true },
        orderBy: { channel: 'asc' },
        where,
      }),
      prisma.reminder.count({
        where: { ...where, sendAt: { gte: todayStart, lte: todayEnd } },
      }),
    ]);

    const byStatus: Record<string, number> = Object.fromEntries(
      Object.values(ReminderStatus).map(s => [ s, 0 ])
    );
    for (const group of statusGroups) {
      byStatus[ group.status ] = (group._count as { id: number }).id;
    }

    const byChannel: Record<string, number> = Object.fromEntries(
      Object.values(Channel).map(c => [ c, 0 ])
    );
    for (const group of channelGroups) {
      byChannel[ group.channel ] = (group._count as { id: number }).id;
    }

    const total = Object.values(byStatus).reduce((sum, n) => sum + n, 0);

    return { total, todayCount, byStatus, byChannel };
  },
};
