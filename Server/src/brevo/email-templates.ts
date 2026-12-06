/**
 * Patient-facing transactional mail, in the language passed first. Plain text only; the client derives the HTML
 * part. The confirmation-link email is the only one whose link carries a secret (the booking token in
 * `confirmUrl`); every other link is public.
 */
import type { Language } from '../i18n/languages.js';
import { messages } from '../i18n/messages.js';

export interface RenderedEmail {
  subject: string;
  body: string;
}

export interface PlaceParams {
  locationName?: string | null;
  address?: string | null;
  meetingUrl?: string | null;
  meetingPending?: boolean;
}

const email = (lang: Language) => messages(lang).email;

function placeLines(lang: Language, p: PlaceParams): string[] {
  const m = email(lang);
  return [
    ...(p.locationName ? [ m.detail(m.labels.place, p.locationName) ] : []),
    ...(p.address ? [ m.detail(m.labels.address, p.address) ] : []),
    ...(p.meetingUrl ? [ m.detail(m.labels.meetingLink, p.meetingUrl) ] : []),
    ...(p.meetingPending && !p.meetingUrl ? [ m.meetingPendingLine ] : []),
  ];
}

export interface EmailProviderContact {
  phone: string | null;
  whatsapp: string | null;
}

function contactBlock(lang: Language, providerName: string, contact?: EmailProviderContact): string[] {
  if (!contact) return [];
  const m = email(lang);
  const parts = [ contact.phone, contact.whatsapp ? m.whatsappContact(contact.whatsapp) : null ].filter((part): part is string => !!part);
  return parts.length ? [ '', m.contactProvider(providerName, parts) ] : [];
}

function appointmentsLines(lang: Language, appointmentsUrl?: string): string[] {
  return appointmentsUrl ? [ '', email(lang).appointmentsLink, appointmentsUrl ] : [];
}

export function renderBookingConfirmationEmail(lang: Language, params: PlaceParams & {
  providerName: string;
  whenLocal: string;
  appointmentsUrl?: string;
  providerContact?: EmailProviderContact;
}): RenderedEmail {
  const m = email(lang);
  return {
    subject: m.confirmation.subject(params.providerName),
    body: [
      m.hello,
      '',
      m.confirmation.lead(params.providerName),
      '',
      m.detail(m.labels.when, params.whenLocal),
      ...placeLines(lang, params),
      ...contactBlock(lang, params.providerName, params.providerContact),
      ...appointmentsLines(lang, params.appointmentsUrl),
    ].join('\n'),
  };
}

export function renderPortalMeetingLinkEmail(lang: Language, params: {
  providerName: string;
  whenLocal: string;
  meetingUrl: string;
  appointmentsUrl?: string;
  providerContact?: EmailProviderContact;
}): RenderedEmail {
  const m = email(lang);
  return {
    subject: m.meetingLink.subject(params.providerName),
    body: [
      m.hello,
      '',
      m.meetingLink.lead(params.providerName),
      '',
      m.detail(m.labels.when, params.whenLocal),
      m.detail(m.labels.meetingLink, params.meetingUrl),
      ...contactBlock(lang, params.providerName, params.providerContact),
      ...appointmentsLines(lang, params.appointmentsUrl),
    ].join('\n'),
  };
}

/** Patient confirmation of a cancellation made in the portal. `whenLocal` is in the patient's zone. */
export function renderPortalCancellationEmail(lang: Language, params: {
  providerName: string;
  whenLocal: string;
  bookingUrl: string;
}): RenderedEmail {
  const m = email(lang);
  return {
    subject: m.cancellation.subject(params.providerName),
    body: [
      m.hello,
      '',
      m.cancellation.lead(params.providerName, params.whenLocal),
      '',
      m.cancellation.bookNew,
      params.bookingUrl,
    ].join('\n'),
  };
}

/** Patient confirmation of a reschedule made in the portal. Both times are in the patient's zone. */
export function renderPortalRescheduleEmail(lang: Language, params: PlaceParams & {
  providerName: string;
  whenLocal: string;
  previousLocal: string;
  appointmentsUrl?: string;
  providerContact?: EmailProviderContact;
}): RenderedEmail {
  const m = email(lang);
  return {
    subject: m.reschedule.subject(params.providerName),
    body: [
      m.hello,
      '',
      m.reschedule.lead(params.providerName),
      '',
      m.detail(m.labels.newWhen, params.whenLocal),
      m.detail(m.labels.previousWhen, params.previousLocal),
      ...placeLines(lang, params),
      ...contactBlock(lang, params.providerName, params.providerContact),
      ...appointmentsLines(lang, params.appointmentsUrl),
    ].join('\n'),
  };
}

/** Neutral by design: the patient never learns why the provider did not confirm. */
export function renderBookingRequestRejectedEmail(lang: Language, params: {
  providerName: string;
  whenLocal: string;
  bookingUrl: string;
}): RenderedEmail {
  const m = email(lang);
  return {
    subject: m.requestRejected.subject(params.providerName),
    body: [
      m.hello,
      '',
      m.requestRejected.lead(params.providerName, params.whenLocal),
      '',
      m.anotherTime,
      params.bookingUrl,
    ].join('\n'),
  };
}

export function renderBookingRequestExpiredEmail(lang: Language, params: {
  providerName: string;
  whenLocal: string;
  bookingUrl: string;
}): RenderedEmail {
  const m = email(lang);
  return {
    subject: m.requestExpired.subject(params.providerName),
    body: [
      m.hello,
      '',
      m.requestExpired.lead(params.providerName, params.whenLocal),
      '',
      m.anotherTime,
      params.bookingUrl,
    ].join('\n'),
  };
}

export const CONFIRM_LINK_MINUTES = 15;

export function renderConfirmLinkEmail(lang: Language, params: {
  providerName: string;
  whenLocal: string;
  locationName?: string | null;
  address?: string | null;
  confirmUrl: string;
  approvalRequired: boolean;
  providerContact?: EmailProviderContact;
}): RenderedEmail {
  const m = email(lang);
  return {
    subject: m.confirmLink.subject(params.providerName, params.approvalRequired),
    body: [
      m.hello,
      '',
      m.confirmLink.lead(params.whenLocal, CONFIRM_LINK_MINUTES, params.approvalRequired),
      '',
      params.confirmUrl,
      ...(params.locationName || params.address ? [ '' ] : []),
      ...placeLines(lang, { ...(params.locationName && { locationName: params.locationName }), ...(params.address && { address: params.address }) }),
      ...contactBlock(lang, params.providerName, params.providerContact),
      '',
      m.confirmLink.notYou,
    ].join('\n'),
  };
}

export function renderUnconfirmedExpiredEmail(lang: Language, params: {
  providerName: string;
  whenLocal: string;
  bookingUrl: string;
}): RenderedEmail {
  const m = email(lang);
  return {
    subject: m.unconfirmedExpired.subject(params.providerName),
    body: [
      m.hello,
      '',
      m.unconfirmedExpired.lead(params.whenLocal),
      '',
      m.unconfirmedExpired.bookAgain,
      params.bookingUrl,
    ].join('\n'),
  };
}
