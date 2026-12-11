# Booking

Patients book without an account: pick a need and a time, leave a name and one contact, then click the link sent to that contact. The click is the proof of the contact; nothing touches a patient before it. Backend paths are relative to `Server/`, frontend paths to `Portal/`.

## Flow

1. **Start** `POST /v1/public/providers/:slug/bookings` (`bookingStartService.start`, limiter `portal-booking-ip` 10/15min, `requireCaptcha('booking')`): holds the slot as an `UNCONFIRMED` `BookingRequest` for `min(now + 15 min, startAt)` and sends `${PORTAL_URL}/book/confirmar/<token>` to the contact by `EMAIL` or `WHATSAPP` (the patient's choice, never SMS). Returns 202 with one shape for every contact, plus a `releaseToken`.
2. **View** / **Confirm** / **Release** `POST /v1/public/booking-confirmations/{view,confirm,release}`: anonymous, no CAPTCHA, one `booking-confirm-ip` bucket (20/15min). Only `confirm` (the button) changes state; opening or scanning the link never does.
3. **Confirm** books (`AUTO_CONFIRM`) or sends the request to the provider's inbox (`REQUIRE_APPROVAL`, or review routing).

`confirmar` is a reserved slug.

## Start

- Start and view touch no patient: no patient lookup or write, no consent row, no appointment before the click.
- Order under the provider lock: live (`resolveBookingMode`) → bookable type/location → `isSlotFree` (holds counted) → `enforceCaps` → `createUnconfirmedWithin`.
- `enforceCaps`: 3 live UNCONFIRMED per contact, 5 live UNCONFIRMED per provider, `EMAIL_SENDS_PER_HOUR` = 5 rows per email per provider per hour in any status, plus WhatsApp paid caps. Counters only ever count what anyone could trigger by typing the contact, never what the contact did after proving it (that would reveal its requests).
- WhatsApp paid caps count `booking_requests` rows with `contactChannel = WHATSAPP`, under the lock, before the hold (`portal-paid-caps.ts`): 3 per number per hour across providers, 30 distinct numbers per provider per hour, `PORTAL_WHATSAPP_DAILY_CAP` distinct numbers per 24h across providers (default 60). A hit cap creates nothing, answers `WhatsAppUnavailableError` (409, use email) and logs at error level `Portal WhatsApp cap reached: <phone-cap|provider-paid-cap|paid-daily-cap>` with no PII.
- A link that cannot be sent releases the hold (`resolvedBy: 'system'`, audit) and answers `ConfirmationLinkNotSentError` (503): the patient is told to check their inbox only for a message that left.
- The booking form takes no phone: `patient` is strictly `{ name, lastName }` (`patient.phone` is 400). The body's `language` (the page's) goes to `BookingRequest.consentLanguage`.

## Tokens

- 32 random bytes (`request-token.ts`), stored only as SHA-256 (`confirmTokenHash`, `releaseTokenHash`).
- Tokens travel only in JSON bodies. The link's own path is the one place a token appears, so the page sets `referrer: no-referrer` and logs use `loggedPath(req)`; no API URL, log, audit row or Sentry event carries one.
- `releaseToken` (returned by start, kept in component state) frees a mistaken hold and is never sent in a message.
- Unknown tokens answer 404; `view` answers every other state, with no patient name or contact.

## Holds

- A live hold is a `BookingRequest` PENDING or UNCONFIRMED with `holdExpiresAt > now` (`src/booking-requests/`). Expiry is by clock, never by the cron. Holds last `min(now + 48h, startAt)` once confirmed.
- Holds block their slot for patients: `loadLiveHolds` feeds the slot engine's `holds` (buffer included), so public slots and `isSlotFree` count both.
- The exclusion constraint cannot see the clock, so `bookingRequestService.createUnconfirmedWithin` first expires stale holds under the lock.
- The provider wins over a hold it cannot see: `checkConflict` (`findLiveHoldOverlap`) throws `AppointmentHoldConflictError` (mapped to `SlotUnavailableError` on portal paths) only for PENDING requests with `confirmedAt`, never for UNCONFIRMED ones.
- A click after the provider took the time is refused and the hold released: `confirmWithin` reruns the slot rules (`isHeldSlotFree`: `isSlotFree` with `excludeRequestId`, buffer, availability and grid, lead time as of the hold's `createdAt`), and `createWithin`'s conflict check stays the backstop.
- Pass `excludeRequestId` (`slotRules` options, `createWithin` opts) only when resolving that same request.
- `BookingRequest.email/verifiedPhone/name/lastName` are encrypted with `emailHash`/`verifiedPhoneHash` blind indexes; audit rows for requests never carry them.

## Confirm

Only through `bookingConfirmationService.confirm` (`booking-confirmation.service.ts`), under `withProviderLock`, on the row re-read on `tx`:

1. Anything but a live UNCONFIRMED row commits nothing and answers its state.
2. `resolveBookingMode` → bookable type/location → slot rules (`isHeldSlotFree`, else `SlotUnavailableError`).
3. `REQUIRE_APPROVAL`: `enterInboxWithin` (3 live confirmed PENDING per contact, else `PortalRequestLimitError`; 50 PENDING per provider; UNCONFIRMED → PENDING with `confirmedAt` and `holdExpiry(now, startAt)`; required `BOOKING_REQUEST` audit; `received` notice). The patient sees `requested` ("Solicitud enviada") and gets no receipt email.
4. Otherwise `bookForIdentityWithin`: `resolvePortalPatient` → create the patient (`source: PORTAL`) or reuse one, never modifying it → upcoming cap → `findRevokedSince` → `ensureCurrentConsent` with the stored evidence → `createPortalAppointmentWithin` with `excludeRequestId` → request APPROVED (`resolvedBy: 'patient'`) + required audit.

A refused click (slot, provider, type or cap) releases the hold in its own transaction (CANCELLED, `resolvedBy: 'system'`, audit) and answers 409 (404 for provider/type/location); the page shows `unavailable` with the provider's contact. A request that did not end in a live appointment (rejected, expired after confirming, approved but cancelled or deleted) views as `unavailable`. The server derives price, duration, end and status; map conflicts, 23P01 included, to a neutral `SlotUnavailableError` that shows no one else's times.

**Review routing**: in auto-confirm, `resolvePortalPatient` returning `{ kind: 'unavailable', review: true }` (an inactive or deleted-only match) makes `bookForIdentityWithin` return `review`, and the request enters the inbox as `BookingRequestKind.REVIEW` (the patient sees `requested`). `review: false` (revoked `portalAccessEnabled`) stays `PortalBookingUnavailableError`. Only the booking path reads `review`.

## Provider inbox

`/v1/booking-requests` (`authenticate` + `requireAdmin`; `booking-request-review.service.ts`):

- Tabs `pending | resolved | expired` by effective status (PENDING past `holdExpiresAt` is EXPIRED), `count`, and detail with `candidates` computed at view time from the verified contact only, never stored.
- The provider never sees UNCONFIRMED rows, nor EXPIRED/CANCELLED rows with `confirmedAt = null`, in the inbox, count, detail or notices.
- Approve: lock → PENDING and live (else `BookingRequestNotPendingError` 409) → patient (`existingPatientId` picks an active candidate; `restorePatientId` restores a deleted one, 409 while an active one holds the email, allowed alongside others sharing a number; else the contact's single match, for a number only a single trusted one, reactivating INACTIVE; else create `source: PORTAL`) → `ensureCurrentConsent(..., request.consentAcceptedAt)` → `createPortalAppointmentWithin` with `excludeRequestId` → APPROVED with ids → required audits → `enqueuePortalNotifications('approved', ...)` (patient only; none while the Meet link is PENDING). Any failure rolls back and the request stays PENDING. Approval does not need `isBookingLive`.
- Reject releases the slot and sends a neutral patient email.

## Patient identity

- Match patients only through `resolvePortalPatient` (`src/portal/patient-resolution.ts`); its `patient`/`unavailable`/`none` result never reveals patient existence through response shape or status. It and portal patient creation call `bindAuditPortalPatient`.
- A phone identifies a patient only when exactly one trusted active record holds it (`classifyPhoneMatch`): an SMS number, or a WhatsApp number not flagged unverified. Unverified records do not count, so a typed number cannot lock out its real holder. Any active revoked match fails the whole number closed; several or only-unverified matches are `unavailable, review: true`. There is no "who are you?" picker: it would show a family member's name to whoever holds the phone.
- Typed numbers are never identities. A new portal patient gets only the contact that confirmed the link (`newPatientContact`). `Patient.whatsappUnverified` survives on older records whose number came from the form; it clears only when the provider changes the number, sets `reminderChannel = WHATSAPP`, or links the record to a request confirmed on that same number.

## Consent

- `ensureCurrentConsent` (`src/patient-consents/`) is idempotent on `patient_consents_active_key` and audits inside `tx` only on insertion. Only the server picks `PRIVACY_POLICY_VERSION`.
- Consent gates only the portal. Revocation (`consent:revoke`) is in `patients.md`; approval and confirm refuse a request older than a revocation (`findRevokedSince`).
- The authorization text has one source, `Portal/src/config/consentText.ts`, one text per language. Changing any of them, the policy or the patient conditions bumps `PRIVACY_POLICY_VERSION` and adds a folder under `docs/legal/versions/` (Spanish files, plus `en/` and `fr/` authorizations), because consent rows store only the version and the language (`BookingRequest.consentLanguage` → `PatientConsent.language`).
- Booking needs the clinic's legal identity plus a public phone or WhatsApp (`hasLegalIdentity` readiness): the real alternative that keeps the portal voluntary.

## Providers, readiness and slots

- Resolve slugs only with `publicBookingService.resolveProvider(slug, 'reachable' | 'live')`: reachable for profile, images and start; live for slots (start re-checks `resolveBookingMode` under the lock). Invalid, unknown and unavailable providers share `ProviderNotFoundError`; closed profiles list no types or locations.
- Reachable: provider active, not deleted, with a slug. Live: also booking enabled and ready. Use `bookingSettingsService.isBookingLive(userId, tx)` after the provider lock; pages, images, the confirmation view and sessions need only `isPortalReachable`. Never re-derive these.
- Readiness (slug, availability, bookable type/location) is checked when enabling. Lost readiness keeps `bookingEnabled` but reports `live: false`; the profile still serves, confirming refuses and releases the hold. Profile/session expose `bookingOpen`. Booking settings (`src/booking-settings/`, `/v1/booking`) are always mounted.
- Availability: ISO weekdays, half-open wall-clock minute ranges in `User.timezone`, a 5-minute grid, no midnight crossing. Resolve per date, never by fixed offsets; replace the week atomically under `withProviderLock`.
- Slots come from `generateSlots`/`isSlotAvailable` over `ACTIVE_STATUSES` appointments plus non-deleted blocked time. Expose `lastBookableDate` for paging.
- Public DTOs are allow-lists: no `userId`, private contacts (`phoneNumber`/`whatsappNumber`), settings or location `instructions`. Exceptions: the public profile (`bio`, `specialty`, `publicPhone`, `publicWhatsapp`, `legal`, also shown while booking is paused) and `reschedulePolicy`, non-null only while patients can reschedule (booking open, `AUTO_CONFIRM`).
- Public images serve only allowed data-URL image bytes with `Cross-Origin-Resource-Policy: cross-origin`; Portal CSP `img-src` allows the API origin.

## Virtual bookings

- Locations may be virtual and `bookableOnline`. `Appointment.meetingStatus` (`NOT_REQUIRED | PENDING | NEEDS_LINK | READY`) is set only through `resolveMeeting` (`src/appointments/appointment-meeting.service.ts`). Virtual without a URL is allowed only on portal create (`createWithin` option `meetingPending`) or while `PENDING`/`NEEDS_LINK`; provider-created virtual appointments need a URL.
- `auto` mode (scheduler on and a usable Google connection, read on `tx`) creates `PENDING` and enqueues `provision-meet` on `tx` (`singletonKey`); otherwise `manual` → `NEEDS_LINK`.
- Google is called only in the `provision-meet` worker, never inside a transaction. It sets the link through `updateWithin` under the lock and falls back to `NEEDS_LINK` (`markNeedsLink`, `src/portal/portal-meeting.service.ts`) on provider-side errors or the final attempt. `sweep-pending-meetings` moves `PENDING` older than 30 min.

## Audit

- Portal actions run in `runInAuditContext(portalPatientAuditContext({...}), fn)` (`ActionSource.PUBLIC_PORTAL`, hashed actor id). Portal actor ids come only from `portalActorId` (`src/audit-log/audit-actors.ts`). Actions before a contact is proven (start, release, an unsent link) use `portalAnonymousAuditContext` (`PORTAL_ANONYMOUS_ACTOR_ID`).
- After `bindAuditPortalPatient`, later rows in that action carry `AuditLog.portalPatientId`. `GET /v1/audit-logs?portalPatientId=` returns PUBLIC_PORTAL rows linked to the record plus unlinked rows (requests, confirmations) of the actors of its current email and numbers, never an unverified number. Portal activity is never filtered by actor id alone.
- The email form of `portalActorHash` stays byte-identical: stored rows depend on it.

## Public API

- Mount only through `createPublicApiRouter()` (anonymous, no cookies or credentials) or `createPortalSessionRouter()` (credentialed, exact Origin on mutations), BEFORE provider CORS, body parsers and the global limiter in `app.ts`. Bodies are limited to 10kb.
- `createPublicLimiter` is coarse, in-memory, per-instance and per-IP. Brute-force-sensitive counters live on domain records, enforced transactionally under the provider lock (`enforceCaps`, `checkPaidCaps`).
- Public endpoints that send messages or create records use `requireCaptcha(createCaptchaVerifier(), '<action>')` after limiter and parser; `TurnstileWidget` sends the matching action and `captchaToken`. Confirmation view/confirm/release and session routes take no CAPTCHA: the token is the proof.
- Turnstile checks hostname, action and `challenge_ts` and fails closed (outage: 503). `CAPTCHA_SECRET` is required in every environment; `.env.test`/CI use Cloudflare's test secret, and only `isTurnstileTestSecret` plus testing metadata may skip hostname/action checks. Portal CSP keeps `https://challenges.cloudflare.com`; a missing `NEXT_PUBLIC_TURNSTILE_SITE_KEY` shows an error and blocks submission.

## Self-serve ("Mis citas", off)

Behind `ENABLE_SELF_SERVE=true`, default off: `createPortalSessionRouter()` is empty and every `/v1/portal` path is a 404; `/users/me` exposes `selfServeEnabled`, the public profile `selfServe`, and patient emails carry the `appointmentsUrl` link only while it is on. Nothing issues a session today. Rules for code that does:

- A session proves a `PortalContact` (`src/portal/portal-contact.ts`, an email or a phone), never a patient; read `session.contact`. Portal JWTs carry a random `sid`; CSRF is `createCsrfToken(sid, PORTAL_AUTH_SECRET)`. Session routes use `portalSessionGuard`, read only the `portal_session` cookie with `verifyPortalToken`, recheck `isPortalReachable` per request, answer one `401 'Invalid session'`, and scope by `req.portal`, never client ids.
- Own requests go through `ownRequestWhere` (`emailHash` or `verifiedPhoneHash`); `listLiveOwn`/`findLiveOwn` see only PENDING with `confirmedAt`. `POST /requests/:id/cancel` (`portal-change-ip` + `portalSessionGuard`): lock → own live PENDING → CANCELLED + audit; every miss is `PortalRequestNotFoundError` (404); works while booking is paused.
- Cancel and reschedule use `portal-change-ip` + `portalSessionGuard`, `portalActionContext` and `canCancel`/`canReschedule` (`src/portal/portal-appointment-actions.ts`), exposed as flags on `PortalAppointmentDto`; the frontend acts on those flags only.
- Cancel: lock → `requireConsentedPatient` → `findOwn` → `canCancel`; every miss is `PortalAppointmentNotFoundError` (404). Any upcoming active appointment can be cancelled, provider-created ones included, while booking is paused too.
- Reschedule: lock → live + `AUTO_CONFIRM` (`requireSelfBooking`, also in approval mode; 404) → consented patient → `findOwn`/`canCancel` (404) → `canReschedule` (409: needs `source=PORTAL`, a still-bookable type/location, remaining `maxPatientReschedules`, enough `minRescheduleNoticeHours`, else `PortalRescheduleUnavailableError`). Body strictly `{ startUtc, patientTimezone }`; an unchanged start is 400. Use the current type duration and `loadBusy(..., { excludeAppointmentId })`; move with `updateWithin(..., { patientTimezone, replaceSettledReminder: true })`, keeping price, status and `confirmedAt`; skip the patient booking cap; increment `patientRescheduleCount` only on success.
- `loadReschedulable` is shared with `GET /appointments/:id/slots` (strict `{ from, to }`), which uses `computeSlots` with `excludeAppointmentId` and removes the current start.

## Portal pages

- Public pages live in `src/app/book/[slug]`, outside `(provider)` and outside `proxy.ts` matching (`test/proxy.test.ts`), with no `AuthProvider` or `/users/me` probe.
- Steps: need, time, details (`PatientDetailsStep`, "Último paso": name, Correo or WhatsApp, consent, CAPTCHA), then `BookingResult` ("Revisa tu correo"/"Revisa tu WhatsApp"). "¿Te equivocaste? Corregir" releases the hold with the `releaseToken` and returns to details with the form intact.
- The link opens `/book/confirmar/[token]` (`BookingConfirmationPage`, outside `[slug]`, `noindex`, `no-referrer`): it only reads until "Confirmar mi cita" is clicked, then shows confirmed, requested, expired or unavailable. "Mis citas" shows only while `provider.selfServe`; without a session it shows the shared "no disponible" state.
- `useBookingFlow` keeps only the step name in history and `reachableStep` lands a stale entry on the furthest valid step; sheets use `useHistoryOverlay`, so back closes them. From 960px `BookingFlow` swaps `ProviderHeader` for the always-open `ProviderPanel` and passes Atrás to `StepScreen` (tests render phones unless they stub a media query).
- Anonymous reads use `publicApi`/`usePublicQuery`, never the provider's `useApiQuery`/`fetchWithAuth`. Start, view, confirm and release go through `src/api/portal/useBookingConfirmation.ts` with the token in the JSON body; view is a plain call, not a mutation, so StrictMode's doubled effect cannot trip the in-flight guard. Session calls use `portalApi`.
- Times use the patient's device zone (`browserTimezone()`) explicitly, through `src/utils/publicBooking.ts` (`slotQueryRange`, `slotWindow`, `lastBookableDateIn`, date grouping). `useSlotChooser` + `SlotChooser` load one `slotWindow` (27 visible days: the API allows 31 and `slotQueryRange` pads both ends) at a time, accumulate, and stop after `MAX_EMPTY_WINDOWS` empty ones. Reschedule slots come from the session endpoint.
- `ContactChoiceField` offers Correo and WhatsApp. The profile always reports `whatsappConfirmation: true` (both link SIDs are required); the Portal still hides WhatsApp when it is false. Patient copy promises no channel beyond that choice. A WhatsApp-cap 409 switches the form to Correo and shows the server message.
- Always show booking consent; submit no price, end or status. Map booking 409s to the page's messages; a taken slot clears the selection and reloads. Public 404s share the "no disponible" page. Cancel/reschedule 404 closes the action and refreshes; slot 404/409 returns to the list with the server message.
- Confirmations use in-app `ConfirmDialog` with its own `FocusTrapProvider` (never `window.confirm`). The appointment being moved lives in component state, not the URL.
- Public pages are light only: `<html>` may stay dark, and `data-theme="light"` on the `book` layout frame resets the tokens; the frame also sets `color`, since `<body>` already resolved its own. An undefined `--c-*` token silently inherits. `test/utils/publicTheme.test.ts` guards the tokens and `e2e/tests/public/legibility.spec.ts` measures 4.5:1 on every screen, disabled controls included.
- Booking pages speak the provider's language: `docs/agents/i18n.md` § Booking pages.
