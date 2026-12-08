# Patient records

Backend paths are relative to `Server/`. Portal patient matching and booking consent: `booking.md`. Encryption: `Server/AGENTS.md` § Encryption.

## Patient types

- Every patient has exactly one `PatientType` of its own provider (`src/patient-types/`). Create patients only through `createPatientWithin`; without a `patientTypeId` it takes the provider's default.
- `User.defaultPatientTypeId` is required, and the user and its type reference each other, so the foreign key is checked at commit. Every path that creates a user goes through `createUserWithDefaultType(tx, write)` (`patient-type.repository.ts`), which writes both rows on one `tx` and names the type in the user's language (catalog `defaultPatientTypeName`; the writer's select returns `language`). Test users get it from `createTestUser`.

## Consent documents

- Consent PDFs are `ConsentDocumentVersion` rows per type, never updated or deleted on their own; uploads must be PDF bytes.
- The approved WhatsApp welcome template links `https://api.patientnova.net/v1/consent-document/public/download/{{8}}.pdf`, so that path is fixed. `{{8}}` is a version id, or a legacy user id answered with the current version of the default type.
- The server sends the welcome (`POST /v1/patients/:id/welcome`) and audits the version as `SEND`. Email and SMS write the link into the text (`consentDocumentUrl`, on `config.publicApiOrigin`, the origin of `TWILIO_WEBHOOK_BASE_URL`).
- Email also attaches the PDF: `consentAttachments` (`consent-attachment.ts`) reads the links in the body at send time, loads those versions of the sender's own types and skips anything not `application/pdf`. `sendNow` and both reminder workers call it, so a reminder stores no attachment and the link stays in the text.

## Medical documents

`MedicalDocument` attachments change one at a time through `/v1/medical-records/:id/documents` (`medical-document.service.ts`):

- Record bodies, reads and lists carry metadata only (`documentMetadataSelect`); only the download and the clinic export read bytes.
- The server derives type and size from the uploaded data URL and caps decoded files at 5 MiB.
- Audit rows hold id, name, type and size, never bytes.
- Delete and replace are permanent: no soft delete, no kept versions.

## Revocation and erasure

- Revocation is the operator command `consent:revoke` (`src/patient-consents/consent-revocation.service.ts`; procedure in `docs/compliance-patient-data.md` §4). It never cancels care: `Patient.messagesStoppedAt` makes `resolvePatientRoute` return null and the send workers cancel anything queued.
- Two commands rewrite audit rows through raw SQL: `patient:erase` (`src/patients/patient-erasure.service.ts`) with constants (`messageKey`/`actorKey` `erased`, `messageParams` null, legacy `description` `ERASED_TEXT`), and `pii:reencrypt` (`reencrypt-pii.ts`) with ciphertext only. Audit rows keep names until erasure.
