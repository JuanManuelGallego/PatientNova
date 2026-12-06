-- CreateEnum
CREATE TYPE "Language" AS ENUM ('es', 'en', 'fr');

-- AlterTable
ALTER TABLE "users" ADD COLUMN "language" "Language" NOT NULL DEFAULT 'es';
