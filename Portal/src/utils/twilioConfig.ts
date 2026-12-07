import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { useLanguage } from "@/src/i18n/LanguageProvider";
import type { Language } from "@/src/i18n/languages";
import { TEMPLATE_TEXTS, type TemplateKey } from "@/src/i18n/templateTexts";

export type TemplateVariableAutoFill =
  | "patientName"
  | "doctorName"
  | "bankName"
  | "accountNumber"
  | "accountHolder"
  | "nationalId"
  | "bankingKey"
  | "appointmentDate"
  | "appointmentTime"
  | "meetingUrl"
  | "locationAddress"
  | "locationInstructions"
  | "price"
  | "consentDocumentId";

export type TemplateVariable = {
  key: string;
  label: string;
  autoFill?: TemplateVariableAutoFill;
};

export type TwilioTemplate = {
  label: string;
  contentSid: string;
  template: string;
  variables: TemplateVariable[];
  canBulkSend: boolean;
  /** Email/SMS text when it differs from the WhatsApp template; `{{9}}` is the consent document URL. */
  textTemplate?: string;
  /** For templates whose text has no subject line of its own. */
  emailSubject?: string;
};

export type { TemplateKey };

interface TemplateBase {
  /** Approved WhatsApp Content SID per language; mirrors `BULK_TEMPLATE_CONFIG` on the Server. */
  contentSid: Record<Language, string>;
  variables: { key: string; autoFill: TemplateVariableAutoFill }[];
  canBulkSend: boolean;
}

const v = (key: string, autoFill: TemplateVariableAutoFill) => ({ key, autoFill });

const TEMPLATE_BASE: Record<TemplateKey, TemplateBase> = {
  PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_PRESENTIAL: {
    contentSid: { es: "HX22846eed9e38b750cdc0472e60416b10", en: "HX21e4ed4fdd6fe3d924bb151ee1a890a6", fr: "HXd5aa0d978f4bff0b2885256d038a5fd3" },
    variables: [
      v("1", "patientName"), v("2", "doctorName"), v("3", "appointmentDate"), v("4", "appointmentTime"),
      v("5", "locationAddress"), v("6", "locationInstructions"),
    ],
    canBulkSend: false,
  },
  PATIENT_APPOINTMENT_REMINDER_CONFIRMATION_VIRTUAL: {
    contentSid: { es: "HX4a988ec65d4afaec679c99b3ac218517", en: "HX21c5571fa9208141d0ae38da130ccc3f", fr: "HXce1eaae9ec370785efa0bab4d51b0b84" },
    variables: [ v("1", "patientName"), v("2", "doctorName"), v("3", "appointmentDate"), v("4", "appointmentTime"), v("5", "meetingUrl") ],
    canBulkSend: false,
  },
  PATIENT_WELCOME_MESSAGE: {
    contentSid: { es: "HX5e1bff9b1e1afccb0602456fca397773", en: "HX9bd6ced9f8593c05685f745d7b301b32", fr: "HX7fbf45a6671f7a00b21903690e007a74" },
    variables: [
      v("1", "patientName"), v("2", "doctorName"), v("3", "bankName"), v("4", "accountNumber"), v("5", "accountHolder"),
      v("6", "nationalId"), v("7", "bankingKey"), v("8", "consentDocumentId"),
    ],
    canBulkSend: false,
  },
  PATIENT_CONSENT_DOCUMENT: {
    contentSid: { es: "HX6950531b8abc3a822cedd8d9578e5383", en: "HX9efaf005e7f45c8d9699b6069b4a4bb4", fr: "HXe9a98db3c64fb6746f3fcb567f53e19a" },
    variables: [ v("1", "patientName"), v("2", "doctorName"), v("3", "consentDocumentId") ],
    canBulkSend: false,
  },
  PATIENT_PAYMENT_REMINDER: {
    contentSid: { es: "HX27fd3f66ca6dfef0e59c19f16d381032", en: "HXf75b9d13fb7a30c6db9deb5a0802baa4", fr: "HX29630768c1c34732e870cc9661227433" },
    variables: [
      v("1", "patientName"), v("2", "price"), v("3", "bankName"), v("4", "accountNumber"), v("5", "accountHolder"),
      v("6", "nationalId"), v("7", "bankingKey"),
    ],
    canBulkSend: false,
  },
};

export const TEMPLATE_KEYS = Object.keys(TEMPLATE_BASE) as TemplateKey[];

export const BULK_TEMPLATE_KEYS = TEMPLATE_KEYS.filter((key) => TEMPLATE_BASE[ key ].canBulkSend);

type TemplatesTranslator = ReturnType<typeof useTranslations<"Templates">>;

/** The templates in a language: text from `TEMPLATE_TEXTS`, names from the `Templates` messages. */
export function twilioTemplates(language: Language, t: TemplatesTranslator): Record<string, TwilioTemplate> {
  return Object.fromEntries(TEMPLATE_KEYS.map((key) => {
    const base = TEMPLATE_BASE[ key ];
    return [ key, {
      ...TEMPLATE_TEXTS[ language ][ key ],
      label: t(`labels.${key}`),
      contentSid: base.contentSid[ language ],
      variables: base.variables.map((variable) => ({ ...variable, label: t(`variables.${variable.autoFill}`) })),
      canBulkSend: base.canBulkSend,
    } satisfies TwilioTemplate ];
  }));
}

/** The templates in the page's language, which is the provider's: their patients' messages use it too. */
export function useTwilioTemplates(): Record<string, TwilioTemplate> {
  const language = useLanguage();
  const t = useTranslations("Templates");
  return useMemo(() => twilioTemplates(language, t), [ language, t ]);
}

/** The template a stored reminder was sent with, whatever language it was sent in. */
export function templateKeyOfSid(contentSid: string | null | undefined): TemplateKey | undefined {
  if (!contentSid) return undefined;
  return TEMPLATE_KEYS.find((key) => Object.values(TEMPLATE_BASE[ key ].contentSid).includes(contentSid));
}

