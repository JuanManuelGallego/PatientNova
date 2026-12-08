# Notifications, reminders and email

Backend paths are relative to `Server/`, frontend paths to `Portal/`. Message language: `i18n.md`. Consent PDF links and attachments: `patients.md`.

## Patient routes

- Every patient message follows `resolvePatientRoute` (`src/portal/patient-route.ts`): `reminderChannel` when it has an address, else email, WhatsApp, SMS, never an unverified number. Null means skip, and it is null once `messagesStoppedAt` is set.
- A booking request has no patient yet, so its notices (`confirm-link`, `unconfirmed-expired`, `request-rejected`, `request-expired`) go to the contact that sent it. `confirm-link` is the only message carrying the token (email body, or the bare `{{4}}` of the WhatsApp URL button), and nothing logs its variables.
- Render only through `renderPatientNotice` (`src/portal/patient-notices.ts`). Patient WhatsApp templates are `WHATSAPP_TEMPLATES.patientPortal.*` (`confirmLinkSid` and `unconfirmedExpiredSid` are the two Utility templates of the link flow); the meeting link reuses `{1: provider, 2: url}` of `appointmentMeetingLinkSid`.
- Phone notices and portal SMS reminders carry the provider, the time and the place or link, never the appointment type, notes or the patient's name, and no template variable is empty. WhatsApp reminders keep the approved template, which greets by name.
- Patient-facing text uses `Appointment.patientTimezone ?? User.timezone`; provider text uses `User.timezone`. No full stop after a formatted "a. m."/"p. m.".

## WhatsApp templates

- Content Template SIDs are code, one set per language: `WHATSAPP_TEMPLATES[lang]` (`whatsappTemplates(lang)`, `src/twilio/whatsapp-templates.ts`), bulk ones in `bulk-template-config.ts` (`contentSid[lang]`). A new or re-approved template changes the SID there.
- A language whose set still holds a `PENDING_*` placeholder is left out of `AVAILABLE_LANGUAGES` (`src/i18n/available-languages.ts`), so user schemas refuse it; it becomes selectable once every SID is real.

## Booking request notices

- Queue `booking-request-notify` (`{ requestId, event }`): `enqueueBookingRequestNotifications` on `tx`, or `deliverBookingRequestNotificationsNow` after commit without the scheduler.
- `received`/`nudge` go to the provider on `reminderChannel` with no patient details (WhatsApp `portalRequestSid`; nudge `portalRequestNudgeSid` with the release time as `{{4}}`). `rejected`/`expired` go to the patient; `unconfirmed-expired` to the contact when the link was sent and never clicked, never to the provider. Workers reread and skip requests no longer in that state.
- `sweep-booking-requests` (15 min) expires stale holds per provider under `expireStaleWithin` and nudges once past half the hold (`nudgedAt` claimed with `updateMany`); stale UNCONFIRMED holds expire without a nudge. `purge-booking-requests` deletes non-PENDING rows after 90 days and never-confirmed rows after 48h (`UNCONFIRMED_RETENTION_HOURS`).

## Appointment notices

- `enqueuePortalNotifications(event, id, tx, previousStartAt?)`; `portal-booking-notify` payloads hold only ids, timestamps and kind; enqueue with `fromPrisma(tx)` so a rollback removes the jobs. Without the scheduler, send after commit, best effort.
- Workers reread the appointment, skip deleted or wrong-state records (CANCELLED for cancellation, active otherwise) and throw on failed sends so they retry. Reschedule notices skip superseded moves. Provider notices carry no patient details; their WhatsApp templates are `portal{Booking,Cancel,Reschedule}Sid`.
- A `PENDING` (Meet link not yet made) booking sends only the provider notice (`booked-link-pending`); the patient confirmation waits for `meeting-ready` (link set, or the "link will follow" fallback). A link set on a portal appointment fires `onMeetingLinkSet` in `updateWithin` (`meeting-ready` from `PENDING`, else `meeting-link`); callers that own the transaction run `afterCommit` when the scheduler is off. Emails and reminders never print a placeholder for a missing link.

## Reminders

- Enqueue `send-reminder` on `tx` when a reminder is created or its `sendAt`/`sendMode` changes (`startAfter: sendAt` for SCHEDULED), and only then: two simultaneous PENDING reads can send twice. Old jobs stay after moves; workers skip jobs more than a minute before the new `sendAt`.
- Cancelling an appointment cancels its PENDING reminder (`cancelLinkedReminder`); workers cancel instead of sending for deleted or inactive appointments.
- Rescheduling keeps a PENDING reminder's channel and address and moves `sendAt` (or cancels it when the preset leaves no time, or is `NONE`). Settled SENT/FAILED/CANCELLED reminders are unlinked with audit and replaced by a new one on the patient's route, never rewritten.
- Portal appointments get their reminder from `portalReminder` (`src/portal/portal-booking.service.ts`) at the provider's `portalReminderTiming`, read on `tx` at booking, approval and reschedule; none once the send time has passed or is not before the start. Its presets mirror the appointment modal's (`REMINDER_TYPE_CONFIG`, `Portal/src/types/Reminder.ts`) and `portalReminderSendAt` (`src/portal/portal-reminder-timing.ts`) computes them, clock presets in the patient's zone: change both together.
- A failed reminder stores `error` (technical text) and `errorCode`, built only in `src/reminders/reminder-error-code.ts`: `twilio:<code>`, `email:<brevo event>`, `send:invalid`, `send:failed`, `delivery:failed`, `delivery:timeout`, `send:not-enqueued`. Every write of `FAILED` sets one. The Portal words the code (`useReminderError`, `ReminderErrors`) and shows `error` only for rows from before codes, so `error` holds no user-facing text.

## Email

- Emails are written as plain text; `renderEmailHtml` (`src/brevo/email-layout.ts`) derives the HTML: blank lines split paragraphs; two or more `Label: value` lines (label up to 30 letters, spaces and apostrophes; French `Label : value` through the catalog's `email.detail`) become a details box; a URL on its own line becomes a button.
- Every email has its own subject: `subject`, or a first `Asunto:`/`Subject:`/`Objet :` line (only the Server's reminder templates and bodies stored before the Portal sent `subject` carry one; the Portal's `buildMessage` returns the subject apart). The catalog's `email.defaultSubject` is a last resort.
- Every email passes its `language` (`<html lang>`, button labels, footer). Patient emails pass `providerName`, which heads the card, set from the account (`renderPatientNotice`, `sendNow`, both reminder workers), never from a request; emails to the professional leave it out.
- The header logo is `Portal/public/email/logo.png`, loaded from `PORTAL_URL`; sent emails point at that path, so it stays where it is.
