# Server/AGENTS.md

Paths are relative to `Server/`. Domain rules: `../docs/agents/{booking,notifications,patients,i18n}.md`.

## Tests

```bash
docker compose -f docker-compose.test.yml up -d   # disposable Postgres on 5433
pnpm run test:integration
```

- Unit tests (`test/unit/**`) mock Prisma. The `integration` project (`test/integration/**`) loads `.env.test`, runs serially and truncates every `public` table between tests; its `DATABASE_URL` must contain `test`, never dev or prod.
- Reuse `test/integration/helpers.ts`: entity factories, `appointmentTimeRange`, `futureDate`, `unique`, `makeRes`, `invokeRoute` (runs validation and middleware, and waits for `asyncHandler` to settle).
- `asyncHandler` writes errors through `handleError(res, err)`, never calls `next(err)`, and drops its promise: direct-handler tests flush microtasks and assert `res.statusCode`/`res.body`.
- Mock external services at their module boundary: `twilio`, `src/twilio/client.js`, `src/brevo/email-client.js`, `src/scheduler/dispatch.js`; stub `fetch` for Brevo and Turnstile. Integration tests make no network calls.
- Mock `reminderJobManager` in reminder-service tests (real pg-boss there deadlocks the pool). Only `scheduler.integration.test.ts` starts real pg-boss and covers `send-reminder`.
- Route tests' `authReq` carries CSRF: keep `csrfHeaders()` when overriding headers.
- Limiter tests (`test/integration/portal/portal-abuse.integration.test.ts`) build a fresh `buildPortalApp()` per test (fresh in-memory buckets) and give each client its own `X-Forwarded-For`. Named limiters run after the class parser; only `public-ip`/`portal-ip` run before parsing.

## Configuration and build

- Env holds only secrets and what differs per environment (URLs, feature flags, limits e2e raises). Policy and product defaults (bcrypt rounds, lockout, default timezone, daily summary hour, timeouts) are constants in `config.ts`; numeric env goes through `positiveIntEnv`. `ADMIN_EMAIL`/`ADMIN_PASSWORD` are read only by seed scripts.
- A new `requireEnv(...)` in `src/utils/config/config.ts` also goes into `.env.test`, `.github/workflows/ci.yml`, `.env.example` and local `Server/.env` (unit tests read it).
- Unset or blank `NODE_ENV` resolves to production and requires `ENCRYPTION_KEY`; set `NODE_ENV=development` locally.
- After editing `schema.prisma`, run `pnpm exec prisma generate`: `generated/` is gitignored and typechecking needs it.
- Typecheck with `pnpm run typecheck` (TypeScript 7 via the `typescript-7` alias). `typescript` stays 6 for typescript-eslint and `next build`, so bare `tsc` may run either: always use the script.

## Migrations

Generated migrations drop objects Prisma's schema does not model. Read the SQL and remove any generated `DROP INDEX`/`DROP CONSTRAINT` for these raw-SQL objects; add new ones here:

- `patients_userId_emailHash_active_key`: unique `(userId, emailHash) WHERE isDeleted = false` (`20261019000000_encrypt_patient_pii`).
- `appointments_no_provider_overlap`: exclusion constraint, needs `btree_gist` (`20261007000000_appointment_no_overlap`).
- `patient_consents_active_key`: unique `(patientId, kind, policyVersion) WHERE revokedAt IS NULL` (`20261101000000_portal_auth`).
- `booking_requests_no_hold_overlap`: exclusion over `status IN ('PENDING','UNCONFIRMED')` per provider, `tsrange(startAt, endAt, '[)')`, needs `btree_gist` (`20261106000000_booking_requests`, redefined in `20261115000100_booking_unconfirmed_hold`).
- `users_defaultPatientTypeId_fkey`: `DEFERRABLE INITIALLY DEFERRED` with `ON DELETE NO ACTION` (RESTRICT cannot be deferred) (`20261125000100_default_patient_type_required`); a regenerated one keeps both clauses.

## Calendar integrity

- Transactions that create or move appointments or blocked time call `withProviderLock(tx, userId)` FIRST (`src/utils/prisma/provider-lock.ts`), then validate and write on that same `tx`. Compose with `createWithin`/`updateWithin` (`src/appointments/appointment-write.service.ts`).
- Conflicts are provider-wide over non-deleted `ACTIVE_STATUSES` (SCHEDULED, CONFIRMED) appointments, with half-open intervals. Map the exclusion backstop (appointments and holds) through `isAppointmentOverlapViolation` to a neutral 409.
- A blocked time starts and ends on one wall-clock day of `User.timezone` (`checkSameDay`, `blocked-time.service.ts`), checked only when its times are sent; older cross-day blocks keep their times, and `BlockedTimeModal` shows them as text with only the description editable.
- Every cancellation path calls `cancelLinkedReminder(tx, ...)`; reactivation does not restore reminders.
- Time math goes through Luxon in `src/utils/time/time-utils.ts`. Spring gaps: `resolveLocalTime(...).exists === false`, `localToUtc` shifts forward; fall overlaps take the first occurrence. Resolve window edges per date and step in real minutes.

## Audit

- `logAudit` inside a transaction passes both `tx` and `required: true`: a swallowed audit error leaves the transaction aborted. Best-effort audit is only for non-transactional legacy paths and for audits written after a message already left (`sendPatientWelcome`), where an error would invite a second send.
- `logAudit` takes `message: { key, params }`: the key is an entry of the catalog's `audit` section (`src/i18n/catalog/audit/`) in all three languages, params are the variable parts (names, versions, raw enum values). The API words `description` and `actorDisplayName` in the viewer's `User.language` (`localizeAuditLog`, `src/audit-log/audit-message.ts`), and search matches that text. Rewording a key rewords every past row, so a change of meaning gets a new key. Rows from before keys keep their Spanish `description`.
- System and portal actors carry an `actorKey` (`auditActors`, set from `AuditContext.actorKey`); `actorDisplayName` then holds only the variable part (e.g. the masked contact). People keep their email.
- Portal audit contexts and `portalPatientId` linking: `../docs/agents/booking.md` § Audit.

## Security and PII

- JWTs only through `src/auth/tokens.ts` (HS256, issuer, per-kind audience; separate `PORTAL_AUTH_SECRET`), never `jwt.sign/verify` directly.
- Provider cookie-authenticated writes require `X-CSRF-Token = createCsrfToken(sid, AUTH_SECRET)`; GET/HEAD/OPTIONS and Bearer requests are exempt. The Portal's `fetchWithAuth` gets it from `GET /v1/auth/csrf`.
- Super-admin user edits go through `userService.adminUpdate`: no changing one's own role or status, no self-delete (`UserSelfLockoutError`); delete and role/status/email changes bump `refreshTokenVersion`; login and refresh refuse deleted users; routes use `requireActiveSuperAdmin`, which re-reads the actor.
- An expired login lock starts a new failure count (`recordFailedAttempt`); `adminUpdate` with `status: ACTIVE` clears a lock, which is what the Usuarios list's "Desbloquear" sends (shown only on ACTIVE accounts, with `lockedUntil` only while the lock holds).
- Twilio and Brevo webhook signatures are always enforced, in every environment; tests use real signatures or mocked middleware.
- Log paths with `loggedPath(req)`, never `req.originalUrl`. Mask with `maskEmail`/`maskPhone` under `maskedEmail`/`maskedTo`; logger redaction is only a safety net.
- Error text reaches Sentry: interpolate ids, never names, notes, emails or phones (`scrubText` masks only well-formed emails and phone-like numbers). Sentry stays opt-in via DSN, with restricted `dataCollection` and `scrubEvent`/`scrubBrowserEvent` (`docs/operations.md`).

### Encryption

- Encrypted fields are listed in `ENCRYPTED_FIELDS` and blind indexes in `BLIND_INDEXES` (`src/utils/encryption/encrypted-fields.ts`). Never SQL-filter, sort or `contains` on ciphertext; `MedicalRecord.data` is `JSON.stringify` of the template payload, so nothing inside it is filterable either.
- Search through `patientSearchWhere`/`medicalRecordNameWhere` (`src/utils/encryption/pii-search.ts`); exact lookups use blind indexes (`emailHash`, `toHash`, ...), which the Prisma extension maintains: never set them by hand.
- The extension encrypts every value it receives, even one shaped like ciphertext (it never skips on `isEncrypted`), so stolen ciphertext sent as input is never decrypted back. Write only plaintext through the Prisma client. Patient and booking names stop at `PATIENT_NAME_MAX` (40, mirrored in `Portal/src/types/Patient.ts`), below the shortest ciphertext.
- Raw SQL bypasses encryption: `$executeRaw` touches encrypted fields only in `backfill-pii.ts`, `reencrypt-pii.ts` and the constants of `patient-erasure.service.ts`.
- A new PII field needs `ENCRYPTED_FIELDS`, `BLIND_INDEXES` if searched, a `TEXT` column, `REENCRYPT_TABLES` (`reencrypt-pii.ts`) for a new model, and tests. A relation that includes encrypted rows needs its field name in `RELATION_TO_MODEL` (`encryption-extension.ts`), or nested reads return ciphertext.

### HTTP

- Global JSON/urlencoded limit is `100kb`. Larger parsers mount BEFORE it (first parser wins): `/v1/users` 2mb, `/v1/patient-types` and `/v1/medical-records` 15mb, `/webhooks/brevo` 1mb.
- Limiters run before parsing; the global per-IP limiter skips signature-authenticated `/webhooks/*`. `trust proxy` is exactly 1 hop.
- Public and portal-session routers: `../docs/agents/booking.md` § Public API.

## Google connections

- `verifyConnection` serves both the daily check and `POST /google/connection/verify`; verification calls Google and may write, so it is never a GET.
- Expire only through `markConnectionExpired` (idempotent audit), classifying with `isAuthorizationFailure`. Refresh tokens are encrypted, so `rotateRefreshToken` compares decrypted values and guards writes with `updatedAt`.
- The Portal branches on `status: connected | expired | not_connected` (not legacy `connected`) and reconnects with `startOAuth(path, true)`. Google alerts are in-app only, through `ProviderAlerts`/`PageLayout`, for ADMIN/SUPER_ADMIN; VIEWER never fetches the status endpoint (403).
