import type { EmailAttachment } from '../twilio/types.js';
import { prisma } from '../utils/prisma/prisma-client.js';
import { linkedConsentPdfIds } from './consent-document-url.js';

/**
 * The consent PDFs an email to a patient links, to travel with it. The link in the stored text names
 * one version, and versions never change, so a scheduled or retried send attaches what it links.
 * Only the sender's own documents are read.
 */
export async function consentAttachments(body: string | null | undefined, userId: string): Promise<EmailAttachment[]> {
  const ids = linkedConsentPdfIds(body ?? '');
  if (ids.length === 0) return [];
  const versions = await prisma.consentDocumentVersion.findMany({
    where: { id: { in: ids }, mimeType: 'application/pdf', patientType: { userId } },
    select: { name: true, content: true },
  });
  return versions.map(({ name, content }) => ({ name: /\.pdf$/i.test(name) ? name : `${name}.pdf`, content }));
}
