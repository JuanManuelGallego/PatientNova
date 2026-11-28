import { beforeEach, describe, expect, it } from 'vitest';
import { consentAttachments } from '../../../src/consent-documents/consent-attachment.js';
import { consentDocumentUrl } from '../../../src/consent-documents/consent-document-url.js';
import { patientTypeService } from '../../../src/patient-types/patient-type.service.js';
import { prisma } from '../../../src/utils/prisma/prisma-client.js';
import { createTestUser } from '../helpers.js';

const pdf = (text: string) => Buffer.from(`%PDF-1.4 ${text}`).toString('base64');
const textOf = (content: Uint8Array) => Buffer.from(content).toString();

let user: Awaited<ReturnType<typeof createTestUser>>;

beforeEach(async () => {
  user = await createTestUser();
});

const addPdf = (name: string, text: string, owner = user) =>
  patientTypeService.addVersion(owner.id, owner.defaultPatientTypeId, { name, content: pdf(text) });

describe('consentAttachments', () => {
  it('returns the PDF of exactly the version the text links, even after a newer one', async () => {
    const linked = await addPdf('Consentimiento.pdf', 'v1');
    await addPdf('Consentimiento.pdf', 'v2');

    const attachments = await consentAttachments(`Descarga:\n${consentDocumentUrl(linked)}\n\nGracias`, user.id);

    expect(attachments).toHaveLength(1);
    expect(attachments[ 0 ]!.name).toBe('Consentimiento.pdf');
    expect(textOf(attachments[ 0 ]!.content)).toBe('%PDF-1.4 v1');
  });

  it('attaches a version once when linked twice, and gives its name the .pdf extension', async () => {
    const version = await addPdf('Consentimiento general', 'v1');
    const url = consentDocumentUrl(version);

    const attachments = await consentAttachments(`${url} y otra vez ${url}.`, user.id);

    expect(attachments.map((a) => a.name)).toEqual([ 'Consentimiento general.pdf' ]);
  });

  it("never attaches another professional's document", async () => {
    const other = await createTestUser();
    const theirs = await addPdf('Ajeno.pdf', 'x', other);

    expect(await consentAttachments(consentDocumentUrl(theirs), user.id)).toEqual([]);
  });

  it('leaves a document that is not a PDF as a link only', async () => {
    const legacy = await prisma.consentDocumentVersion.create({
      data: { patientTypeId: user.defaultPatientTypeId, version: 1, name: 'Scan.jpeg', content: new Uint8Array(Buffer.from('jpeg')), mimeType: 'image/jpeg', sizeBytes: 4 },
    });

    expect(await consentAttachments(consentDocumentUrl(legacy), user.id)).toEqual([]);
  });

  it('attaches nothing for text without a link of ours', async () => {
    const version = await addPdf('Consentimiento.pdf', 'v1');
    const elsewhere = consentDocumentUrl(version).replace('https://example.com', 'https://other.test');

    for (const body of [ null, '', 'Hola', elsewhere, consentDocumentUrl({ id: 'cunknown', mimeType: 'application/pdf' }) ]) {
      expect(await consentAttachments(body, user.id)).toEqual([]);
    }
  });
});
