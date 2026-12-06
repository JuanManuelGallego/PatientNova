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
      en: 'HX21e4ed4fdd6fe3d924bb151ee1a890a6',
      fr: 'HXd5aa0d978f4bff0b2885256d038a5fd3',
    },
    canBulkSend: false,
  },
  PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_VIRTUAL: {
    contentSid: {
      es: 'HX4a988ec65d4afaec679c99b3ac218517',
      en: 'HX21c5571fa9208141d0ae38da130ccc3f',
      fr: 'HXce1eaae9ec370785efa0bab4d51b0b84',
    },
    canBulkSend: false,
  },
  PATIENT_WELCOME_MESSAGE: {
    contentSid: {
      es: 'HX5e1bff9b1e1afccb0602456fca397773',
      en: 'HX9bd6ced9f8593c05685f745d7b301b32',
      fr: 'HX7fbf45a6671f7a00b21903690e007a74',
    },
    canBulkSend: false,
  },
  PATIENT_CONSENT_DOCUMENT: {
    contentSid: {
      es: 'HX6950531b8abc3a822cedd8d9578e5383',
      en: 'HX9efaf005e7f45c8d9699b6069b4a4bb4',
      fr: 'HXe9a98db3c64fb6746f3fcb567f53e19a',
    },
    canBulkSend: false,
  },
  PATIENT_PAYMENT_REMINDER: {
    contentSid: {
      es: 'HX27fd3f66ca6dfef0e59c19f16d381032',
      en: 'HXf75b9d13fb7a30c6db9deb5a0802baa4',
      fr: 'HX29630768c1c34732e870cc9661227433',
    },
    canBulkSend: false,
  },
};
