import { Channel, RecordSource } from '../../generated/prisma/client.ts';
import { BULK_TEMPLATE_CONFIG } from '../twilio/bulk-template-config.ts';
import { formatDate, formatTime } from '../i18n/format.ts';
import type { Language } from '../i18n/languages.ts';
import { messages } from '../i18n/messages.ts';
import { splitSubjectLine } from '../twilio/email-subject.ts';
import type { AppointmentWithRelations } from './appointment.types.ts';

const PRESENTIAL_KEY = 'PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_PRESENTIAL';
const VIRTUAL_KEY = 'PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_VIRTUAL';

export function renderAppointmentReminder(
  appointment: AppointmentWithRelations,
  doctorName: string,
  timezone: string,
  language: Language,
): { contentSid: string | null; contentVariables: Record<string, string>; body: string | null; subject: string | null } | null {
  const reminder = appointment.reminder;
  if (!reminder) return null;

  const m = messages(language);
  const date = formatDate(language, appointment.startAt, timezone);
  const time = formatTime(language, appointment.startAt, timezone);
  const isVirtual = appointment.appointmentLocation?.isVirtual ?? false;
  const variables: Record<string, string> = {
    '1': appointment.patient.name,
    '2': doctorName,
    '3': date,
    '4': time,
    '5': isVirtual
      ? appointment.meetingUrl || m.place.meetingLinkPending
      : appointment.appointmentLocation?.address || m.reminder.noAddress,
    ...(!isVirtual && {
      '6': appointment.appointmentLocation?.instructions || m.reminder.noInstructions,
    }),
  };

  if (reminder.channel === Channel.WHATSAPP) {
    return {
      contentSid: BULK_TEMPLATE_CONFIG[isVirtual ? VIRTUAL_KEY : PRESENTIAL_KEY]!.contentSid[ language ],
      contentVariables: variables,
      body: null,
      subject: null,
    };
  }

  const template = isVirtual ? m.reminder.virtual : m.reminder.presential;
  const rendered = template.replace(/\{\{(\d+)\}\}/g, (match, key: string) => variables[key] ?? match);

  if (reminder.channel === Channel.EMAIL) {
    // The "Asunto: ..." header line becomes the email subject instead of body text.
    const { subject, body } = splitSubjectLine(rendered);
    return { contentSid: null, contentVariables: variables, body, subject };
  }

  const smsBody = appointment.source === RecordSource.PORTAL
    ? m.sms.portalReminder(doctorName, date, time, variables[ '5' ]!)
    : rendered;
  return { contentSid: null, contentVariables: variables, body: smsBody, subject: null };
}
