import { prisma } from './prisma-client.js';

export interface AssetSize {
  asset: 'medicalDocuments' | 'auditLogs' | 'consentDocuments' | 'providerImages';
  rows: number;
  /** Size of the files themselves; null where only the stored form is known. */
  fileBytes: number | null;
  /** Size of the values as stored, before Postgres compression. */
  storedBytes: number;
  /** On disk with indexes and TOAST; null for columns inside a larger table. */
  tableBytes: number | null;
}

export interface MonthlyGrowth {
  asset: AssetSize[ 'asset' ];
  month: string;
  rows: number;
  storedBytes: number;
}

export interface StorageReport {
  databaseBytes: number;
  assets: AssetSize[];
  growth: MonthlyGrowth[];
}

/**
 * Bytes per asset class. Read-only aggregates with no values, ids or names. It reads every
 * stored value, so run it outside busy hours. Growth counts only rows that still exist.
 */
export async function storageReport(): Promise<StorageReport> {
  const [ database ] = await prisma.$queryRaw<{ bytes: number }[]>`
    SELECT pg_database_size(current_database())::float8 AS "bytes"`;
  const assets = await prisma.$queryRaw<AssetSize[]>`
    SELECT 'medicalDocuments' AS "asset", count(*)::int AS "rows",
      coalesce(sum("sizeBytes"), 0)::float8 AS "fileBytes",
      coalesce(sum(octet_length("data") + octet_length("name")), 0)::float8 AS "storedBytes",
      pg_total_relation_size('medical_documents')::float8 AS "tableBytes"
    FROM "medical_documents"
    UNION ALL
    SELECT 'auditLogs', count(*)::int, NULL,
      coalesce(sum(coalesce(octet_length("description"), 0) + coalesce(octet_length("messageParams"::text), 0)
        + coalesce(octet_length("fieldsBefore"::text), 0)
        + coalesce(octet_length("fieldsAfter"::text), 0)), 0)::float8,
      pg_total_relation_size('"AuditLog"')::float8
    FROM "AuditLog"
    UNION ALL
    SELECT 'consentDocuments', count(*)::int, coalesce(sum("sizeBytes"), 0)::float8,
      coalesce(sum(octet_length("content")), 0)::float8,
      pg_total_relation_size('consent_document_versions')::float8
    FROM "consent_document_versions"
    UNION ALL
    SELECT 'providerImages', count(*) FILTER (WHERE num_nonnulls("avatar", "logo", "altLogo") > 0)::int, NULL,
      coalesce(sum(coalesce(octet_length("avatar"), 0) + coalesce(octet_length("logo"), 0)
        + coalesce(octet_length("altLogo"), 0)), 0)::float8,
      NULL
    FROM "users"`;
  const growth = await prisma.$queryRaw<MonthlyGrowth[]>`
    SELECT 'medicalDocuments' AS "asset", to_char("uploadedAt", 'YYYY-MM') AS "month", count(*)::int AS "rows",
      sum(octet_length("data"))::float8 AS "storedBytes"
    FROM "medical_documents" GROUP BY 2
    UNION ALL
    SELECT 'auditLogs', to_char("eventTimeUtc", 'YYYY-MM'), count(*)::int,
      sum(coalesce(octet_length("description"), 0) + coalesce(octet_length("messageParams"::text), 0)
        + coalesce(octet_length("fieldsBefore"::text), 0)
        + coalesce(octet_length("fieldsAfter"::text), 0))::float8
    FROM "AuditLog" GROUP BY 2
    UNION ALL
    SELECT 'consentDocuments', to_char("createdAt", 'YYYY-MM'), count(*)::int, sum(octet_length("content"))::float8
    FROM "consent_document_versions" GROUP BY 2
    ORDER BY 1, 2`;
  return { databaseBytes: database!.bytes, assets, growth };
}
