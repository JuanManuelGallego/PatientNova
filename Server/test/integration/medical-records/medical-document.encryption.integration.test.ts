import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '../../../src/utils/prisma/prisma-client.js';
import { medicalDocumentService } from '../../../src/medical-records/medical-document.service.js';
import { medicalRecordRepository } from '../../../src/medical-records/medical-record.repository.js';
import { buildClinicExport } from '../../../src/patients/clinic-export.service.js';
import { backfillPii } from '../../../src/utils/prisma/backfill-pii.js';
import { verifyDocuments } from '../../../src/utils/prisma/verify-documents.js';
import { sealV2 } from '../../ciphertext-fixtures.js';
import { createTestUser, createTestPatient } from '../helpers.js';

const ENC = /^enc:v2:[0-9a-f]{8}:/;
const NAME = 'cedula-ana-ruiz.pdf';
const DATA = `data:application/pdf;base64,${Buffer.from('%PDF-1.4 historia').toString('base64')}`;
const OTHER_DATA = `data:text/plain;base64,${Buffer.from('reemplazo').toString('base64')}`;

let userId: string;
let recordId: string;

beforeEach(async () => {
  userId = (await createTestUser()).id;
  const patient = await createTestPatient(userId);
  recordId = (await prisma.medicalRecord.create({ data: { patientId: patient.id, name: 'Ana Ruiz' } })).id;
});

const raw = () => prisma.$queryRaw<{ id: string; name: string; data: string }[]>`
  SELECT "id"::text AS "id", "name", "data" FROM medical_documents ORDER BY "name"`;

const insertPlain = async (name: string, data = DATA) => {
  await prisma.$executeRaw`
    INSERT INTO medical_documents ("id", "name", "mimeType", "sizeBytes", "data", "medicalRecordId")
    VALUES (gen_random_uuid(), ${name}, 'application/pdf', 17, ${data}, ${recordId}::uuid)`;
};

describe('medical documents at rest', () => {
  it('encrypts name and bytes on upload, rename and replace', async () => {
    const { id } = await medicalDocumentService.upload(recordId, { name: NAME, data: DATA }, userId);
    const steps = [
      async () => {},
      () => medicalDocumentService.rename(recordId, id, 'otro-nombre.pdf', userId),
      () => medicalDocumentService.replace(recordId, id, { name: 'nuevo.txt', data: OTHER_DATA }, userId),
    ];
    for (const step of steps) {
      await step();
      const [ row ] = await raw();
      expect(row!.name).toMatch(ENC);
      expect(row!.data).toMatch(ENC);
    }
  });

  it('reads back readable through the upload response, the record, the download and the clinic export', async () => {
    const created = await medicalDocumentService.upload(recordId, { name: NAME, data: DATA }, userId);
    expect(created.name).toBe(NAME);

    const record = await medicalRecordRepository.findById(recordId, userId);
    expect(record.documents.map((d) => d.name)).toEqual([ NAME ]);

    const download = await medicalDocumentService.download(recordId, created.id, userId);
    expect(download.bytes.toString()).toBe('%PDF-1.4 historia');

    const exported = await buildClinicExport(userId);
    expect(exported.patients[ 0 ]!.medicalRecord!.documents[ 0 ]).toMatchObject({ name: NAME, data: DATA });
  });

  it('keeps rows written before encryption readable until the backfill reaches them', async () => {
    await insertPlain(NAME);
    const [ row ] = await raw();

    expect((await medicalRecordRepository.findById(recordId, userId)).documents[ 0 ]!.name).toBe(NAME);
    expect((await medicalDocumentService.download(recordId, row!.id, userId)).bytes.toString()).toBe('%PDF-1.4 historia');
  });
});

describe('document backfill', () => {
  it('encrypts every plaintext row in batches, and a second run finds nothing', async () => {
    for (const name of [ 'a.pdf', 'b.pdf', 'c.pdf' ]) await insertPlain(name);
    const before = await prisma.medicalDocument.findMany({ orderBy: { id: 'asc' } });

    const first = await backfillPii({ batchSize: 1 });

    expect(first.find((r) => r.model === 'MedicalDocument')).toEqual({ model: 'MedicalDocument', scanned: 3, updated: 3, skipped: 0 });
    for (const row of await raw()) {
      expect(row.name).toMatch(ENC);
      expect(row.data).toMatch(ENC);
    }
    expect(await prisma.medicalDocument.findMany({ orderBy: { id: 'asc' } })).toEqual(before);
    const second = await backfillPii();
    expect(second.find((r) => r.model === 'MedicalDocument')).toMatchObject({ scanned: 0, updated: 0 });
  });

  it('finishes a row that is only half encrypted without encrypting twice', async () => {
    await medicalDocumentService.upload(recordId, { name: NAME, data: DATA }, userId);
    await prisma.$executeRaw`UPDATE medical_documents SET "name" = 'plano.pdf'`;
    const [ before ] = await raw();

    await backfillPii();

    const [ after ] = await raw();
    expect(after!.name).toMatch(ENC);
    expect(after!.data).toBe(before!.data);
  });
});

describe('verifyDocuments', () => {
  it('reports every row that is in plain text or that no key opens', async () => {
    await medicalDocumentService.upload(recordId, { name: NAME, data: DATA }, userId);
    expect(await verifyDocuments({ batchSize: 1 })).toEqual({ total: 1, plaintext: [], unreadable: [] });

    await insertPlain('plano.pdf');
    await insertPlain(sealV2('x', 'd'.repeat(64)), sealV2(DATA, 'd'.repeat(64)));
    const rows = await prisma.$queryRaw<{ id: string; name: string }[]>`SELECT "id"::text AS "id", "name" FROM medical_documents`;
    const plain = rows.find((r) => r.name === 'plano.pdf')!.id;

    const result = await verifyDocuments({ batchSize: 1 });

    expect(result.total).toBe(3);
    expect(result.plaintext).toEqual([ plain ]);
    expect(result.unreadable).toHaveLength(1);
    expect(result.unreadable[ 0 ]).not.toBe(plain);
  });
});
