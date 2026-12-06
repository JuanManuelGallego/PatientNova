import { auditLogRepository, type PortalPatientFilter } from './audit-log.repository.js';
import { logger } from '../utils/api/logger.js';
import { prisma } from '../utils/prisma/prisma-client.js';
import { buildPaginatedResult, type Paginated } from '../utils/api/pagination.js';
import { portalActorId } from './audit-actors.js';
import { withRecordFieldLabels } from './record-field-labels.js';
import { localizeAuditLog } from './audit-message.js';
import { loadUserLanguage } from '../users/user-language.js';
import type { CreateAuditLogDto, ListAuditLogsQuery } from './audit-log.schemas.js';
import type { AuditLog } from '../../generated/prisma/client.ts';
import type { TransactionClient } from '../utils/prisma/prisma-client.js';

async function portalPatientFilter(userId: string, patientId: string): Promise<PortalPatientFilter | null> {
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, userId },
    select: { email: true, whatsappNumber: true, whatsappUnverified: true, smsNumber: true },
  });
  if (!patient) return null;
  const contacts = [ patient.email, patient.whatsappUnverified ? null : patient.whatsappNumber, patient.smsNumber ];
  const actorIds = [ ...new Set(contacts.filter((c): c is string => !!c).map((c) => portalActorId(userId, c))) ];
  return { patientId, actorIds };
}

export const auditLogService = {
  async findById(id: string, userId: string): Promise<AuditLog> {
    const [ log, language ] = await Promise.all([ auditLogRepository.findById(id, userId), loadUserLanguage(userId) ]);
    return localizeAuditLog(withRecordFieldLabels(log), language);
  },

  async findMany(userId: string, query: ListAuditLogsQuery): Promise<Paginated<AuditLog>> {
    const { portalPatientId, ...rest } = query;
    const filter = portalPatientId ? await portalPatientFilter(userId, portalPatientId) : undefined;
    if (filter === null) return buildPaginatedResult<AuditLog>([], 0, query.page, query.pageSize);
    const language = await loadUserLanguage(userId);
    const result = await auditLogRepository.findMany(userId, rest, filter, language);
    return { ...result, data: result.data.map((log) => localizeAuditLog(withRecordFieldLabels(log), language)) };
  },

  async createOrThrow(dto: CreateAuditLogDto, tx?: TransactionClient) {
    const log = await auditLogRepository.create(dto, tx);
    logger.info({ auditLogId: log.id, entityType: log.entityType, entityId: log.entityId, actionType: log.actionType }, 'Audit log created');
    return log;
  },

  async create(dto: CreateAuditLogDto, tx?: TransactionClient) {
    try {
      return await auditLogService.createOrThrow(dto, tx);
    } catch (err) {
      logger.error({ err, entityType: dto.entityType, entityId: dto.entityId, actionType: dto.actionType }, 'Failed to create audit log');
    }
  },
};
