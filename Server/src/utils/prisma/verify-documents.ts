import { prisma } from './prisma-client.js';
import { activeKeyring } from '../encryption/keyring.js';
import { decrypt, EncryptionError, isEncrypted } from '../encryption/field-encryption.js';

export interface DocumentVerification {
  total: number;
  /** Ids of rows with a name or file still in plain text. */
  plaintext: string[];
  /** Ids of rows with a value that no configured key opens. */
  unreadable: string[];
}

/** Reads every attachment as stored and decrypts it, writing nothing. */
export async function verifyDocuments(opts: { batchSize?: number } = {}): Promise<DocumentVerification> {
  const keyring = activeKeyring();
  if (!keyring) throw new EncryptionError('ENCRYPTION_KEY is required to verify documents');
  const batchSize = opts.batchSize ?? 5;
  const result: DocumentVerification = { total: 0, plaintext: [], unreadable: [] };
  let lastId = '00000000-0000-0000-0000-000000000000';

  for (;;) {
    const rows = await prisma.$queryRawUnsafe<{ id: string; name: string; data: string }[]>(
      `SELECT "id"::text AS "id", "name", "data" FROM "medical_documents"
       WHERE "id" > CAST($1 AS uuid) ORDER BY "id" LIMIT ${Number(batchSize)}`,
      lastId,
    );
    if (rows.length === 0) return result;
    lastId = rows[ rows.length - 1 ]!.id;
    result.total += rows.length;

    for (const { id, name, data } of rows) {
      if (!isEncrypted(name) || !isEncrypted(data)) {
        result.plaintext.push(id);
        continue;
      }
      try {
        decrypt(name, keyring);
        decrypt(data, keyring);
      } catch {
        result.unreadable.push(id);
      }
    }
  }
}
