# AGENTS.md

PatientNova: scheduling, reminders, clinical records and an anonymous public booking portal for health professionals. Patient data is the liability: every rule about PII, audit or the provider lock is a hard guardrail.

## Map

- `Server/`: Node/TypeScript API, Prisma, pg-boss; unit and real-Postgres integration tests. Rules: `Server/AGENTS.md`.
- `Portal/`: Next.js provider app, public booking pages, marketing site; Vitest and Playwright. Rules: `Portal/AGENTS.md`, e2e in `Portal/e2e/AGENTS.md`.
- `ops/db-backup/`: nightly encrypted database backup (Railway cron); `smoke-test.sh` runs it end to end; setup in `docs/operations.md`.
- Backend paths below are relative to `Server/`, frontend paths to `Portal/`.

## Read before touching

- **Booking**: public booking, holds, confirmation links, the provider inbox, portal patient matching, consent, self-serve → `docs/agents/booking.md`.
- **Messages**: notifications, reminders, email, WhatsApp templates, patient routes → `docs/agents/notifications.md`.
- **Patient records**: patient types, consent PDFs, medical documents, revocation, erasure → `docs/agents/patients.md`.
- **Language**: any text, date, time or number a person reads, in either app → `docs/agents/i18n.md`.

## Everywhere

- PII (names, notes, emails, phones) never reaches logs, error messages, Sentry, URLs or audit `description` text. Server specifics: `Server/AGENTS.md` § Security and PII.
- Every API error carries a `code` and optional `params` (`apiErrorResponse`, `src/utils/api/api-utils.ts`). An `ApiError`'s code comes from its class name (`errorCodeOf`: `SlotUnavailableError` → `SLOT_UNAVAILABLE`), so renaming an error class renames the code the Portal maps; a direct `apiError` passes one or falls back to its status (`statusErrorCode`). Variable parts go in `params`.
- The Portal words API errors only from `code` (`apiErrorMessage`, `src/api/base/errorMessages.ts`, `ApiErrors.codes`) or the status fallback, never from the server's text. Components branch with `ApiClientError.is(code, legacy)`, never on `details`.
- New server `EntityType`/`ActionType` values get labels in `Portal/src/types/AuditLog.ts` in the same PR.
- Languages are `es | en | fr`; dates, times and numbers are formatted only through the language (`docs/agents/i18n.md`).

## Agent skills

- Issue tracker: GitHub Issues for `JuanManuelGallego/PatientNova` via `gh`; see `docs/agents/issue-tracker.md`.
- Triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`; see `docs/agents/triage-labels.md`.
- Domain docs: single context; `GLOSSARY.md` and `docs/adr/` at the root are created when a term or decision is first settled, so they may not exist yet; see `docs/agents/domain.md`.
