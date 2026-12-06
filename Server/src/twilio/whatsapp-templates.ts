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
    tomorrowAppointmentsReminderSid: 'HXf87cde7df04800f684b340d303ea444a',
    tomorrowAppointmentsByCount: {
      2: 'HX67d2d3c5720e1a7f669610466e419b40',
      3: 'HX7978a6cb2d58001e2f05936063e955b3',
      4: 'HXb1b3694babb4f37fd0f7a9887fffe66e',
      5: 'HXe1ab9b8e14a605a229f532e1157f0945',
      6: 'HX83b63ce4082406398dcb7875f02fc170',
    },
    reminderFailedSid: 'HX6a23a9684aa607dc7edc8f10f6160cda',
    appointmentStatusUpdateSid: 'HX4032f1dff820dd8f93dd76b987c46863',
    portalBookingSid: 'HXba189549311fefcf4e43b4f247f2e208',
    portalCancelSid: 'HXcc74f8f56652761d6799ec394ae73551',
    portalRescheduleSid: 'HXc79a9f25c7afde79550d5d2990f4a1d9',
    portalRequestSid: 'HX6e41abf01a07b807cefdf724bc390ae3',
    portalRequestNudgeSid: 'HXf98bae15d4b02511f192948ad4b0596c',

    appointmentMeetingLinkSid: 'HX7ad708525cba3a27aceba67e7e5c0be7',
    patientWelcomeSid: 'HX9bd6ced9f8593c05685f745d7b301b32',
    patientPortal: {
      confirmationSid: 'HXad9e700248b88edb6bae965da6436cdc',
      cancelSid: 'HXb856809c7b80587bb65e435d368bc65c',
      rescheduleSid: 'HXbff42e670bd66e278352c2c9a325de02',
      requestRejectedSid: 'HX2cb9876ea1d6325877c0c5492c2d454b',
      requestExpiredSid: 'HX5f3115014d0108850e8f503290862818',
      confirmLinkSid: 'HXc7f0d841f1d7f98f71aec704ca39f698',
      unconfirmedExpiredSid: 'HX80415708aa7a89e6ae509d4196ed43f7',
    },
  },
  fr: {
    tomorrowAppointmentsReminderSid: 'HX5727edbbbd80c6a3ca56dfc7eae04071',
    tomorrowAppointmentsByCount: {
      2: 'HX75ff7183b8ee774718674742504e923c',
      3: 'HX855696ca74e3c1fa45c37b8b19972ec8',
      4: 'HX64ea3f182a8bab8bbb883f2c8430b9e3',
      5: 'HX25186631b51f5c03cedb79af4f1854c0',
      6: 'HXc91c5088ce51e1f8cf30b487ef081e73',
    },
    reminderFailedSid: 'HX7733b0497010dbce92733b2293736491',
    appointmentStatusUpdateSid: 'HXbb10bef22fbbb63fc76af05bf6bb4320',
    portalBookingSid: 'HX29d735302da8505f090a57a8920f1e7d',
    portalCancelSid: 'HX879e2702988b5384e4c385729145ac4d',
    portalRescheduleSid: 'HX4a85530677e35242d3f8d8a755da34c5',
    portalRequestSid: 'HXf20e37a0f360a50bd393afbcbae9de07',
    portalRequestNudgeSid: 'HX36ef4ec554426d7c2781dda022091001',

    appointmentMeetingLinkSid: 'HXe7d1991e2ae47a933ca8e773f69bf50e',
    patientWelcomeSid: 'HX7fbf45a6671f7a00b21903690e007a74',
    patientPortal: {
      confirmationSid: 'HXd9f2e767c430cb7824125ee30ad35367',
      cancelSid: 'HX7e330bb861bab6371d9848e14a50d4a3',
      rescheduleSid: 'HXd8526d1d94e2e859f523c7cd03e65d97',
      requestRejectedSid: 'HXa5c62ac9faf2d9e84ca40a8e054f34e1',
      requestExpiredSid: 'HX32d9258ff73b538d83eedae0daee2d88',
      confirmLinkSid: 'HX7987b393f148eedde959cf89c39d686b',
      unconfirmedExpiredSid: 'HXbc0be45f5b339d0355e4cfc42c6ef9aa',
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
