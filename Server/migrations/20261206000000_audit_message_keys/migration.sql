-- Audit rows are written as a catalog key plus parameters (encrypted, like the other audit JSON) and read in the
-- viewer's language. Rows written before keep their Spanish description.
ALTER TABLE "AuditLog" ADD COLUMN "actorKey" TEXT,
ADD COLUMN "messageKey" TEXT,
ADD COLUMN "messageParams" JSONB,
ALTER COLUMN "description" DROP NOT NULL;
