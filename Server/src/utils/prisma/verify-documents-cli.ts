import { prisma } from './prisma-client.js';
import { verifyDocuments } from './verify-documents.js';

verifyDocuments()
  .then(({ total, plaintext, unreadable }) => {
    console.log(`Documents read: ${total}, in plain text: ${plaintext.length}, unreadable: ${unreadable.length}`);
    for (const id of plaintext) console.log(`  plain text: ${id}`);
    for (const id of unreadable) console.log(`  unreadable: ${id}`);
    if (plaintext.length > 0 || unreadable.length > 0) process.exitCode = 1;
  })
  .catch((error) => {
    console.error(error instanceof Error ? `${error.name}: ${error.message}` : 'Document verification failed');
    process.exitCode = 1;
  })
  .finally(() => {
    prisma.$disconnect().then(() => process.exit(process.exitCode ?? 0));
  });
