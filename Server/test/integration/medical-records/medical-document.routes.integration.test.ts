import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '../../../src/utils/prisma/prisma-client.js';
import { medicalRecordRouter } from '../../../src/medical-records/medical-record.routes.js';
import { createTestUser, createTestPatient, invokeRoute } from '../helpers.js';
import { ActionType, EntityType } from '../../../generated/prisma/enums.ts';

const MAX_BYTES = 5 * 1024 * 1024;
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

let userId: string;
let recordId: string;

async function createRecord(ownerId: string): Promise<string> {
  const patient = await createTestPatient(ownerId);
  const record = await prisma.medicalRecord.create({ data: { patientId: patient.id, name: 'Ana Ruiz' } });
  return record.id;
}

beforeEach(async () => {
  userId = (await createTestUser()).id;
  recordId = await createRecord(userId);
});

const dataUrl = (bytes: Buffer, mime = 'application/pdf') => `data:${mime};base64,${bytes.toString('base64')}`;
const FIRST = Buffer.from('%PDF-1.4 primer archivo');
const SECOND = Buffer.from('segundo archivo, otro tipo');

function call(method: string, path: string, params: Record<string, string>, body?: Record<string, unknown>, ownerId = userId) {
  return invokeRoute(medicalRecordRouter, method, path, {
    user: { id: ownerId, timezone: 'America/Bogota' }, ip: '127.0.0.1', params, ...(body && { body }),
  });
}

const upload = (body: Record<string, unknown>, id = recordId, ownerId = userId) =>
  call('post', `/${id}/documents`, { id }, body, ownerId);
const onDocument = (method: string, documentId: string, body?: Record<string, unknown>, id = recordId, ownerId = userId) =>
  call(method, `/${id}/documents/${documentId}`, { id, documentId }, body, ownerId);

async function uploadOk(name = 'informe.pdf', bytes = FIRST): Promise<string> {
  const res = await upload({ name, data: dataUrl(bytes) });
  expect(res.statusCode).toBe(201);
  return (res.body as any).data.id;
}

const audits = () => prisma.auditLog.findMany({
  where: { entityType: EntityType.MEDICAL_RECORD, entityId: recordId, actionType: ActionType.UPDATE },
  orderBy: { eventTimeUtc: 'asc' },
});
const storedDocuments = () => prisma.medicalDocument.findMany({ where: { medicalRecordId: recordId } });

describe('POST /:id/documents', () => {
  it('stores the file and answers metadata only, with size and type taken from the bytes', async () => {
    const res = await upload({ name: 'informe.pdf', data: dataUrl(FIRST), sizeBytes: 1, mimeType: 'text/plain' });

    expect(res.statusCode).toBe(201);
    const body = (res.body as any).data;
    expect(Object.keys(body).sort()).toEqual([ 'id', 'mimeType', 'name', 'sizeBytes', 'uploadedAt' ]);
    expect(body).toMatchObject({ name: 'informe.pdf', mimeType: 'application/pdf', sizeBytes: FIRST.length });
    const [ row ] = await storedDocuments();
    expect(row).toMatchObject({ id: body.id, data: dataUrl(FIRST), sizeBytes: FIRST.length });
  });

  it('treats a data URL without a type as a generic binary file', async () => {
    const res = await upload({ name: 'sin-tipo', data: `data:;base64,${FIRST.toString('base64')}` });
    expect((res.body as any).data.mimeType).toBe('application/octet-stream');
  });

  it('accepts exactly 5 MiB', async () => {
    const res = await upload({ name: 'grande.pdf', data: dataUrl(Buffer.alloc(MAX_BYTES, 1)) });
    expect(res.statusCode).toBe(201);
    expect((res.body as any).data.sizeBytes).toBe(MAX_BYTES);
  });

  it('refuses one byte over 5 MiB, whatever size the client claims', async () => {
    const res = await upload({ name: 'grande.pdf', data: dataUrl(Buffer.alloc(MAX_BYTES + 1, 1)), sizeBytes: 10 });
    expect(res.statusCode).toBe(400);
    expect((res.body as any).error).toBe('El archivo supera el límite de 5 MB');
    expect(await storedDocuments()).toHaveLength(0);
  });

  it.each([
    [ 'plain text', 'hola' ],
    [ 'a data URL that is not base64', 'data:text/plain,hola' ],
    [ 'broken base64', 'data:application/pdf;base64,@@@@' ],
    [ 'truncated base64', 'data:application/pdf;base64,JVBER' ],
    [ 'an empty file', 'data:application/pdf;base64,' ],
  ])('refuses %s', async (_label, data) => {
    const res = await upload({ name: 'x.pdf', data });
    expect(res.statusCode).toBe(400);
    expect(await storedDocuments()).toHaveLength(0);
  });

  it('refuses a blank name', async () => {
    expect((await upload({ name: '   ', data: dataUrl(FIRST) })).statusCode).toBe(400);
  });

  it('audits the new attachment by id, name, type and size, never its bytes', async () => {
    const id = await uploadOk();

    const [ row ] = await audits();
    expect(row!.affectedFields).toEqual([ 'documents' ]);
    expect(row!.fieldsBefore ?? {}).toEqual({});
    expect(row!.fieldsAfter).toEqual({ documents: [ { id, name: 'informe.pdf', mimeType: 'application/pdf', sizeBytes: FIRST.length } ] });
  });

  it('answers 404 on a record of another provider', async () => {
    const stranger = (await createTestUser()).id;
    expect((await upload({ name: 'x.pdf', data: dataUrl(FIRST) }, recordId, stranger)).statusCode).toBe(404);
    expect(await storedDocuments()).toHaveLength(0);
  });
});

describe('record reads and writes', () => {
  it('GET, list and PATCH carry attachment metadata only', async () => {
    const id = await uploadOk();
    const patient = await prisma.medicalRecord.findUniqueOrThrow({ where: { id: recordId } });

    const one = await call('get', `/${recordId}`, { id: recordId });
    const list = await invokeRoute(medicalRecordRouter, 'get', '/', {
      user: { id: userId }, query: { patientId: patient.patientId },
    });
    const patched = await call('patch', `/${recordId}`, { id: recordId }, { name: 'Ana R.' });

    for (const record of [ (one.body as any).data, (list.body as any).data.data[ 0 ], (patched.body as any).data ]) {
      expect(record.documents.map((d: object) => Object.keys(d).sort())).toEqual([ [ 'id', 'mimeType', 'name', 'sizeBytes', 'uploadedAt' ] ]);
      expect(record.documents[ 0 ].id).toBe(id);
    }
  });

  it('PATCH no longer replaces attachments, and its audit row never mentions them', async () => {
    await uploadOk();

    expect((await call('patch', `/${recordId}`, { id: recordId }, { documents: [] })).statusCode).toBe(400);
    expect((await call('patch', `/${recordId}`, { id: recordId }, { name: 'Otro', documents: [] })).statusCode).toBe(200);

    expect(await storedDocuments()).toHaveLength(1);
    const last = (await audits()).at(-1)!;
    expect(last.affectedFields).toEqual([ 'name' ]);
    expect(JSON.stringify([ last.fieldsBefore, last.fieldsAfter ])).not.toContain('informe.pdf');
  });

  it('POST of a record ignores attachments, and its audit row holds none', async () => {
    const patient = await createTestPatient(userId);
    const res = await call('post', '/', {}, {
      patientId: patient.id,
      documents: [ { id: MISSING_ID, name: 'x.pdf', mimeType: 'application/pdf', sizeBytes: 1, data: dataUrl(FIRST), uploadedAt: new Date().toISOString() } ],
    });

    expect(res.statusCode).toBe(201);
    expect((res.body as any).data.documents).toEqual([]);
    const [ row ] = await prisma.auditLog.findMany({ where: { entityId: (res.body as any).data.id } });
    expect(row!.affectedFields).toEqual([ 'patientId' ]);
    expect(JSON.stringify(row!.fieldsAfter)).not.toContain(FIRST.toString('base64'));
  });
});

describe('GET /:id/documents/:documentId', () => {
  it('sends the exact bytes as a private download', async () => {
    const id = await uploadOk();

    const res = await onDocument('get', id);

    expect(res.statusCode).toBe(200);
    expect(Buffer.compare(res.body as Buffer, FIRST)).toBe(0);
    expect(res.headers).toMatchObject({
      'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment', 'Cache-Control': 'private, no-store',
    });
  });

  it('answers 404 to another provider, through another record, and for an unknown id', async () => {
    const id = await uploadOk();
    const stranger = (await createTestUser()).id;
    const otherRecord = await createRecord(userId);

    expect((await onDocument('get', id, undefined, recordId, stranger)).statusCode).toBe(404);
    expect((await onDocument('get', id, undefined, otherRecord)).statusCode).toBe(404);
    expect((await onDocument('get', MISSING_ID)).statusCode).toBe(404);
  });
});

describe('PATCH /:id/documents/:documentId', () => {
  it('renames without touching the bytes and audits old and new metadata', async () => {
    const id = await uploadOk();

    const res = await onDocument('patch', id, { name: 'renombrado.pdf', data: dataUrl(SECOND) });

    expect(res.statusCode).toBe(200);
    expect((res.body as any).data).toMatchObject({ id, name: 'renombrado.pdf', sizeBytes: FIRST.length });
    expect((await storedDocuments())[ 0 ]!.data).toBe(dataUrl(FIRST));
    const last = (await audits()).at(-1)!;
    const meta = { id, mimeType: 'application/pdf', sizeBytes: FIRST.length };
    expect(last.fieldsBefore).toEqual({ documents: [ { ...meta, name: 'informe.pdf' } ] });
    expect(last.fieldsAfter).toEqual({ documents: [ { ...meta, name: 'renombrado.pdf' } ] });
  });

  it('writes no audit row when the name is the same', async () => {
    const id = await uploadOk();
    await onDocument('patch', id, { name: 'informe.pdf' });
    expect(await audits()).toHaveLength(1);
  });

  it('answers 404 to another provider and changes nothing', async () => {
    const id = await uploadOk();
    const stranger = (await createTestUser()).id;
    expect((await onDocument('patch', id, { name: 'robado' }, recordId, stranger)).statusCode).toBe(404);
    expect((await storedDocuments())[ 0 ]!.name).toBe('informe.pdf');
  });
});

describe('PUT /:id/documents/:documentId', () => {
  it('replaces the file in place, leaving no copy of the old bytes anywhere', async () => {
    const id = await uploadOk();

    const res = await onDocument('put', id, { name: 'nuevo.txt', data: dataUrl(SECOND, 'text/plain') });

    expect(res.statusCode).toBe(200);
    expect((res.body as any).data).toMatchObject({ id, name: 'nuevo.txt', mimeType: 'text/plain', sizeBytes: SECOND.length });
    const rows = await storedDocuments();
    expect(rows).toHaveLength(1);
    expect(rows[ 0 ]!.data).toBe(dataUrl(SECOND, 'text/plain'));
    const last = (await audits()).at(-1)!;
    expect(last.fieldsBefore).toEqual({ documents: [ { id, name: 'informe.pdf', mimeType: 'application/pdf', sizeBytes: FIRST.length } ] });
    expect(last.fieldsAfter).toEqual({ documents: [ { id, name: 'nuevo.txt', mimeType: 'text/plain', sizeBytes: SECOND.length } ] });
    expect(JSON.stringify(await prisma.auditLog.findMany())).not.toContain(FIRST.toString('base64'));
  });

  it('applies the same cap, keeping the old file when the new one is refused', async () => {
    const id = await uploadOk();
    const res = await onDocument('put', id, { name: 'grande.pdf', data: dataUrl(Buffer.alloc(MAX_BYTES + 1, 1)) });
    expect(res.statusCode).toBe(400);
    expect((await storedDocuments())[ 0 ]!.data).toBe(dataUrl(FIRST));
  });

  it('answers 404 to another provider and changes nothing', async () => {
    const id = await uploadOk();
    const stranger = (await createTestUser()).id;
    const res = await onDocument('put', id, { name: 'x', data: dataUrl(SECOND) }, recordId, stranger);
    expect(res.statusCode).toBe(404);
    expect((await storedDocuments())[ 0 ]!.data).toBe(dataUrl(FIRST));
  });
});

describe('DELETE /:id/documents/:documentId', () => {
  it('removes the row for good and audits only what was removed', async () => {
    const id = await uploadOk();

    const res = await onDocument('delete', id);

    expect(res.statusCode).toBe(200);
    expect((res.body as any).data).toEqual({ deleted: true, id });
    expect(await storedDocuments()).toHaveLength(0);
    const last = (await audits()).at(-1)!;
    expect(last.fieldsBefore).toEqual({ documents: [ { id, name: 'informe.pdf', mimeType: 'application/pdf', sizeBytes: FIRST.length } ] });
    expect(last.fieldsAfter ?? {}).toEqual({});
  });

  it('answers 404 to another provider and keeps the file', async () => {
    const id = await uploadOk();
    const stranger = (await createTestUser()).id;
    expect((await onDocument('delete', id, undefined, recordId, stranger)).statusCode).toBe(404);
    expect(await storedDocuments()).toHaveLength(1);
  });
});
