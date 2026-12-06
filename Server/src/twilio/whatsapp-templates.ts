import type { Language } from '../i18n/languages.js';

// WhatsApp Content Template SIDs (approved in Twilio/Meta), one set per language. They are not secrets and are
// the same in every environment, so they live here rather than in env vars. Bulk-sendable templates are in
// bulk-template-config.ts. A language ships only once Meta has approved all of its templates: until then its
// entries are `PENDING_*` placeholders, which `whatsapp-templates.test.ts` refuses.
export interface WhatsAppTemplates {
  tomorrowAppointmentsReminderSid: string;
  /** Daily provider reminder by number of appointments tomorrow; other counts use the generic template. */
  tomorrowAppointmentsByCount: Record<2 | 3 | 4 | 5 | 6, string>;
  reminderFailedSid: string;
  appointmentStatusUpdateSid: string;
  portalBookingSid: string;
  portalCancelSid: string;
  portalRescheduleSid: string;
  portalRequestSid: string;
  portalRequestNudgeSid: string;
  appointmentMeetingLinkSid: string;
  patientWelcomeSid: string;
  patientPortal: {
    confirmationSid: string;
    cancelSid: string;
    rescheduleSid: string;
    requestRejectedSid: string;
    requestExpiredSid: string;
    confirmLinkSid: string;
    unconfirmedExpiredSid: string;
  };
}

export const WHATSAPP_TEMPLATES: Record<Language, WhatsAppTemplates> = {
  es: {
    // Provider templates
    tomorrowAppointmentsReminderSid: 'HX29e5329d91b9450df77de4abd484c5eb',
    tomorrowAppointmentsByCount: {
      2: 'HX01abebd06861cc3205c1b8f29f75b26f',
      3: 'HXc2393a08cb77f7e3e03289d9ce9d256c',
      4: 'HX9fd718251c9114776192e3f82f6cf365',
      5: 'HXc5dbaa16dbf6e15fa4dd9ce44658b483',
      6: 'HX211fa8ab08de917b43ca3198f9130d3c',
    },
    reminderFailedSid: 'HX4400ab81d1ab58625eedb7169734d721',
    appointmentStatusUpdateSid: 'HX3c8c70461db0d65c58bdba1802ef245f',
    portalBookingSid: 'HXc6dda0f9838f913f70025eb95d414f76',
    portalCancelSid: 'HX63ea27cc465e256446fb92a03858560a',
    portalRescheduleSid: 'HXee0cd9ac5f092fb186d6cef6f963bf34',
    portalRequestSid: 'HXd747d192904d39ca6784952bc34b991d',
    portalRequestNudgeSid: 'HX53d59803ad047e33db7d0627b3be9c60',

    // Patient templates
    appointmentMeetingLinkSid: 'HX1320fb500fa5374b2fca01ac25c0b616',
    patientWelcomeSid: 'HX5e1bff9b1e1afccb0602456fca397773',
    patientPortal: {
      confirmationSid: 'HXd6d6860c676d13275fe60f1f41a21715',
      cancelSid: 'HX3b33a0d9e3b33971bcf6f6b9204a1b3d',
      rescheduleSid: 'HX91da4836b7d6c64c51ca7254e81d9896',
      requestRejectedSid: 'HXb11cebece834846054c6183becb57543',
      requestExpiredSid: 'HXe009bcf96719dec6121b761ae3637e15',
      confirmLinkSid: 'HX5d7ad875d894142f136f1f1d0d08b516',
      unconfirmedExpiredSid: 'HXb0388ee5183bd16a9d6deefb52c7b85b',
    },
  },
  en: {
    tomorrowAppointmentsReminderSid: 'PENDING_en_tomorrowAppointmentsReminder',
    tomorrowAppointmentsByCount: {
      2: 'PENDING_en_tomorrowAppointmentsReminder2',
      3: 'PENDING_en_tomorrowAppointmentsReminder3',
      4: 'PENDING_en_tomorrowAppointmentsReminder4',
      5: 'PENDING_en_tomorrowAppointmentsReminder5',
      6: 'PENDING_en_tomorrowAppointmentsReminder6',
    },
    reminderFailedSid: 'PENDING_en_reminderFailed',
    appointmentStatusUpdateSid: 'PENDING_en_appointmentStatusUpdate',
    portalBookingSid: 'PENDING_en_portalBooking',
    portalCancelSid: 'PENDING_en_portalCancel',
    portalRescheduleSid: 'PENDING_en_portalReschedule',
    portalRequestSid: 'PENDING_en_portalRequest',
    portalRequestNudgeSid: 'PENDING_en_portalRequestNudge',

    appointmentMeetingLinkSid: 'PENDING_en_appointmentMeetingLink',
    patientWelcomeSid: 'PENDING_en_patientWelcome',
    patientPortal: {
      confirmationSid: 'PENDING_en_patientPortalConfirmation',
      cancelSid: 'PENDING_en_patientPortalCancel',
      rescheduleSid: 'PENDING_en_patientPortalReschedule',
      requestRejectedSid: 'PENDING_en_patientPortalRequestRejected',
      requestExpiredSid: 'PENDING_en_patientPortalRequestExpired',
      confirmLinkSid: 'PENDING_en_patientPortalConfirmLink',
      unconfirmedExpiredSid: 'PENDING_en_patientPortalUnconfirmedExpired',
    },
  },
  fr: {
    tomorrowAppointmentsReminderSid: 'PENDING_fr_tomorrowAppointmentsReminder',
    tomorrowAppointmentsByCount: {
      2: 'PENDING_fr_tomorrowAppointmentsReminder2',
      3: 'PENDING_fr_tomorrowAppointmentsReminder3',
      4: 'PENDING_fr_tomorrowAppointmentsReminder4',
      5: 'PENDING_fr_tomorrowAppointmentsReminder5',
      6: 'PENDING_fr_tomorrowAppointmentsReminder6',
    },
    reminderFailedSid: 'PENDING_fr_reminderFailed',
    appointmentStatusUpdateSid: 'PENDING_fr_appointmentStatusUpdate',
    portalBookingSid: 'PENDING_fr_portalBooking',
    portalCancelSid: 'PENDING_fr_portalCancel',
    portalRescheduleSid: 'PENDING_fr_portalReschedule',
    portalRequestSid: 'PENDING_fr_portalRequest',
    portalRequestNudgeSid: 'PENDING_fr_portalRequestNudge',

    appointmentMeetingLinkSid: 'PENDING_fr_appointmentMeetingLink',
    patientWelcomeSid: 'PENDING_fr_patientWelcome',
    patientPortal: {
      confirmationSid: 'PENDING_fr_patientPortalConfirmation',
      cancelSid: 'PENDING_fr_patientPortalCancel',
      rescheduleSid: 'PENDING_fr_patientPortalReschedule',
      requestRejectedSid: 'PENDING_fr_patientPortalRequestRejected',
      requestExpiredSid: 'PENDING_fr_patientPortalRequestExpired',
      confirmLinkSid: 'PENDING_fr_patientPortalConfirmLink',
      unconfirmedExpiredSid: 'PENDING_fr_patientPortalUnconfirmedExpired',
    },
  },
};

export const whatsappTemplates = (lang: Language): WhatsAppTemplates => WHATSAPP_TEMPLATES[ lang ];

export function tomorrowAppointmentsSid(lang: Language, count: number): { sid: string; perAppointment: boolean } {
  const bySize = WHATSAPP_TEMPLATES[ lang ].tomorrowAppointmentsByCount[ count as 2 | 3 | 4 | 5 | 6 ];
  return bySize
    ? { sid: bySize, perAppointment: true }
    : { sid: WHATSAPP_TEMPLATES[ lang ].tomorrowAppointmentsReminderSid, perAppointment: false };
}

const APPROVED_SID = /^HX[0-9a-f]{32}$/;

function sidsOf(value: unknown): string[] {
  return typeof value === 'string' ? [ value ] : Object.values(value as object).flatMap(sidsOf);
}

/** Every WhatsApp template of the language has an approved SID (no `PENDING_*` placeholder left). */
export function whatsappTemplatesApproved(lang: Language, extra: string[] = []): boolean {
  return [ ...sidsOf(WHATSAPP_TEMPLATES[ lang ]), ...extra ].every((sid) => APPROVED_SID.test(sid));
}
