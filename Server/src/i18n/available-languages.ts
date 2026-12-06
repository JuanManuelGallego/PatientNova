import { BULK_TEMPLATE_CONFIG } from '../twilio/bulk-template-config.js';
import { whatsappTemplatesApproved } from '../twilio/whatsapp-templates.js';
import { LANGUAGES, type Language } from './languages.js';

/**
 * The languages a provider can pick: those whose WhatsApp templates Meta has approved. A language whose SIDs are
 * still placeholders stays unselectable, so no message is ever sent with one.
 */
export const AVAILABLE_LANGUAGES: readonly Language[] = LANGUAGES.filter((lang) =>
  whatsappTemplatesApproved(lang, Object.values(BULK_TEMPLATE_CONFIG).map((config) => config.contentSid[ lang ])));

export const isAvailableLanguage = (lang: Language): boolean => AVAILABLE_LANGUAGES.includes(lang);
