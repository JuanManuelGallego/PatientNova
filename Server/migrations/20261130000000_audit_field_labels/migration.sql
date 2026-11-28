-- Labels of the record fields an audit row names, as the patient type's template had them when it was written (#147).
-- Template text, not patient data, so the column is not encrypted.
ALTER TABLE "AuditLog" ADD COLUMN "fieldLabels" JSONB;
