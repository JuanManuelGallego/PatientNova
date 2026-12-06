import type { CreateAuditLogDto } from './audit-log.schemas.js';
import { getAuditContext } from './audit-log-context.js';
import { auditLogService } from './audit-log.service.js';
import { EntityType, ActionType, ActionSource } from '../../generated/prisma/enums';
import type { TransactionClient } from '../utils/prisma/prisma-client.js';
import type { AuditActorKey, AuditMessage } from './audit-message.js';

export function computeDiff(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  fields: string[],
): { affectedFields: string[]; fieldsBefore: Record<string, unknown> | null; fieldsAfter: Record<string, unknown> | null } {
  const affectedFields: string[] = [];
  const fieldsBefore: Record<string, unknown> = {};
  const fieldsAfter: Record<string, unknown> = {};

  for (const field of fields) {
    const b = before[field];
    const a = after[field];
    if (JSON.stringify(b) !== JSON.stringify(a)) {
      affectedFields.push(field);
      fieldsBefore[field] = b;
      fieldsAfter[field] = a;
    }
  }

  return {
    affectedFields,
    fieldsBefore: affectedFields.length > 0 ? fieldsBefore : null,
    fieldsAfter: affectedFields.length > 0 ? fieldsAfter : null,
  };
}

type AuditEntryOverrides = Omit<Partial<CreateAuditLogDto>, 'userId' | 'description' | 'messageKey' | 'messageParams' | 'actorKey'>
  & Pick<CreateAuditLogDto, 'userId'>
  & { message?: AuditMessage; actorKey?: AuditActorKey | null };

export function buildAuditEntry({ message, ...overrides }: AuditEntryOverrides): CreateAuditLogDto {
  const ctx = getAuditContext();
  const ownActor = overrides.actorId !== undefined || overrides.actorDisplayName !== undefined;
  const source = overrides.source ?? ctx?.source ?? (ctx ? ActionSource.API : ActionSource.JOB);
  const portalPatientId = ctx?.portalPatientId
    ?? (source === ActionSource.PUBLIC_PORTAL && overrides.entityType === EntityType.PATIENT ? overrides.entityId : undefined);
  return {
    actorId: ctx?.actorId ?? 'system',
    actorDisplayName: ctx?.actorDisplayName ?? 'Sistema',
    actorKey: ownActor ? null : ctx ? ctx.actorKey ?? null : 'system',
    entityType: EntityType.USER,
    entityId: '',
    actionType: ActionType.CREATE,
    messageKey: message?.key ?? null,
    messageParams: message?.params ?? null,
    ...overrides,
    source,
    affectedFields: overrides.affectedFields ?? [],
    ipAddress: 'ipAddress' in overrides ? overrides.ipAddress : ctx?.ipAddress,
    portalPatientId: 'portalPatientId' in overrides ? overrides.portalPatientId : portalPatientId,
    userId: overrides.userId,
  };
}

export async function logAudit(params: {
  entityType: EntityType;
  entityId: string;
  actionType: ActionType;
  message: AuditMessage;
  source?: ActionSource;
  actorId?: string;
  actorDisplayName?: string;
  actorKey?: AuditActorKey;
  affectedFields?: string[];
  fieldsBefore?: Record<string, unknown> | null;
  fieldsAfter?: Record<string, unknown> | null;
  fieldLabels?: Record<string, string> | null;
  tx?: TransactionClient;
  userId: string;
  required?: boolean;
}): Promise<void> {
  const { required, ...entry } = params;
  if (required) {
    await auditLogService.createOrThrow(buildAuditEntry(entry), params.tx);
    return;
  }
  await auditLogService.create(buildAuditEntry(entry), params.tx);
}
