import { Channel } from '../../generated/prisma/enums.js';
import { config } from '../utils/config/config.js';
import { whatsappTemplates } from '../twilio/whatsapp-templates.js';
import { formatDate, formatTime, formatWhen, zoneLabel } from '../i18n/format.js';
import type { Language } from '../i18n/languages.js';
import { messages } from '../i18n/messages.js';
import {
  renderBookingConfirmationEmail,
  renderBookingRequestExpiredEmail,
  renderBookingRequestRejectedEmail,
  renderConfirmLinkEmail,
  renderUnconfirmedExpiredEmail,
  renderPortalCancellationEmail,
  renderPortalMeetingLinkEmail,
  renderPortalRescheduleEmail,
  type PlaceParams,
  type RenderedEmail,
} from '../brevo/email-templates.js';
import type { DispatchOpts } from '../scheduler/dispatch.js';
import type { PatientRoute } from './patient-route.js';

export interface ProviderContact {
  phone: string | null;
  whatsapp: string | null;
}

export const providerContactOf = (p: { publicPhone: string | null; publicWhatsapp: string | null }): ProviderContact => ({
  phone: p.publicPhone,
  whatsapp: p.publicWhatsapp,
});

export function confirmationUrl(token: string): string {
  return `${config.portal.url.replace(/\/+$/, '')}/book/confirmar/${token}`;
}

interface Timed {
  /** Until patients have a language of their own (localization phase 4), the provider's. */
  language: Language;
  providerName: string;
  at: Date;
  timezone: string;
  patientZoneUnknown?: boolean;
}

export interface PatientNoticeParams {
  confirmation: Timed & PlaceParams & { appointmentsUrl?: string; providerContact?: ProviderContact };
  cancellation: Timed & { bookingUrl: string };
  reschedule: Timed & PlaceParams & { previousAt: Date; appointmentsUrl?: string; providerContact?: ProviderContact };
  'meeting-link': Timed & { meetingUrl: string; appointmentsUrl?: string; providerContact?: ProviderContact };
  'request-rejected': Timed & { bookingUrl: string };
  'request-expired': Timed & { bookingUrl: string };
  'confirm-link': Timed & PlaceParams & { token: string; confirmUrl: string; approvalRequired: boolean; providerContact: ProviderContact };
  'unconfirmed-expired': Timed & { bookingUrl: string };
}

export type PatientNoticeKind = keyof PatientNoticeParams;

interface WhatsAppContent {
  contentSid: string;
  contentVariables: Record<string, string>;
}

interface NoticeTemplate<P> {
  email: (p: P) => RenderedEmail;
  whatsapp: (p: P) => WhatsAppContent;
  sms: (p: P) => string;
}

const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim();

const when = (p: Timed, at: Date = p.at) => formatWhen(p.language, at, p.timezone);

const emailTimes = (p: Timed) => ({
  providerName: p.providerName,
  whenLocal: p.patientZoneUnknown ? `${when(p)} (${zoneLabel(p.language, p.timezone)})` : when(p),
});

const slotVariables = (p: Timed) => ({
  '1': oneLine(p.providerName),
  '2': formatDate(p.language, p.at, p.timezone, true),
  '3': formatTime(p.language, p.at, p.timezone),
});

const sids = (p: Timed) => whatsappTemplates(p.language);
const sms = (p: Timed) => messages(p.language).sms;

function placeText(p: Timed & PlaceParams): string {
  if (p.meetingUrl) return p.meetingUrl;
  const place = messages(p.language).place;
  if (p.meetingPending) return place.meetingLinkPending;
  return oneLine([ p.locationName, p.address ].filter(Boolean).join(', ')) || place.toBeConfirmed;
}

const NOTICES: { [K in PatientNoticeKind]: NoticeTemplate<PatientNoticeParams[K]> } = {
  confirmation: {
    email: (p) => renderBookingConfirmationEmail(p.language, { ...p, ...emailTimes(p) }),
    whatsapp: (p) => ({
      contentSid: sids(p).patientPortal.confirmationSid,
      contentVariables: { ...slotVariables(p), '4': placeText(p) },
    }),
    sms: (p) => sms(p).confirmation(p.providerName, when(p), placeText(p)),
  },
  cancellation: {
    email: (p) => renderPortalCancellationEmail(p.language, { ...p, ...emailTimes(p) }),
    whatsapp: (p) => ({ contentSid: sids(p).patientPortal.cancelSid, contentVariables: slotVariables(p) }),
    sms: (p) => sms(p).cancellation(p.providerName, when(p)),
  },
  reschedule: {
    email: (p) => renderPortalRescheduleEmail(p.language, { ...p, ...emailTimes(p), previousLocal: when(p, p.previousAt) }),
    whatsapp: (p) => ({
      contentSid: sids(p).patientPortal.rescheduleSid,
      contentVariables: {
        '1': oneLine(p.providerName),
        '2': when(p, p.previousAt),
        '3': formatDate(p.language, p.at, p.timezone, true),
        '4': formatTime(p.language, p.at, p.timezone),
        '5': placeText(p),
      },
    }),
    sms: (p) => sms(p).reschedule(p.providerName, when(p, p.previousAt), when(p), placeText(p)),
  },
  'meeting-link': {
    email: (p) => renderPortalMeetingLinkEmail(p.language, { ...p, ...emailTimes(p) }),
    whatsapp: (p) => ({
      contentSid: sids(p).appointmentMeetingLinkSid,
      contentVariables: { '1': oneLine(p.providerName), '2': p.meetingUrl },
    }),
    sms: (p) => sms(p).meetingLink(p.providerName, when(p), p.meetingUrl),
  },
  'request-rejected': {
    email: (p) => renderBookingRequestRejectedEmail(p.language, { ...p, ...emailTimes(p) }),
    whatsapp: (p) => ({ contentSid: sids(p).patientPortal.requestRejectedSid, contentVariables: slotVariables(p) }),
    sms: (p) => sms(p).requestRejected(p.providerName, when(p)),
  },
  'request-expired': {
    email: (p) => renderBookingRequestExpiredEmail(p.language, { ...p, ...emailTimes(p) }),
    whatsapp: (p) => ({ contentSid: sids(p).patientPortal.requestExpiredSid, contentVariables: slotVariables(p) }),
    sms: (p) => sms(p).requestExpired(p.providerName, when(p)),
  },
  'confirm-link': {
    email: (p) => renderConfirmLinkEmail(p.language, { ...p, ...emailTimes(p) }),
    whatsapp: (p) => ({
      contentSid: sids(p).patientPortal.confirmLinkSid,
      contentVariables: { ...slotVariables(p), '4': p.token },
    }),
    sms: (p) => sms(p).confirmLink(p.providerName, when(p), p.confirmUrl, p.approvalRequired),
  },
  'unconfirmed-expired': {
    email: (p) => renderUnconfirmedExpiredEmail(p.language, { ...p, ...emailTimes(p) }),
    whatsapp: (p) => ({
      contentSid: sids(p).patientPortal.unconfirmedExpiredSid,
      contentVariables: slotVariables(p),
    }),
    sms: (p) => sms(p).unconfirmedExpired(p.providerName, when(p), p.bookingUrl),
  },
};

export function renderPatientNotice<K extends PatientNoticeKind>(kind: K, params: PatientNoticeParams[K], route: PatientRoute): DispatchOpts {
  const notice = NOTICES[kind];
  switch (route.channel) {
    case Channel.WHATSAPP:
      return { to: route.to, ...notice.whatsapp(params) };
    case Channel.SMS:
      return { to: route.to, body: notice.sms(params) };
    case Channel.EMAIL:
      return { to: route.to, providerName: params.providerName, language: params.language, ...notice.email(params) };
  }
}
