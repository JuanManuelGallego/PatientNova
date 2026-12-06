import { prisma, type TransactionClient } from '../utils/prisma/prisma-client.js';
import { logAudit } from '../audit-log/audit-log.utils.js';
import { ActionType, EntityType } from '../../generated/prisma/enums.ts';
import { lockRecord } from './record-data.js';
import { documentMetadataSelect, type MedicalDocumentDto } from './medical-record.dto.js';
import { MedicalDocumentNotFoundError, MedicalRecordNotFoundError } from './medical-record.errors.js';
import { readUpload, toDownload } from './medical-document.file.js';
import type { DocumentFileDto } from './medical-document.schemas.js';

async function ownRecord(tx: TransactionClient, recordId: string, userId: string) {
  const record = await tx.medicalRecord.findFirst({ where: { id: recordId, patient: { userId } }, select: { name: true } });
  if (!record) throw new MedicalRecordNotFoundError(recordId);
  return record;
}

async function ownDocument(tx: TransactionClient, recordId: string, documentId: string): Promise<MedicalDocumentDto> {
  const document = await tx.medicalDocument.findFirst({
    where: { id: documentId, medicalRecordId: recordId },
    select: documentMetadataSelect,
  });
  if (!document) throw new MedicalDocumentNotFoundError(documentId);
  return document;
}

/** Audit rows keep what identifies an attachment, never its bytes. */
const audited = (document: MedicalDocumentDto | null) => {
  if (!document) return null;
  const { id, name, mimeType, sizeBytes } = document;
  return { documents: [ { id, name, mimeType, sizeBytes } ] };
};

type Change = (tx: TransactionClient) => Promise<{ before: MedicalDocumentDto | null; after: MedicalDocumentDto | null }>;

/** Runs one attachment change under the record lock, with its audit row on the same transaction. */
function changeDocument(
  recordId: string,
  userId: string,
  action: 'documentAdded' | 'documentRenamed' | 'documentReplaced' | 'documentDeleted',
  change: Change,
) {
  return prisma.$transaction(async (tx) => {
    await lockRecord(tx, recordId);
    const record = await ownRecord(tx, recordId, userId);
    const { before, after } = await change(tx);
    await tx.medicalRecord.update({ where: { id: recordId }, data: { updatedAt: new Date() }, select: { id: true } });
    await logAudit({
      entityType: EntityType.MEDICAL_RECORD,
      entityId: recordId,
      userId,
      actionType: ActionType.UPDATE,
      message: { key: action, params: { patient: record.name ?? '' } },
      affectedFields: [ 'documents' ],
      fieldsBefore: audited(before),
      fieldsAfter: audited(after),
      tx,
      required: true,
    });
    return after;
  });
}

export const medicalDocumentService = {
  async upload(recordId: string, dto: DocumentFileDto, userId: string): Promise<MedicalDocumentDto> {
    const file = readUpload(dto.data);
    const created = await changeDocument(recordId, userId, 'documentAdded', async (tx) => ({
      before: null,
      after: await tx.medicalDocument.create({
        data: { medicalRecordId: recordId, name: dto.name, ...file },
        select: documentMetadataSelect,
      }),
    }));
    return created!;
  },

  async download(recordId: string, documentId: string, userId: string) {
    await ownRecord(prisma, recordId, userId);
    const stored = await prisma.medicalDocument.findFirst({
      where: { id: documentId, medicalRecordId: recordId },
      select: { data: true, mimeType: true },
    });
    if (!stored) throw new MedicalDocumentNotFoundError(documentId);
    return toDownload(stored);
  },

  async rename(recordId: string, documentId: string, name: string, userId: string): Promise<MedicalDocumentDto> {
    await ownRecord(prisma, recordId, userId);
    const current = await ownDocument(prisma, recordId, documentId);
    if (current.name === name) return current;
    const renamed = await changeDocument(recordId, userId, 'documentRenamed', async (tx) => ({
      before: await ownDocument(tx, recordId, documentId),
      after: await tx.medicalDocument.update({ where: { id: documentId }, data: { name }, select: documentMetadataSelect }),
    }));
    return renamed!;
  },

  async replace(recordId: string, documentId: string, dto: DocumentFileDto, userId: string): Promise<MedicalDocumentDto> {
    const file = readUpload(dto.data);
    const replaced = await changeDocument(recordId, userId, 'documentReplaced', async (tx) => ({
      before: await ownDocument(tx, recordId, documentId),
      after: await tx.medicalDocument.update({
        where: { id: documentId },
        data: { name: dto.name, ...file, uploadedAt: new Date() },
        select: documentMetadataSelect,
      }),
    }));
    return replaced!;
  },

  async delete(recordId: string, documentId: string, userId: string): Promise<{ id: string }> {
    await changeDocument(recordId, userId, 'documentDeleted', async (tx) => {
      const before = await ownDocument(tx, recordId, documentId);
      await tx.medicalDocument.delete({ where: { id: documentId }, select: { id: true } });
      return { before, after: null };
    });
    return { id: documentId };
  },
};
