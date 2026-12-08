<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Portal

Paths are relative to `Portal/`. Before working on booking pages, read `../docs/agents/booking.md` § Portal pages; for any text, date or number, `../docs/agents/i18n.md`. E2E: `e2e/AGENTS.md`.

## Time

- The provider UI uses `user.timezone`: components read `useDisplayTimezone()` and pass it explicitly to `src/utils/TimeUtils.ts`; implicit defaults are for non-React callers. `AuthContext` sets it; an invalid zone falls back to browser time and reports to Sentry. Calendar pages pass one timezone through hooks and views.
- Instants never go through local `Date` getters/setters or bare `toLocale*String`.
- Calendar days (birth and evolution-note dates) are UTC midnight: write with `calendarDayToIso`/`DateTimePicker mode="calendarDay"`, read with `calendarDayOf`/`fmtCalendarDay`/`getAge`, never through a timezone. Bare `YYYY-MM-DD` and `mode="localDate"` are calendar days too.

## Pickers

- They live in `src/components/Pickers/`. Days: `DateTimePicker` (`calendarDay`/`localDate`) and `DateRangePicker` over `PickerField`. A date with a time: `DateTimeField` (`when`, per-day `time` rules; `AppointmentDateTimePicker` adds business hours, busy spans and duration). Times: `TimeField`, `TimeRangeField` (availability), `DateTimeRangeField` (one-day bloqueos).
- Time rules and typed parsing have one source, `timeRules.ts`: values are `"HH:mm"` (`24:00` only with `endOfDay`, for availability ends), lists step 15 min, typing 5 min in either clock; display follows `format`/`TimeFormatProvider` (12 h as `9:30 a. m.`).
- A fine pointer gets typed boxes (strict `useDateInput()` format; a time box is an ARIA combobox with a listbox), committed on Enter/blur through the same rules; a coarse pointer gets a button that opens a `Sheet`. Tests reach times as `getByRole("option", { name })`.
- Wall time is held as UTC-mode dayjs via `toPickerValue`/`fromPickerValue` (`src/utils/pickerValue.ts`).

## Forms

A placeholder that reads like a value is a real suggestion built from the form's data, and Tab fills it into the empty field (`fillOnTab`, `src/utils/fillOnTab.ts`; `TextField` does it for any placeholder). Guidance goes in a `form-input-hint` below the field. Only prompts are exempt: search boxes, selects, patient pickers, date/time boxes and the unlabeled template-editor inputs.

## Search indexing

- `/book/[slug]` is `noindex` unless the public profile says `indexable` (`User.searchIndexable` AND booking open, decided by the API); `generateMetadata` reads it through `src/utils/seo/publicProviders.ts` (cached, fails closed to `noindex`). Confirmation and "Mis citas" pages are always `noindex`.
- `GET /v1/public/providers` lists only indexable slugs for `app/sitemap.ts`, which lists every language with its alternates. `robots.ts` keeps `/book` and `/login` crawlable: their `noindex` only works if crawlers fetch them.

## Service worker

`public/sw.js` is registered only from the login and protected layouts. It caches only `/_next/static/*` and `/offline.html` and answers only provider-path navigations: its `PROVIDER_PATHS` equals `PROTECTED_PATHS` (`src/proxy.ts`) plus `/login`. Bump its `VERSION` when `offline.html` changes.

## Marketing screenshots

- `src/assets/screenshots/<language>/` (listed in `src/components/Landing/screenshots.ts`, text in `Marketing.shots`) come only from `pnpm run screenshots` (`e2e/screenshots.config.ts`) against a local stack seeded by `db:seed-data`: made-up data, initials for the account photo, no localhost links, never real patients.
- Per language: `pnpm run db:seed-data -- --language=<language>` in `Server/` (practice, account language and timezone from `seed-data-content.ts`), then `SCREENSHOT_LANGUAGE=<language> pnpm run screenshots`. Every language keeps the same capture sizes; English and French hide the Colombian holiday markers.
- Retake them when those screens change visibly. `HeroPhone` mirrors the booking flow by hand (text in `Marketing.hero`) under the same rule.

## Google connection UI

Rules: `../Server/AGENTS.md` § Google connections.
