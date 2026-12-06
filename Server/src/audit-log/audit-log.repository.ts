import type { AuditLog } from '../../generated/prisma/client.ts';
import { Prisma } from '../../generated/prisma/client.ts';
import { prisma, type TransactionClient } from '../utils/prisma/prisma-client.js';
import type { CreateAuditLogDto, ListAuditLogsQuery } from './audit-log.schemas.js';
import { AuditLogNotFoundError } from './audit-log.errors.js';
import { paginate, buildPaginatedResult, type Paginated } from '../utils/api/pagination.js';
import { ActionSource } from '../../generated/prisma/enums.js';
import { DEFAULT_LANGUAGE, type Language } from '../i18n/languages.js';
import { localizeAuditLog } from './audit-message.js';

export interface PortalPatientFilter {
  patientId: string;
  actorIds: string[];
}

function portalPatientMatch({ patientId, actorIds }: PortalPatientFilter): Prisma.AuditLogWhereInput[] {
  return [
    { portalPatientId: patientId },
    ...(actorIds.length > 0 ? [ { portalPatientId: null, actorId: { in: actorIds } } ] : []),
  ];
}

export const auditLogRepository = {
  async create(dto: CreateAuditLogDto, tx?: TransactionClient): Promise<AuditLog> {
    const client = tx ?? prisma;
    return client.auditLog.create({
      data: {
        userId: dto.userId,
        actorId: dto.actorId,
        actorDisplayName: dto.actorDisplayName,
        actorKey: dto.actorKey ?? null,
        entityType: dto.entityType,
        entityId: dto.entityId,
        actionType: dto.actionType,
        source: dto.source,
        description: dto.description ?? null,
        messageKey: dto.messageKey ?? null,
        messageParams: (dto.messageParams as Prisma.InputJsonValue | null | undefined) ?? Prisma.DbNull,
        affectedFields: dto.affectedFields,
        fieldsBefore: (dto.fieldsBefore as Prisma.InputJsonValue) ?? Prisma.DbNull,
        fieldsAfter: (dto.fieldsAfter as Prisma.InputJsonValue) ?? Prisma.DbNull,
        ipAddress: dto.ipAddress ?? null,
        portalPatientId: dto.portalPatientId ?? null,
        fieldLabels: dto.fieldLabels ?? Prisma.DbNull,
      },
    });
  },

  async findById(id: string, userId: string): Promise<AuditLog> {
    const log = await prisma.auditLog.findFirst({ where: { id, userId } });
    if (!log) throw new AuditLogNotFoundError(id);
    return log;
  },

  async findMany(
    userId: string,
    query: Omit<ListAuditLogsQuery, 'portalPatientId'>,
    portalPatient?: PortalPatientFilter,
    language: Language = DEFAULT_LANGUAGE,
  ): Promise<Paginated<AuditLog>> {
    const { entityType, entityId, actionType, source, actorId, search, dateFrom, dateTo, orderBy, order, page, pageSize } = query;
    const eventTimeFilter: Prisma.DateTimeFilter = {
      ...(dateFrom && { gte: new Date(dateFrom) }),
      ...(dateTo && { lte: new Date(dateTo) }),
    };

    const needsInMemorySearch = search && search.trim().length > 0;

    const entityTypes = entityType ? (Array.isArray(entityType) ? entityType : [ entityType ]) : undefined;
    const actionTypes = actionType ? (Array.isArray(actionType) ? actionType : [ actionType ]) : undefined;
    const sources = source ? (Array.isArray(source) ? source : [ source ]) : undefined;

    const where: Prisma.AuditLogWhereInput = {
      userId,
      ...(entityTypes && { entityType: { in: entityTypes } }),
      ...(entityId && { entityId }),
      ...(actionTypes && { actionType: { in: actionTypes } }),
      ...(sources && { source: { in: sources } }),
      ...(actorId && { actorId }),
      ...(portalPatient && { AND: [ { source: ActionSource.PUBLIC_PORTAL }, { OR: portalPatientMatch(portalPatient) } ] }),
      // Encrypted fields (actorDisplayName, messageParams, description) cannot be searched via SQL LIKE.
      // When search is provided, it's deferred to in-memory filtering of the text as the viewer reads it.
      ...(Object.keys(eventTimeFilter).length > 0 && { eventTimeUtc: eventTimeFilter }),
    };

    if (!needsInMemorySearch) {
      return paginate(
        prisma.auditLog.findMany({
          where,
          orderBy: { [ orderBy ]: order },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        prisma.auditLog.count({ where }),
        page,
        pageSize,
      );
    }

    // In-memory search: fetch a superset, decrypt, filter, then paginate.
    const UPPERBOUND = 1000;
    const allRecords = await prisma.auditLog.findMany({
      where,
      orderBy: { [ orderBy ]: order },
      take: UPPERBOUND,
    });

    const lowerSearch = search!.toLowerCase();
    const matched = allRecords.filter((r) => {
      const shown = localizeAuditLog(r, language);
      const haystack = `${shown.actorDisplayName} ${shown.description ?? ''} ${r.entityId}`.toLowerCase();
      return haystack.includes(lowerSearch);
    });

    const total = matched.length;
    const start = (page - 1) * pageSize;
    const paged = matched.slice(start, start + pageSize);

    return buildPaginatedResult(paged, total, page, pageSize);
  },
};
