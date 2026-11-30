import { prisma } from './prisma-client.js';
import { activeKeyring } from '../encryption/keyring.js';
import { logger } from '../api/logger.js';
import { decrypt, encrypt, isEncrypted, type Keyring } from '../encryption/field-encryption.js';
import { BLIND_INDEXES, ENCRYPTED_FIELDS } from '../encryption/encrypted-fields.js';
import { PII_VERSION } from '../encryption/blind-index.js';

const TABLES = [
  { model: 'Patient', table: 'patients' },
  { model: 'Reminder', table: 'reminders' },
  { model: 'MedicalRecord', table: 'medical_records' },
] as const;

const ZERO_UUID = '00000000-0000-0000-0000-000000000000';

export interface BackfillResult {
  model: string;
  scanned: number;
  updated: number;
  skipped: number;
}

export const quote = (identifier: string) => `"${identifier.replace(/"/g, '""')}"`;

const CIPHERTEXT = `'^enc:v(1:|2:[0-9a-f]{8}:)'`;
/** A row holds a whole file, so its batches stay small. */
const DOCUMENT_BATCH = 5;

/**
 * `medical_documents` has no `piiVersion` or `updatedAt`: the rows still to do are the ones holding plaintext. The
 * UPDATE lands only while the row is as read.
 */
async function backfillDocuments(keyring: Keyring | null, batchSize: number): Promise<BackfillResult> {
  const result: BackfillResult = { model: 'MedicalDocument', scanned: 0, updated: 0, skipped: 0 };
  if (!keyring) return result;
  const seal = (value: string) => (isEncrypted(value) ? value : encrypt(value, keyring));
  let lastId = ZERO_UUID;

  for (;;) {
    const rows = await prisma.$queryRawUnsafe<{ id: string; name: string; data: string; dataHash: string }[]>(
      `SELECT "id"::text AS "id", "name", "data", md5("data") AS "dataHash"
       FROM "medical_documents"
       WHERE ("name" !~ ${CIPHERTEXT} OR "data" !~ ${CIPHERTEXT}) AND "id" > CAST($1 AS uuid)
       ORDER BY "id"
       LIMIT ${Number(batchSize)}`,
      lastId,
    );
    if (rows.length === 0) return result;
    lastId = rows[ rows.length - 1 ]!.id;
    result.scanned += rows.length;

    for (const row of rows) {
      const changed = await prisma.$executeRawUnsafe(
        `UPDATE "medical_documents" SET "name" = $1, "data" = $2
         WHERE "id" = CAST($3 AS uuid) AND "name" = $4 AND md5("data") = $5`,
        seal(row.name),
        seal(row.data),
        row.id,
        row.name,
        row.dataHash,
      );
      if (changed === 1) result.updated++;
      else result.skipped++;
    }
  }
}

/**
 * `reminders.contentVariables` became encrypted after rows were already at the current `piiVersion`, so the rows
 * to do are the ones still holding a JSON object. The UPDATE lands only while the column is as read.
 */
async function backfillReminderVariables(keyring: Keyring | null, batchSize: number): Promise<BackfillResult> {
  const result: BackfillResult = { model: 'Reminder.contentVariables', scanned: 0, updated: 0, skipped: 0 };
  if (!keyring) return result;
  let lastId = ZERO_UUID;

  for (;;) {
    const rows = await prisma.$queryRawUnsafe<{ id: string; variables: string }[]>(
      `SELECT "id"::text AS "id", "contentVariables"::text AS "variables"
       FROM "reminders"
       WHERE jsonb_typeof("contentVariables") = 'object' AND "id" > CAST($1 AS uuid)
       ORDER BY "id"
       LIMIT ${Number(batchSize)}`,
      lastId,
    );
    if (rows.length === 0) return result;
    lastId = rows[ rows.length - 1 ]!.id;
    result.scanned += rows.length;

    for (const row of rows) {
      const plaintext = JSON.stringify(JSON.parse(row.variables));
      const changed = await prisma.$executeRawUnsafe(
        `UPDATE "reminders" SET "contentVariables" = to_jsonb($1::text)
         WHERE "id" = CAST($2 AS uuid) AND "contentVariables" = CAST($3 AS jsonb)`,
        encrypt(plaintext, keyring),
        row.id,
        row.variables,
      );
      if (changed === 1) result.updated++;
      else result.skipped++;
    }
  }
}

export async function backfillPii(opts: { batchSize?: number } = {}): Promise<BackfillResult[]> {
  const batchSize = opts.batchSize ?? 500;
  const keyring = activeKeyring();
  const results: BackfillResult[] = [];

  for (const { model, table } of TABLES) {
    const fields = [ ...(ENCRYPTED_FIELDS[ model ] ?? []) ];
    const indexes = Object.entries(BLIND_INDEXES[ model ] ?? {});
    const result: BackfillResult = { model, scanned: 0, updated: 0, skipped: 0 };
    let lastId = ZERO_UUID;

    for (;;) {
      const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT "id"::text AS "id", "updatedAt", "piiVersion", ${fields.map(quote).join(', ')}
         FROM ${quote(table)}
         WHERE ("piiVersion" IS NULL OR "piiVersion" < $1) AND "id" > CAST($2 AS uuid)
         ORDER BY "id"
         LIMIT ${Number(batchSize)}`,
        PII_VERSION,
        lastId,
      );
      if (rows.length === 0) break;
      lastId = rows[ rows.length - 1 ]!.id as string;
      result.scanned += rows.length;

      for (const row of rows) {
        const assignments: string[] = [];
        const params: unknown[] = [];
        const set = (column: string, value: unknown, cast = '') => {
          params.push(value);
          assignments.push(`${quote(column)} = $${params.length}${cast}`);
        };

        const plaintext: Record<string, string | null> = {};
        for (const field of fields) {
          const value = row[ field ];
          if (typeof value !== 'string') {
            plaintext[ field ] = null;
            continue;
          }
          const encrypted = isEncrypted(value);
          plaintext[ field ] = encrypted ? (keyring ? decrypt(value, keyring) : null) : value;
          if (!encrypted && keyring) set(field, encrypt(value, keyring));
        }
        for (const [ field, { column, derive } ] of indexes) {
          // Encrypted value we cannot decrypt (no key): leave its index alone.
          if (row[ field ] !== null && plaintext[ field ] === null) continue;
          const derived = derive(plaintext[ field ] ?? null);
          set(column, derived, Array.isArray(derived) ? '::text[]' : '');
        }
        if (keyring) set('piiVersion', PII_VERSION, '::smallint');

        if (assignments.length === 0) {
          result.skipped++;
          continue;
        }
        params.push(row.id, row.updatedAt);
        const changed = await prisma.$executeRawUnsafe(
          `UPDATE ${quote(table)} SET ${assignments.join(', ')}
           WHERE "id" = CAST($${params.length - 1} AS uuid) AND "updatedAt" = $${params.length}`,
          ...params,
        );
        if (changed === 1) result.updated++;
        else result.skipped++;
      }
    }

    results.push(result);
    logger.info(result, 'PII backfill finished for model');
  }

  const variables = await backfillReminderVariables(keyring, batchSize);
  results.push(variables);
  logger.info(variables, 'PII backfill finished for model');

  const documents = await backfillDocuments(keyring, opts.batchSize ?? DOCUMENT_BATCH);
  results.push(documents);
  logger.info(documents, 'PII backfill finished for model');

  return results;
}
