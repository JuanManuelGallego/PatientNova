# Operations runbook

Everything here is about running PatientNova safely in production. Keep it short and true: if a
step is not actually in place, say so (the privacy policy must never promise more than this file).

## Deploying the API

Both apps require Node.js 26.x (`engines.node` in each app's `package.json`). Local development and
all three CI jobs use the exact version in the root `.nvmrc`; keep it on the latest tested
26.x patch. pnpm stays pinned by each `packageManager` field.

For a runtime upgrade, record the previous deployment IDs, Node versions and release/start commands
before deploying. On Railway, confirm the API builder uses 26.x and update any conflicting
`RAILPACK_NODE_VERSION` or legacy `NIXPACKS_NODE_VERSION` override. On Vercel, select Node 26.x for
the Portal and verify both the build and function runtimes; Vercel manages minor/patch updates.
Validate previews/staging first, including scheduler-enabled API startup, booking confirmations,
server-rendered Portal API reads and Sentry source-map upload/removal. Deploy the API first, then
the Portal, checking health, errors and reminder delivery after each. If a service regresses,
restore its previous deployment and Node settings. This runtime upgrade adds no database migrations;
confirm there are no unexpected pending migrations/backfills before deploying or rolling back.

`pnpm start` runs `prisma migrate deploy`, the PII backfill (`pii:backfill`) and starts the server. It
no longer seeds the admin: on a new database run `pnpm run db:seed-admin` once, with `ADMIN_EMAIL` and
`ADMIN_PASSWORD` set for that command only. That is fine for a
single instance, but a failing migration then crash-loops the service. Preferred setup:

1. Release step (runs once per deploy, before new instances start):
   `pnpm run migrate:deploy && pnpm run pii:backfill`
2. Start command: `pnpm run start:app` (just `node dist/server.js`)

Migrations that rely on data assumptions (exclusion constraint on appointments, normalized-email
unique index) fail loudly if the assumption is false. Before deploying those, run them against a
restored copy of production.

Raw-SQL-only database objects (not visible to Prisma) are listed in `AGENTS.md`.

The server no longer reads `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `BCRYPT_ROUNDS`, `MAX_FAILED_ATTEMPTS`,
`LOCKOUT_DURATION_MS`, `DEFAULT_TIMEZONE`, `DAILY_REMINDER_HOUR`, `BREVO_TIMEOUT_MS` or
`CAPTCHA_TIMEOUT_MS`: remove them from Railway. Hashing rounds, lockout, default timezone, the daily
summary hour and timeouts are constants in `Server/src/utils/config/config.ts`.
`CREATE EXTENSION btree_gist` needs a role allowed to create extensions (typically the database
owner on managed Postgres); verify on the production database before the first deploy.

### Patient PII encryption (first deploy of `20261019000000_encrypt_patient_pii`)
Design and guarantees: `docs/compliance-patient-data.md` section 3.

1. Generate `BLIND_INDEX_KEY` (`openssl rand -hex 32`), different from `ENCRYPTION_KEY`. Store both in
   the secret manager and back them up **separately** from the database backups. Losing
   `ENCRYPTION_KEY` makes patient names and contacts unreadable; losing `BLIND_INDEX_KEY` breaks
   search and email uniqueness until every row is rehashed. The API refuses to start in production
   without them.
2. Take a `pg_dump` (below). After the backfill, older code cannot read the data: rolling back means
   restoring this dump, so prefer rolling forward.
3. Deploy. `pii:backfill` prints `scanned / updated / skipped` per model; on later deploys it scans 0.
   Until it finishes, rows it has not reached are not found by search or by email.
4. Verify: `SELECT count(*) FROM patients WHERE "piiVersion" IS NULL;` must return 0.

### Record payload (#145 and #146)
Release A (`20261127000000_record_templates`) added `medical_records.data`, the encrypted template payload, and
the one-off `records:copy-data` command that copied every clinical column into it; its verify mode reported zero
mismatches in production before release B. Both the command and its module are gone.

Release B (`20261128000000_record_snapshots`) switched the app to the payload and added
`medical_record_snapshots` (the encrypted payload and template of a record archived when its patient changes type;
erased with the record, covered by `pii:reencrypt`). It also added the clinical keys each migrated template doesn't
show as removed fields, so values the copy put there show under "Campos anteriores".

Release C (`20261129000000_drop_record_columns`) drops the clinical and family columns and `isFamily`. Deploy it
only after release B has run in production, and take a `pg_dump` (below) right before: the drop cannot be rolled
back without it. The migration raises before dropping anything while a record still has a column value and no payload
(the release A copy never reached it). Then the columns are intact: redeploy release B, mark the migration with
`pnpm exec prisma migrate resolve --rolled-back 20261129000000_drop_record_columns`, and copy those rows before
trying C again.

### Medical document encryption (#148)
One release, no migration: `MedicalDocument.name` and `data` join `ENCRYPTED_FIELDS`, and attachments move to their
own endpoints (`/v1/medical-records/:id/documents`).

1. Take a `pg_dump` (below). Older code cannot read the encrypted attachments, so rolling back means restoring it;
   prefer rolling forward.
2. Deploy the API, then the Portal, outside clinic hours. `pii:backfill` encrypts the existing files and prints
   `PII backfill MedicalDocument: scanned / updated / skipped`; on later deploys it scans 0. While the previous
   instance still serves, it cannot read the rows already encrypted. Open Portal tabs need a reload before
   attachments work again.
3. Verify with `pnpm run documents:verify` (read-only; it prints ids only and exits 1 for any row in plain text or
   that no key opens). A file the previous instance saved during the deploy stays in plain text: run
   `pnpm run pii:backfill`, then verify again.

Audit rows written before this release keep their attachment copies; `patient:erase` clears them. Backups taken
earlier keep the plaintext until they expire.

### Measuring storage
Take these after the release above, and again before reconsidering object storage.

| Measurement | How |
| --- | --- |
| Bytes and monthly growth per asset class, `audit_logs` included | `pnpm run storage:report` (read-only; it reads every stored value, so not at busy hours) |
| Backup duration and size | The `db-backup` cron's log for one nightly run |
| Restore duration | Time the `pg_restore` step of "Restore rehearsal" below |
| Record response sizes | Browser network panel for `GET /v1/medical-records?patientId=` on the largest record |
| Peak memory of uploads | Railway memory graph while uploading several 5 MiB files at once, on staging |
| Peak memory of the clinic export | `/usr/bin/time -v pnpm --silent run clinic:export <clinicUserId> > /dev/null` (maximum resident set size), alone and while those uploads run |

Record the results here with their date. None have been taken yet.

### Forced re-login
Token audience/issuer enforcement (`src/auth/tokens.ts`) invalidates every existing provider
session on first deploy. Announce it and deploy outside clinic hours.

## Backups and restore (PostgreSQL)

Status: **nightly offsite backups since 2026-11-06, with a restore rehearsed the same day.** Railway's
own backups are unconfirmed, so user-facing text may claim only the encrypted offsite copies.

- [x] Nightly offsite backup running (`ops/db-backup`), retention 30 days
- [ ] A missed or failed run alerts through Sentry, confirmed once by stopping the job
- [ ] Railway volume backups and point-in-time recovery enabled, if the plan offers them
- [x] Offsite backups encrypted (`age`)
- [ ] Railway's own backups, if enabled: confirm they are encrypted
- [x] A restore was rehearsed in the last 90 days (date: 2026-11-06)

Railway's backups stay inside Railway and wiping a volume deletes them, so the offsite copy is
required either way. Railway's backups only add faster restores.

### Nightly offsite backup

`ops/db-backup` is a Railway cron service: `pg_dump`, encrypted with `age`, uploaded to Cloudflare R2.
It reaches disk only as ciphertext and holds only the public key, so neither Railway's service nor R2
can read a backup. `bash ops/db-backup/smoke-test.sh` runs it end to end, restore included, in
throwaway containers.

1. **R2.** Create a private bucket `patientnova-db-backups`. Add a lifecycle rule that deletes objects
   after 30 days. Create an API token with Object Read & Write on that bucket only.
2. **Encryption key.** Run `age-keygen -o patientnova-backup.key` on your own machine. Store the file
   with the other key backups, then delete the local copy. It prints the public key (`age1...`).
   Losing this key makes every backup useless, and it is the one key that must stay out of Railway.
3. **Sentry.** In `patientnova-server`, create a cron monitor `db-backup` with schedule `0 7 * * *` in
   UTC and an alert on it. Copy its check-in URL, up to the final `/`.
4. **Railway.** Create a service from this repo with Root Directory `ops/db-backup`, Cron Schedule
   `0 7 * * *` (2:00 in Bogotá) and restart policy Never. Set these variables:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | Reference to the Postgres service's URL |
   | `BACKUP_AGE_RECIPIENT` | The `age1...` public key |
   | `R2_ENDPOINT` | `https://<account-id>.r2.cloudflarestorage.com` |
   | `R2_BUCKET` | `patientnova-db-backups` |
   | `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | The token from step 1 |
   | `BACKUP_HEARTBEAT_URL` | The URL from step 3 |

5. **Check.** Run it once with `railway cron run`. A `patientnova-*.dump.age` object appears in the
   bucket and the monitor turns green. Then do the first restore rehearsal below.

The job fails rather than upload when `pg_dump` fails or the file is under `BACKUP_MIN_BYTES` (1024).
Its Postgres client must be at least the server's major version: update `ops/db-backup/Dockerfile`
when the database moves to a newer major version.

### Manual backup

Before risky migrations, and until the nightly job runs:

```bash
pg_dump --format=custom --no-owner --dbname "$DATABASE_URL" \
  | age --recipient age1... --output patientnova-$(date +%F).dump.age
```

### Restore rehearsal

Every 90 days, in Git Bash, so the data stays in memory and the private key stays out of Railway. A
restored database is readable patient data: use this memory-only container, never a Docker volume.
If the image is missing, build it with `docker build --tag patientnova-db-backup:smoke ops/db-backup`.
Download the newest `.dump.age` from R2 into an empty folder outside OneDrive and run these from there.

Start the database, then paste the private key when `read` waits:

```bash
MSYS_NO_PATHCONV=1 docker run -d --rm --name pn-restore --tmpfs /var/lib/postgresql -p 127.0.0.1:5544:5432 -e POSTGRES_PASSWORD=restore -e POSTGRES_DB=restore postgres:18-alpine
read -rs AGE_KEY; export AGE_KEY
```

Restore. `exit 0` means it worked:

```bash
MSYS_NO_PATHCONV=1 docker run --rm -i -e AGE_KEY --network container:pn-restore --entrypoint bash patientnova-db-backup:smoke -c 'set -o pipefail; printf "%s
" "$AGE_KEY" > /tmp/key.txt && age --decrypt --identity /tmp/key.txt | pg_restore --no-owner --no-privileges --dbname postgresql://postgres:restore@127.0.0.1:5432/restore' < patientnova-YYYY-MM-DDTHHMMSSZ.dump.age; echo "exit $?"
```

Compare with the same query on production. Small differences are normal:

```bash
docker exec pn-restore psql -U postgres -d restore -tAc 'SELECT (SELECT count(*) FROM patients), (SELECT count(*) FROM appointments), (SELECT count(*) FROM "AuditLog")'
```

Read rows with the **password manager copies** of the keys, which proves the key backups work. It
exits 0 only when it read rows and decrypted all of them, and prints counts, never patient data:

```bash
read -rs ENCRYPTION_KEY; read -rs BLIND_INDEX_KEY; cd Server
DATABASE_URL="postgresql://postgres:restore@127.0.0.1:5544/restore" ENCRYPTION_KEY="$ENCRYPTION_KEY" ENCRYPTION_KEY_PREVIOUS="$ENCRYPTION_KEY_PREVIOUS" BLIND_INDEX_KEY="$BLIND_INDEX_KEY" pnpm run db:verify-restore; echo "exit $?"
```

`ENCRYPTION_KEY_PREVIOUS` stays empty unless the backup needs it (below); then also run
`read -rs ENCRYPTION_KEY_PREVIOUS` first. Passing it empty keeps a value in `Server/.env` from being used.

Clean up: `docker rm -f pn-restore`, delete the downloaded file, close the terminal, and record the
date in the checklist above.

Which keys a backup needs:

- A backup taken before a rotation needs the old key as `ENCRYPTION_KEY`.
- A backup taken during re-encryption (between the deploy and a scan of 0) needs both: the new key as
  `ENCRYPTION_KEY` and the old one as `ENCRYPTION_KEY_PREVIOUS`. `db:verify-restore` uses
  `ENCRYPTION_KEY_PREVIOUS` when it is set.
- To bring an old backup into production: set the new key plus the previous one, restore, and rerun
  the erasures and revocations as "Erasure" requires (they decrypt the audit log, so they need both
  keys). Then run `pnpm run pii:reencrypt`, as in step 5 of "Rotating keys" (report first, then with
  `--key-id`), until every model scans 0, and remove the previous key.

Patient data is sensitive personal data under Ley 1581 de 2012: store dumps only encrypted and
restrict access.

## Rotating keys

Rotate `ENCRYPTION_KEY` after a leak, or when the clinic's policy asks for it. Every stored ciphertext
carries the id of its key (`enc:v2:<kid>:...`, the first 8 hex characters of a hash of the key), so
the app can read values under the current key and under `ENCRYPTION_KEY_PREVIOUS` while
`pnpm run pii:reencrypt` moves everything to the new one.

### `ENCRYPTION_KEY`

1. Run one rotation at a time, and start none before the last one reached scanned 0 on every model, or
   only the examined look-alike rows from step 6 remain.
2. Generate the new key with `openssl rand -hex 32` and save it in the password manager next to the old
   one, outside Railway, before anything else. Note the date. Record the new key's id next to it; step 5
   checks it. From `Server/`, paste the new key when `read` waits:

   ```bash
   read -rs NEW_KEY; printf '%s\n' "$NEW_KEY" | pnpm run pii:key-id; unset NEW_KEY
   ```

   It reads the key from standard input, so the key stays out of the shell history and the process list,
   and prints only the 8-character id, never the key.
3. Take a manual backup (see "Manual backup"). If the nightly job is not yet proven, also confirm that
   the backup restores.
4. In Railway, change both variables in one deploy on every service that has the key:
   `ENCRYPTION_KEY_PREVIOUS` = the old key, `ENCRYPTION_KEY` = the new one. Deploy once, at a quiet time.
   An old instance still running during the overlap fails on values written with the new key until it
   stops. It corrupts nothing.
5. Once the old deployment has stopped, run the command from `Server/` in Git Bash against production.
   Set every variable it uses in the shell: `config.ts` falls back to `Server/.env` for anything unset,
   so a missed key would be your local one. Paste, in this order, the production `DATABASE_URL`, the new
   key, the old key and the production `BLIND_INDEX_KEY`, each when `read` waits (nothing is shown):

   ```bash
   read -rs DATABASE_URL; read -rs ENCRYPTION_KEY; read -rs ENCRYPTION_KEY_PREVIOUS; read -rs BLIND_INDEX_KEY
   export DATABASE_URL ENCRYPTION_KEY ENCRYPTION_KEY_PREVIOUS BLIND_INDEX_KEY NODE_ENV=production
   pnpm run pii:reencrypt; echo "exit $?"
   ```

   Without arguments it only reports and writes nothing. It prints `Current key id: <kid>` and, per model,
   `stale N, no key opens N`. Stop unless `Current key id` is the id you recorded in step 2. Many values
   no key opens usually mean `ENCRYPTION_KEY_PREVIOUS` is wrong or empty: fix it before going on. Then
   re-encrypt, with the id from step 2:

   ```bash
   pnpm run pii:reencrypt --key-id <kid>; echo "exit $?"
   ```

   It writes only when `<kid>` is the current key id; otherwise it names both ids, writes nothing and
   exits with 1. It prints, per model, `scanned N, updated N, skipped N, failed N`. If it reports rows that
   changed while being re-encrypted, run it again. Repeat until every model scans 0 (step 6 covers rows
   that stay `failed`). It then prints `Every stored ciphertext is under key <kid>.` It covers the audit
   log too, changing ciphertext only: plaintext and rows redacted by `patient:erase` stay as they are.
   Close the terminal when done: it holds the keys.
6. A `failed` row stops the procedure until it has been examined (the command exits 1). The command lists
   every value no key opens as `model / field / record id`, and nothing more. That value stays as it is;
   the other values of the same row did move. A row can list several fields: examine every listed field
   on its own, because one look-alike does not explain the others. Look at each value in `psql`; never
   copy it into a ticket or chat. Real ciphertext is the prefix (`enc:v1:` or `enc:v2:<8 hex>:`) followed
   by a long base64 string (at least about 40 characters, no spaces). The command already moved every
   value that the current or previous key opens, so a `failed` value that looks like real ciphertext
   means a key is missing, whatever its key id: find that key, and do not go on to step 7. An `enc:v2:`
   id that differs from the printed `Current key id` only tells you which missing key wrote it, which
   helps to find it. A value whose rest is readable text (a name, for example), or short, or not base64,
   was typed by someone: the app stores a typed value that starts with `enc:v1:` or `enc:v2:<8 hex>:` as
   is and cannot read it back. It is plaintext and can stay. Record its model, field and id, and go on to
   step 7 once every other model scans 0 and only these examined values remain as `failed`.
7. Only when every model scans 0, or only the examined look-alike rows from step 6 remain, remove
   `ENCRYPTION_KEY_PREVIOUS` and deploy; do it right away after a leak. With look-alike rows left, the
   final "Every stored ciphertext is under key ..." line does not print, and that is expected. If a read
   then fails with
   `Unknown encryption key id`, put the previous key back and run the command again.
8. After step 5, keep the retired key outside Railway as long as the longest backup retention (30 days in
   R2, longer if Railway's own backups are on), because backups from before that step need it. Record the
   date it can be deleted, then delete it.
9. Take a fresh backup, restore it and read it with `pnpm run db:verify-restore` using only the new key
   (see "Restore rehearsal"): it must print `exit 0`. That reads only a sample of patients, so in the
   same terminal also run the report against the restored copy with only the new key. With no previous
   key, any value still under the old key counts as `no key opens`, and nothing is written:

   ```bash
   DATABASE_URL="postgresql://postgres:restore@127.0.0.1:5544/restore" ENCRYPTION_KEY="$ENCRYPTION_KEY" ENCRYPTION_KEY_PREVIOUS="" BLIND_INDEX_KEY="$BLIND_INDEX_KEY" NODE_ENV=production pnpm run pii:reencrypt; echo "exit $?"
   ```

   Every model must show `stale 0` and it must print `exit 0`, apart from the examined look-alike values
   from step 6 (the report exits 1 while any value no key opens remains).

Limits:

- Rotating does not protect data already copied together with the key. A leak still follows section 7 of
  `docs/compliance-patient-data.md`.
- Roll back the code only as far as the release that first reads `enc:v2:` values; older code cannot
  read them.

### `BLIND_INDEX_KEY`

Back up the new key outside Railway, set it, bump `PII_VERSION`, deploy, and let the backfill that runs
on start rehash every row. Until it finishes, rows not yet rehashed are missed by email, phone and name
search, by `toHash` reply matching and by the email unique index, so rotate at a quiet time.

## Erasure and export

Clinical records must generally be kept, so most deletion requests end in restricted access. Run these only after the clinic approves, with the production environment.

### Erasure

```bash
pnpm run patient:erase <patientId>            # reports what would go, changes nothing
pnpm run patient:erase <patientId> --confirm  # one transaction, cannot be undone
```

It removes the patient, medical record, appointments, reminders, consents and booking requests from their contacts, redacts their audit rows and writes one `DELETE` audit row with no personal data. Then:

1. Ask vendors to remove what they hold and you can reach: Brevo contacts and Twilio message logs.
2. Add the patient id to the erasure register in the request log, outside the product. Backups keep the data for up to 30 days.
3. **After any restore, rerun `patient:erase --confirm` for every id in that register** before the data serves anyone. Do the same with `consent:revoke` for revocations made after the backup.

### Clinic export

A clinic leaving the service gets its patients, appointments, reminders, consents and medical records as JSON, soft-deleted rows included. It is readable patient data, so the command refuses to print to a terminal. Encrypt it with a key the clinic gave you:

```bash
pnpm --silent run clinic:export <clinicUserId> | age --recipient age1... --output clinic-export.json.age
```

Open it once with the clinic to confirm it is readable and complete before anything is deleted.

## Error tracking (Sentry, optional)

- Sentry org `juanmanuelgallego`, projects `patientnova-server` and `patientnova-portal`.
- API (Railway): set `SENTRY_DSN`. Every `logger.error`/`logger.fatal` line is
  reported (HTTP 5xx, pg-boss workers, cron, startup), plus uncaught exceptions; startup failures are
  flushed before `process.exit`. Unhandled rejections still crash the process (strict mode), as they
  do without a DSN. Release defaults to `patientnova-server@$RAILWAY_GIT_COMMIT_SHA` and environment to
  `$RAILWAY_ENVIRONMENT_NAME` (override with `SENTRY_RELEASE`/`SENTRY_ENVIRONMENT`). Stack traces are
  readable without an upload: `start` runs `node --enable-source-maps` against tsup's maps.
- Portal (Vercel): set `NEXT_PUBLIC_SENTRY_DSN` at build time. Environment defaults to
  `NEXT_PUBLIC_VERCEL_ENV` (`production`/`preview`; override with `NEXT_PUBLIC_SENTRY_ENVIRONMENT`) and
  release to `patientnova-portal@$NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` (needs Vercel's "Automatically expose
  System Environment Variables", on by default). The CSP `connect-src` is extended automatically.
- Portal source maps: Turbopack writes Debug IDs into the chunks (`turbopack.debugIds`), and
  `compiler.runAfterProductionCompile` calls `scripts/sentry-sourcemaps.mjs` inside `next build` (before
  Vercel collects the output) to upload `.next/static` maps with `SENTRY_AUTH_TOKEN` (an organization
  auth token, set in Vercel for every environment that should upload) and then delete every `.map` so
  none are served. A Vercel production build without the token fails; elsewhere the upload is skipped
  with a warning. Never rewrite chunks after compilation (`sentry-cli sourcemaps inject`): their content
  hash names stay the same and Vercel's CDN keeps serving the previously cached copy.
- Both sides disable every automatic data collector and scrub events (`scrub.ts`): no request bodies,
  cookies, headers, query strings, breadcrumbs or user details; emails/phone numbers in messages are
  masked, and Prisma invocation errors are cut to the operation name (they render argument values). Do not add integrations that re-enable request capture.
- Sentry is a third-party processor: list it in the privacy policy before enabling it in production.

## Disabled provider accounts and background jobs

Jobs check that the provider is `ACTIVE` and not deleted when they run. A pending reminder for a
disabled provider becomes `CANCELLED`, with an audit entry, when its worker processes it, including
bulk messages. Deleting or deactivating an account does not drain its queues immediately. Restoring
the account never revives cancelled reminders or replays skipped notices; work not yet processed
can run if the account is active again by then.

Daily agendas, failure alerts, patient and provider booking notices (including cancellations),
request nudges, Meet provisioning and Google connection checks are skipped for disabled providers.
Hold expiry, retention cleanup, appointment completion and delivery tracking continue. Messages
already handed to a messaging service cannot be recalled by disabling the account.

## Google Meet connection

Each provider connects their own Google account (`google_connections`, refresh token encrypted at
rest). A refresh token can stop working without any action in PatientNova.

- **Why connections expire (checked 2026-11-02; the result was not recorded).** In Google Cloud Console →
  OAuth consent screen, check the publishing status. In "Testing", Google expires refresh tokens after
  7 days: move the app to "In production" (verification may be required for the Meet scope). Other
  causes: the provider changed their Google password, revoked access in their Google account, or more
  than 50 refresh tokens were issued for the same account and client.
- **Detection.** With `ENABLE_SCHEDULER=true`, the `check-google-connections` job runs daily at 11:00
  UTC (06:00 Bogotá). It refreshes each active connection's access token. A rejected token
  (`invalid_grant`) marks the connection expired, with one `GOOGLE_CONNECTION` audit row (source
  `JOB`). Network errors or a Google outage change nothing. Providers can also check on demand from
  Settings → Integraciones ("Verificar ahora", `POST /v1/google/connection/verify`, 5 per minute).
- **Recovery.** The provider reconnects from the banner or from Settings. Nothing else is needed.

### Video-call links for online bookings

- A patient booking at a virtual location gets a Meet link from the `provision-meet` job when the
  scheduler runs and the provider's Google connection is usable (the appointment is `PENDING` and the
  patient confirmation waits for the link). Otherwise, or when Google refuses (no connection, revoked
  token, missing scope or configuration) or still fails after 5 attempts, the appointment becomes
  `NEEDS_LINK`: the patient is told the link will follow, and the provider sees it in the banner
  ("citas en línea necesitan un enlace") and in the appointment drawer.
- `sweep-pending-meetings` runs every 15 minutes and hands any link still `PENDING` after 30 minutes to the
  provider, so a stuck job never leaves a patient without a confirmation.
- Recovery: the provider adds any video-call link (Meet, Zoom, ...) by editing the appointment. The
  patient gets it on their channel and the linked reminder is re-rendered. To find affected appointments:
  `GET /v1/appointments/needs-meeting-link` (admins).

## Patient messages and booking confirmation by link

Patients book without an account. The booking form holds the time for 15 minutes and sends a link
(`${PORTAL_URL}/book/confirmar/<token>`) by email or WhatsApp, the patient's choice; nothing is booked,
and the provider hears nothing, until the patient opens the link and clicks "Confirmar mi cita". There
are no login codes. Portal notices and reminders follow each patient's `reminderChannel`, falling back
to email, WhatsApp and SMS; the confirmation link goes only to the contact the patient typed.

### Environment

| Variable | Meaning |
|---|---|
| `PORTAL_WHATSAPP_DAILY_CAP` | Distinct WhatsApp numbers that may receive a link in 24 hours, across providers. Default 60, also the production value. A non-numeric or non-positive value stops the API at boot, so the cap can never silently vanish. |
| `ENABLE_SELF_SERVE` | `true` mounts the patient session routes ("Mis citas": list, cancel, reschedule). Off by default and in e2e: every `/v1/portal` path then answers 404 and the Portal hides the link. Nothing issues a patient session at the moment, so leave it off. |

`PORTAL_OTP_PAID_DAILY_CAP` and every `TWILIO_WHATSAPP_*_SID` variable are no longer read: remove them
from Railway. WhatsApp template SIDs live in code (`Server/src/twilio/whatsapp-templates.ts`).

### Templates

In Spanish, category `utility`. Their SIDs are the `WHATSAPP_TEMPLATES` constants in
`Server/src/twilio/whatsapp-templates.ts`; a new or re-approved template is a code change there. Meta must
approve the two of the confirmation link (`confirmLinkSid` and `unconfirmedExpiredSid`) before the link
flow is deployed.

| Constant | Used for | Variables |
|---|---|---|
| `patientPortal.confirmLinkSid` | Confirmation link, valid 15 minutes | `{{1}}` provider, `{{2}}` date, `{{3}}` time; URL button `https://<portal>/book/confirmar/{{4}}` (`{{4}}` is the bare token) |
| `patientPortal.unconfirmedExpiredSid` | Link not used in time, the time is free again | `{{1}}` provider, `{{2}}` date, `{{3}}` time |
| `patientPortal.confirmationSid` | Booked, approved, meeting ready | provider, date, time, place |
| `patientPortal.cancelSid` | Cancelled | provider, date, time |
| `patientPortal.rescheduleSid` | Rescheduled | provider, previous date and time, new date, new time, place |
| `patientPortal.requestRejectedSid` | Request rejected | provider, date, time |
| `patientPortal.requestExpiredSid` | Request expired | provider, date, time |
| `appointmentMeetingLinkSid` | Meeting link (existing template) | provider, link |

A formatted time ends in "a. m."/"p. m.", so a template must not put a full stop right after a time
variable. Submit the two link templates with exactly this text:

| Template | Body |
|---|---|
| Confirm link (`confirmLinkSid`) | `Tienes una cita pendiente con {{1}} el {{2}} a las {{3}}: confírmala con el botón en los próximos 15 minutos o el horario quedará libre.` URL button "Confirmar mi cita": `https://<portal>/book/confirmar/{{4}}` |
| Not confirmed (`unconfirmedExpiredSid`) | `No confirmaste tu reserva con {{1}} del {{2}} a las {{3}}, así que el horario quedó libre.` |

 The place is the location and address, the meeting link, or "Te enviaremos el enlace pronto".
There is no receipt message for an approval-mode request: the page the patient sees after the click is the
answer, and the provider answers later.

### Deploy checklist (booking confirmation by link)

1. Submit the two Utility templates (wording above) to Meta through Twilio and wait for approval, and
   put their SIDs in `Server/src/twilio/whatsapp-templates.ts`. This blocks the deploy.
2. Railway: leave `PORTAL_WHATSAPP_DAILY_CAP` unset (60). After the deploy, remove every
   `TWILIO_WHATSAPP_*_SID` variable and `PORTAL_OTP_PAID_DAILY_CAP`.
3. Deploy the Server first, then the Portal right away. Booking is broken between the two deploys: the old
   Portal calls endpoints the new API removed (OTP login, `POST /v1/portal/bookings`). Consider pausing
   online booking for that window.
4. While the migrations run, the old code can still create booking requests without `confirmedAt` (the
   backfill in `20261115000000_booking_unconfirmed` covers only rows that existed when it ran). The window
   is seconds, but such rows would be invisible to the provider. Look for them after the deploy:

   ```sql
   SELECT id, "userId", status, "createdAt" FROM booking_requests
   WHERE "confirmedAt" IS NULL AND "confirmTokenHash" IS NULL;
   ```

   Every match was made by the old code after an OTP login, so its contact was proven. Make them visible:

   ```sql
   UPDATE booking_requests SET "confirmedAt" = "createdAt"
   WHERE "confirmedAt" IS NULL AND "confirmTokenHash" IS NULL;
   ```

### Before WhatsApp confirmation links reach production

1. The templates are approved and both SIDs are set (deploy checklist, steps 1 and 2).
2. Send real WhatsApp links to the main Colombian carriers. Check delivery, delay, how the sender appears
   and that the URL button opens `/book/confirmar/<token>` with the token intact.
3. In the Twilio Console: a usage alert, and Geo Permissions on for every country that receives SMS
   reminders. SMS does not carry confirmation links.
4. Leave `PORTAL_WHATSAPP_DAILY_CAP` unset (60), and keep `ENABLE_SELF_SERVE` unset.
5. Counsel reviews the access notice shown with the booking form and confirms the privacy policy no longer
   needs to describe login codes. Any text change bumps `PRIVACY_POLICY_VERSION`.
6. Check a full booking, a confirmation, an unused link and an approval-mode request on a real phone.

The details step always offers Correo and WhatsApp. Turning WhatsApp confirmation off needs a code change,
because both link SIDs are required. A hit cap tells the patient to use email.

### WhatsApp booking caps

| Limit | Value | Change it with |
|---|---|---|
| Numbers per day, all providers | 60 | `PORTAL_WHATSAPP_DAILY_CAP` |
| Numbers per provider per hour | 30 | `PAID_CAP_LIMITS.perProviderNumbersPerHour` (code) |
| Requests per number per hour | 3 | `PAID_CAP_LIMITS.perPhonePerHour` (code) |

Every link sent on WhatsApp costs money and can be requested anonymously. The caps count booking requests
with `contactChannel = WHATSAPP`, whatever their status, and are checked before the time is held. A hit cap
creates nothing and tells the patient WhatsApp is unavailable and to use email (409); Sentry records
`Portal WhatsApp cap reached: <phone-cap | provider-paid-cap | paid-daily-cap>`. One `phone-cap` is usually
a patient retrying. Many `paid-daily-cap` or `provider-paid-cap` events mean number-rotating pumping or a
limit set too low: check Twilio usage before raising anything. The shared caps count numbers, not
messages, because that is what rotating numbers inflates: each number can still receive 3 requests an
hour, counted across all providers, and an unused link also sends one "not confirmed" notice, so the most
that can be sent is about six messages per number per hour. They can also overshoot slightly under
concurrency, because each start holds only its own provider's lock.

Other limits on the same flow: 10 booking starts per IP per 15 minutes, 20 link views, confirmations and
releases per IP per 15 minutes, 3 unconfirmed holds per contact, 5 booking starts per email address per
provider per hour (`EMAIL_SENDS_PER_HOUR`, any status, so start-and-release cannot flood one inbox), and
5 unconfirmed holds per provider (so one visitor cannot occupy a whole calendar; the holds expire by
themselves after 15 minutes). A hit start cap creates nothing. The limit of 3 live requests per contact is
checked at the click, in approval mode, because only then has the contact been proven: counting them at
the start would tell anyone who types an address that it has requests. The provider is never blocked by
an unconfirmed hold: an appointment or blocked time made over one wins, and the patient's click then
answers "unavailable" with the provider's contact.

A number without WhatsApp fails after Twilio accepts the message (63024). Nothing learns about it: the
patient finds no link, lets the time lapse (it frees itself after 15 minutes) and books again by email.

## CSP rollout (Portal)

The Content-Security-Policy ships as `Content-Security-Policy-Report-Only`. After a staging soak with
no console violations, set `CSP_ENFORCE=true` for the Portal build to enforce it. Headers are set at
build time, so redeploy after changing the variable.

The policy has no `report-uri`: in report-only mode a violation shows only in the console of whoever
triggers it. The CI e2e job builds with `NODE_ENV=production` and `CSP_ENFORCE=true`, so the suite runs
under the enforced policy. `'wasm-unsafe-eval'` is there for the medical record PDF.

## End-to-end tests

CI runs Playwright against a throwaway stack (Postgres + API + Portal inside the job, seeded by
`pnpm run db:seed-e2e`). Locally: start a database whose name contains `test` or `e2e`, run the API and
the Portal, then `pnpm e2e` in `Portal/` with the variables from the `e2e` job in `.github/workflows/ci.yml`.
The suite runs serially because one provider has one calendar and overlapping appointments are rejected.
A full run starts 8 bookings and makes 17 link view, confirm and release calls from one IP, against limits of 10 and 20 per 15 minutes, so wait 15 minutes before rerunning the public specs, and keep new specs to the starts and clicks they need. Specs read the emailed link from the mock Brevo server (`/__test/latest-link?to=<email>`).
