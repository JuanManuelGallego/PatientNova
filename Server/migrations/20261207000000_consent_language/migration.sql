-- Every consent before this migration was given on a Spanish page.
ALTER TABLE "booking_requests" ADD COLUMN "consentLanguage" "Language" NOT NULL DEFAULT 'es';
ALTER TABLE "patient_consents" ADD COLUMN "language" "Language" NOT NULL DEFAULT 'es';
