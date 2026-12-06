import type { AuditLog } from '../../generated/prisma/client.ts';
import type { AuditActorCatalog, AuditCatalog } from '../i18n/catalog/audit/es.js';
import type { Language } from '../i18n/languages.js';
import { messages } from '../i18n/messages.js';

export type AuditMessageKey = keyof AuditCatalog;
export type AuditActorKey = keyof AuditActorCatalog;

type ParamsOf<K extends AuditMessageKey> = AuditCatalog[K] extends (params: infer P) => string ? P : never;

/** What an audit row says, stored as a catalog key plus its variable parts so it reads in the viewer's language. */
export type AuditMessage = {
  [K in AuditMessageKey]: [ ParamsOf<K> ] extends [ never ] ? { key: K; params?: never } : { key: K; params: ParamsOf<K> };
}[AuditMessageKey];

export const ERASED_MESSAGE_KEY: AuditMessageKey = 'erased';
export const ERASED_ACTOR_KEY: AuditActorKey = 'erased';

function isKey<T extends object>(catalog: T, key: string | null): key is Extract<keyof T, string> {
  return key !== null && Object.hasOwn(catalog, key);
}

export function renderAuditMessage(language: Language, key: string | null, params: unknown, fallback: string | null): string {
  const catalog = messages(language).audit;
  // A key no catalog knows (renamed or removed) still shows itself rather than a blank row.
  if (!isKey(catalog, key)) return fallback ?? key ?? '';
  const entry: unknown = catalog[ key ];
  if (typeof entry === 'string') return entry;
  try {
    return (entry as (p: unknown) => string)(params ?? {});
  } catch {
    return fallback ?? key;
  }
}

export function renderAuditActor(language: Language, key: string | null, displayName: string): string {
  const catalog = messages(language).auditActors;
  if (!isKey(catalog, key)) return displayName;
  const entry: unknown = catalog[ key ];
  return typeof entry === 'string' ? entry : (entry as (name: string) => string)(displayName);
}

/** The row as the viewer reads it: rows written before keys keep their stored Spanish text. */
export function localizeAuditLog(log: AuditLog, language: Language): AuditLog {
  return {
    ...log,
    description: renderAuditMessage(language, log.messageKey, log.messageParams, log.description),
    actorDisplayName: renderAuditActor(language, log.actorKey, log.actorDisplayName),
  };
}
