import { describe, expect, it } from 'vitest';
import { prisma } from '../../../src/utils/prisma/prisma-client.js';
import { storageReport } from '../../../src/utils/prisma/storage-report.js';
import { medicalDocumentService } from '../../../src/medical-records/medical-document.service.js';
import { createTestUser, createTestPatient } from '../helpers.js';

const BYTES = Buffer.alloc(3_000, 7);

describe('storageReport', () => {
  it('measures each asset class, audit logs included, with monthly growth', async () => {
    const user = await createTestUser();
    const patient = await createTestPatient(user.id);
    const record = await prisma.medicalRecord.create({ data: { patientId: patient.id, name: 'Ana' } });
    await medicalDocumentService.upload(record.id, { name: 'a.pdf', data: `data:application/pdf;base64,${BYTES.toString('base64')}` }, user.id);
    await prisma.user.update({ where: { id: user.id }, data: { logo: 'x'.repeat(100) } });
    await prisma.consentDocumentVersion.create({
      data: { patientTypeId: patient.patientTypeId, version: 1, name: 'c.pdf', content: Buffer.from('%PDF-'), sizeBytes: 5 },
    });

    const report = await storageReport();

    const month = new Date().toISOString().slice(0, 7);
    const byName = Object.fromEntries(report.assets.map((a) => [ a.asset, a ]));
    expect(byName.medicalDocuments).toMatchObject({ rows: 1, fileBytes: BYTES.length });
    expect(byName.medicalDocuments!.storedBytes).toBeGreaterThan(BYTES.length);
    expect(byName.auditLogs!.rows).toBeGreaterThan(0);
    expect(byName.auditLogs!.storedBytes).toBeGreaterThan(0);
    expect(byName.consentDocuments).toMatchObject({ rows: 1, fileBytes: 5, storedBytes: 5 });
    expect(byName.providerImages).toMatchObject({ rows: 1, storedBytes: 100 });
    for (const asset of [ byName.medicalDocuments!, byName.auditLogs!, byName.consentDocuments! ]) {
      expect(asset.tableBytes).toBeGreaterThan(0);
    }
    expect(report.databaseBytes).toBeGreaterThan(0);
    expect(report.growth.filter((g) => g.month === month).map((g) => g.asset).sort())
      .toEqual([ 'auditLogs', 'consentDocuments', 'medicalDocuments' ]);
  });
});
