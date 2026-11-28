import type { AuditLog } from '../../generated/prisma/client.ts';
import { EntityType } from '../../generated/prisma/enums.ts';
import { FAMILY_TEMPLATE, INDIVIDUAL_TEMPLATE } from '../patient-types/migrated-templates.js';

const RECORD_DATA_PREFIX = 'data.';

const MIGRATED_LABELS = new Map(
  [ INDIVIDUAL_TEMPLATE, FAMILY_TEMPLATE ].flatMap((t) => t.sections.flatMap((s) => s.fields.map((f) => [ f.key, f.label ] as const))),
);

/**
 * Rows written before `fieldLabels` existed name a migrated field either as its release A column (`genogram`) or as
 * `data.genogram` with the same key, so the migrated templates label both.
 */
export function withRecordFieldLabels(log: AuditLog): AuditLog {
  if (log.entityType !== EntityType.MEDICAL_RECORD || log.fieldLabels !== null) return log;
  const entries = log.affectedFields.flatMap((field) => {
    const key = field.startsWith(RECORD_DATA_PREFIX) ? field.slice(RECORD_DATA_PREFIX.length) : field;
    const label = MIGRATED_LABELS.get(key);
    return label === undefined ? [] : [ [ field, label ] as const ];
  });
  return entries.length > 0 ? { ...log, fieldLabels: Object.fromEntries(entries) } : log;
}
