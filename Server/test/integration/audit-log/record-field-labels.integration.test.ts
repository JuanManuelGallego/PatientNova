import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '../../../src/utils/prisma/prisma-client.js';
import { auditLogRouter } from '../../../src/audit-log/audit-log.routes.js';
import { medicalRecordRouter } from '../../../src/medical-records/medical-record.routes.js';
import { FAMILY_TEMPLATE_WITH_LEGACY } from '../../../src/patient-types/migrated-templates.js';
import type { RecordTemplate } from '../../../src/patient-types/record-template.js';
import { ActionSource, ActionType, EntityType } from '../../../generated/prisma/enums.ts';
import { createTestPatient, createTestUser, invokeRoute } from '../helpers.js';

let userId: string;
let patientId: string;
let patientTypeId: string;

beforeEach(async () => {
  userId = (await createTestUser()).id;
  const patient = await createTestPatient(userId);
  patientId = patient.id;
  patientTypeId = patient.patientTypeId;
  await prisma.patientType.update({
    where: { id: patientTypeId },
    data: { name: 'Familia', template: FAMILY_TEMPLATE_WITH_LEGACY as never },
  });
});

const req = (extra: Record<string, unknown>) => ({ user: { id: userId, timezone: 'America/Bogota' }, ip: '127.0.0.1', ...extra });

async function listRecordAudits(entityId: string) {
  const res = await invokeRoute(auditLogRouter, 'get', '/', req({ query: { entityType: EntityType.MEDICAL_RECORD, entityId, order: 'asc' } }));
  expect(res.statusCode).toBe(200);
  return (res.body as any).data.data as { actionType: string; affectedFields: string[]; fieldLabels: Record<string, string> | null }[];
}

async function getAudit(id: string) {
  const res = await invokeRoute(auditLogRouter, 'get', `/${id}`, req({ params: { id } }));
  expect(res.statusCode).toBe(200);
  return (res.body as any).data as { fieldLabels: Record<string, string> | null };
}

function legacyRow(affectedFields: string[]) {
  return prisma.auditLog.create({
    data: {
      userId,
      actorId: userId,
      actorDisplayName: 'Ana',
      entityType: EntityType.MEDICAL_RECORD,
      entityId: crypto.randomUUID(),
      actionType: ActionType.UPDATE,
      source: ActionSource.API,
      description: 'Historia clínica actualizada',
      affectedFields,
      fieldsBefore: Object.fromEntries(affectedFields.map((f) => [ f, null ])),
      fieldsAfter: Object.fromEntries(affectedFields.map((f) => [ f, 'x' ])),
    },
  });
}

describe('record field labels on audit rows', () => {
  it('stores the label each field had when it was written, so a later rename leaves old rows alone', async () => {
    const created = await invokeRoute(medicalRecordRouter, 'post', '/', req({ body: { patientId, name: 'Ana', data: { genogram: 'g' } } }));
    expect(created.statusCode).toBe(201);
    const id = (created.body as any).data.id as string;
    const patch = await invokeRoute(medicalRecordRouter, 'patch', `/${id}`, req({ params: { id }, body: { data: { genogram: 'g2', rule: 'r' } } }));
    expect(patch.statusCode).toBe(200);

    const renamed: RecordTemplate = structuredClone(FAMILY_TEMPLATE_WITH_LEGACY);
    for (const field of renamed.sections.flatMap((s) => s.fields)) {
      if (field.key === 'genogram') field.label = 'Genograma familiar';
    }
    await prisma.patientType.update({ where: { id: patientTypeId }, data: { template: renamed as never } });

    const [ create, update ] = await listRecordAudits(id);
    expect(create!.fieldLabels).toEqual({ 'data.genogram': 'Genograma' });
    expect(update!.fieldLabels).toEqual({ 'data.genogram': 'Genograma', 'data.rule': 'Reglas' });
  });

  it('stores no labels when only identity fields change', async () => {
    const created = await invokeRoute(medicalRecordRouter, 'post', '/', req({ body: { patientId, name: 'Ana' } }));
    const id = (created.body as any).data.id as string;
    await invokeRoute(medicalRecordRouter, 'patch', `/${id}`, req({ params: { id }, body: { name: 'Bea' } }));
    const rows = await prisma.auditLog.findMany({ where: { entityId: id } });
    expect(rows.map((r) => r.fieldLabels)).toEqual([ null, null ]);
  });

  it('serves a release A row naming the old column with its migrated label', async () => {
    const row = await legacyRow([ 'genogram', 'name' ]);
    const [ listed ] = await listRecordAudits(row.entityId);
    expect(listed!.fieldLabels).toEqual({ genogram: 'Genograma' });
    expect((await getAudit(row.id)).fieldLabels).toEqual({ genogram: 'Genograma' });
  });

  it('serves a data.<key> row written without labels with the migrated label', async () => {
    const row = await legacyRow([ 'data.genogram', 'data.motivoNuevo' ]);
    const [ listed ] = await listRecordAudits(row.entityId);
    expect(listed!.fieldLabels).toEqual({ 'data.genogram': 'Genograma' });
    expect((await getAudit(row.id)).fieldLabels).toEqual({ 'data.genogram': 'Genograma' });
  });
});
