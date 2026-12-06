import type { Language } from '../i18n/languages.js';
import { prisma, type TransactionClient } from '../utils/prisma/prisma-client.js';

/** The language a provider's own messages, and until patients have one their patients' messages, are written in. */
export async function loadUserLanguage(userId: string, db: Pick<TransactionClient, 'user'> = prisma): Promise<Language> {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { language: true } });
  return user.language;
}
