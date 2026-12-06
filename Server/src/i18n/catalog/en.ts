import type { Catalog } from './es.js';
import { auditEn, auditActorsEn } from './audit/en.js';

export const en: Catalog = {
  zoneUtc: 'UTC time',
  zonePlace: (place: string) => `${place} time`,
  zonePlaces: {
    'America/Bogota': 'Colombia',
    'America/Lima': 'Peru',
    'America/Guayaquil': 'Ecuador',
    'America/Caracas': 'Venezuela',
    'America/La_Paz': 'Bolivia',
    'America/Santiago': 'Chile',
    'America/Sao_Paulo': 'Brazil',
    'America/Argentina/Buenos_Aires': 'Argentina',
    'America/Mexico_City': 'Mexico City',
    'America/New_York': 'New York',
    'America/Chicago': 'Chicago',
    'America/Denver': 'Denver',
    'America/Los_Angeles': 'Los Angeles',
    'Europe/Madrid': 'Spain',
    'Europe/London': 'London',
  },

  place: {
    meetingLinkPending: 'We will send you the link soon',
    toBeConfirmed: 'To be confirmed',
  },

  email: {
    defaultSubject: 'Reminder',
    footer: 'Message sent through Patient Nova',
    buttons: {
      confirm: 'Confirm my appointment',
      download: 'Download document',
      appointments: 'See my appointments',
      slots: 'See available times',
      open: 'Open link',
    },
    detail: (label, value) => `${label}: ${value}`,
    hello: 'Hello,',
    labels: {
      when: 'Date and time',
      newWhen: 'New date and time',
      previousWhen: 'Previous date',
      place: 'Location',
      address: 'Address',
      meetingLink: 'Video call link',
    },
    meetingPendingLine: 'We will send you the video call link in a separate email.',
    whatsappContact: (number) => `WhatsApp ${number}`,
    contactProvider: (provider, contacts) =>
      `To cancel or change your appointment, contact ${provider} directly: ${contacts.join(' or ')}`,
    appointmentsLink: 'You can view, cancel or reschedule your appointments here:',
    anotherTime: 'If you like, you can request another time here:',
    confirmation: {
      subject: (provider) => `Appointment confirmed with ${provider}`,
      lead: (provider) => `Your appointment with ${provider} is confirmed.`,
    },
    meetingLink: {
      subject: (provider) => `Your video call link with ${provider}`,
      lead: (provider) => `The link for your virtual appointment with ${provider} is ready.`,
    },
    cancellation: {
      subject: (provider) => `Appointment cancelled with ${provider}`,
      lead: (provider, when) => `Your appointment with ${provider} on ${when} has been cancelled.`,
      bookNew: 'If you like, you can book a new appointment here:',
    },
    reschedule: {
      subject: (provider) => `Appointment rescheduled with ${provider}`,
      lead: (provider) => `Your appointment with ${provider} has been rescheduled.`,
    },
    requestRejected: {
      subject: (provider) => `Your appointment request with ${provider} was not confirmed`,
      lead: (provider, when) => `Your appointment request with ${provider} for ${when} was not confirmed.`,
    },
    requestExpired: {
      subject: (provider) => `Your appointment request with ${provider} has expired`,
      lead: (provider, when) => `Your appointment request with ${provider} for ${when} expired without being confirmed.`,
    },
    confirmLink: {
      subject: (provider, approval) =>
        approval ? `Confirm your appointment request with ${provider}` : `Confirm your appointment with ${provider}`,
      lead: (when, minutes, approval) => approval
        ? `Your appointment request for ${when} has not been sent yet. Confirm it within ${minutes} minutes with this link, or the time will be released.`
        : `Your appointment on ${when} is not confirmed yet. Confirm it within ${minutes} minutes with this link, or the time will be released.`,
      notYou: 'If you did not make this booking, please ignore this message.',
    },
    unconfirmedExpired: {
      subject: (provider) => `Your booking with ${provider} was not confirmed`,
      lead: (when) => `You did not confirm your appointment on ${when}, so the time has been released.`,
      bookAgain: 'You can book again here:',
    },
  },

  sms: {
    confirmation: (provider, when, place) => `Your appointment with ${provider} is confirmed: ${when} - Location: ${place}`,
    cancellation: (provider, when) => `Your appointment with ${provider} on ${when} has been cancelled.`,
    reschedule: (provider, previous, when, place) =>
      `Your appointment with ${provider} moved from ${previous} to ${when} - Location: ${place}`,
    meetingLink: (provider, when, url) => `Link for your appointment with ${provider} on ${when}: ${url}`,
    requestRejected: (provider, when) => `Your appointment request with ${provider} for ${when} was not confirmed.`,
    requestExpired: (provider, when) => `Your appointment request with ${provider} for ${when} expired without being confirmed.`,
    confirmLink: (provider, when, url, approval) => approval
      ? `Your appointment request with ${provider} for ${when} has not been sent yet. Confirm it within 15 minutes: ${url}`
      : `Your appointment with ${provider} on ${when} is not confirmed yet. Confirm it within 15 minutes: ${url}`,
    unconfirmedExpired: (provider, when, url) =>
      `You did not confirm your appointment with ${provider} on ${when}, so the time has been released. You can book again: ${url}`,
    portalReminder: (provider, date, time, place) =>
      `Reminder: your appointment with ${provider} is on ${date}, ${time} - Location: ${place}`,
  },

  reminder: {
    providerFallback: 'your health professional',
    noAddress: 'No address on file',
    noInstructions: 'No instructions on file',
    presential: `Subject: Appointment reminder

Hello {{1}}, we hope you are well.

This is a reminder of your upcoming in-person appointment with {{2}}:

Date: {{3}}

Time: {{4}}

Address: {{5}}

Instructions: {{6}}

Please note that payment for the session must be arranged and confirmed before it starts.

Feel free to contact us with any questions. Have a great day!`,
    virtual: `Subject: Appointment reminder

Hello {{1}}, we hope you are well.

This is a reminder of your upcoming virtual appointment with {{2}}:

Date: {{3}}

Time: {{4}}

Meeting link: {{5}}

Please note that payment for the session must be arranged and confirmed before it starts.

Feel free to contact us with any questions. Have a great day!`,
  },

  defaultPatientTypeName: 'General',

  welcome: {
    subject: 'Welcome: information for your first appointment',
    text: [
      'Hello {{1}}!',
      '',
      'Welcome to Patient Nova, the appointment reminder platform of {{2}}. Through this channel you can quickly confirm or cancel your upcoming appointments.',
      '',
      'Please remember that payment for the session is made before your appointment.',
      '',
      'Bank: {{3}}',
      'Account number: {{4}}',
      'Account holder: {{5}}',
      'ID number: {{6}}',
      'Transfer key: {{7}}',
      '',
      'Please download and complete the consent document before your first session:',
      '{{9}}',
      '',
      'Thank you!',
    ].join('\n'),
  },

  daily: {
    noLocation: 'No location on file',
    subject: (date) => `Tomorrow's appointments — ${date}`,
    text: (provider, date, lines) => [
      `Good afternoon, ${provider}:`,
      `\nHere is your appointment schedule for tomorrow, ${date}:\n`,
      lines.join('\n'),
      '\nHave a great day!',
    ].join('\n'),
  },

  failureAlert: {
    subject: (patient) => `Failed reminder — ${patient}`,
    body: (provider, patient) =>
      `Hello, ${provider}.\n\nThe reminder for patient ${patient} failed. Please check their information in the system.\n\nHave a good day`,
  },

  statusUpdate: {
    userFallback: 'User',
    confirmed: 'confirmed',
    cancelled: 'cancelled',
    subject: (status, patient) => `Appointment ${status} — ${patient}`,
    body: (provider, patient, status, date, time) =>
      `Hello, ${provider}. Patient ${patient} has ${status} their appointment scheduled for ${date} at ${time}. Have a good day`,
  },

  replies: {
    confirmed: '✅ Your appointment is confirmed! See you soon.',
    cancelledBookAgain: (provider, url) =>
      `❌ Your appointment with ${provider} has been cancelled. If you like, you can book a new one here: ${url}`,
    cancelledContact: (provider, contact) =>
      `❌ Your appointment with ${provider} has been cancelled. To book a new one, contact ${provider}: ${contact}`,
    cancelledGeneric: '❌ Your appointment has been cancelled. To book a new one, please contact your health professional.',
    notModifiable: 'This appointment can no longer be changed from here. Please contact your health professional.',
    notUnderstood: 'Sorry, I cannot process your message. Please contact your health professional.',
  },

  providerNotice: {
    hello: (provider) => `Hello, ${provider}.`,
    review: (url) => `Review it in PatientNova: ${url}`,
    booked: {
      subject: 'New appointment booked online',
      lines: (when) => [ `You have a new appointment booked online: ${when}` ],
    },
    cancelled: {
      subject: 'Appointment cancelled online',
      lines: (when) => [ `A patient cancelled their appointment on ${when} online; that time is now free in your calendar.` ],
    },
    rescheduled: {
      subject: 'Appointment rescheduled online',
      lines: (previous, when) => [ 'A patient rescheduled an appointment online.', `Before: ${previous}`, `Now: ${when}` ],
    },
    request: {
      subject: 'New online appointment request',
      lines: (when) => [ `You have a new online appointment request for ${when}`, 'Confirm or decline it before it expires.' ],
    },
    nudge: {
      subject: 'Appointment request awaiting review',
      lines: (when, release) => [
        `An online appointment request for ${when} is still awaiting review.`,
        `If you do not review it, the time will be released on ${release}`,
      ],
    },
  },

  audit: auditEn,
  auditActors: auditActorsEn,
};
