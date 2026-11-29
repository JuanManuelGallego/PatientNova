import { prisma } from './prisma-client.js';
import { storageReport } from './storage-report.js';

storageReport()
  .then(({ databaseBytes, assets, growth }) => {
    console.log(`Database bytes: ${databaseBytes}`);
    console.table(assets);
    console.table(growth);
  })
  .catch((error) => {
    console.error(error instanceof Error ? `${error.name}: ${error.message}` : 'Storage report failed');
    process.exitCode = 1;
  })
  .finally(() => {
    prisma.$disconnect().then(() => process.exit(process.exitCode ?? 0));
  });
