import type { Language } from '../i18n/languages.js';

export interface BulkTemplateConfig {
  /** One approved template per language, like `WHATSAPP_TEMPLATES`. */
  contentSid: Record<Language, string>;
  canBulkSend: boolean;
}

export const BULK_TEMPLATE_CONFIG: Record<string, BulkTemplateConfig> = {
  PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_PRESENTIAL: {
    contentSid: {
      es: 'HX22846eed9e38b750cdc0472e60416b10',
      en: 'PENDING_en_appointmentReminderPresential',
      fr: 'PENDING_fr_appointmentReminderPresential',
    },
    canBulkSend: false,
  },
  PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_VIRTUAL: {
    contentSid: {
      es: 'HX4a988ec65d4afaec679c99b3ac218517',
      en: 'PENDING_en_appointmentReminderVirtual',
      fr: 'PENDING_fr_appointmentReminderVirtual',
    },
    canBulkSend: false,
  },
  PATIENT_WELCOME_MESSAGE: {
    contentSid: {
      es: 'HX5e1bff9b1e1afccb0602456fca397773',
      en: 'PENDING_en_patientWelcome',
      fr: 'PENDING_fr_patientWelcome',
    },
    canBulkSend: false,
  },
  PATIENT_CONSENT_DOCUMENT: {
    contentSid: {
      es: 'HX6950531b8abc3a822cedd8d9578e5383',
      en: 'PENDING_en_patientConsentDocument',
      fr: 'PENDING_fr_patientConsentDocument',
    },
    canBulkSend: false,
  },
  PATIENT_PAYMENT_REMINDER: {
    contentSid: {
      es: 'HX27fd3f66ca6dfef0e59c19f16d381032',
      en: 'PENDING_en_patientPaymentReminder',
      fr: 'PENDING_fr_patientPaymentReminder',
    },
    canBulkSend: false,
  },
};
