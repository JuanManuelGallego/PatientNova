import type { Language } from "@/src/i18n/languages";
import type { LegalDoc } from "./types";
import privacyEs from "./privacy.es";
import privacyEn from "./privacy.en";
import privacyFr from "./privacy.fr";
import termsEs from "./terms.es";
import termsEn from "./terms.en";
import termsFr from "./terms.fr";
import patientTermsEs from "./patientTerms.es";
import patientTermsEn from "./patientTerms.en";
import patientTermsFr from "./patientTerms.fr";

export type { LegalDoc } from "./types";

/** The Spanish text is the one in force; the others are translations of it (see `Legal.translationNotice`). */
export const LEGAL_DOCS: Record<"privacy" | "terms" | "patientTerms", Record<Language, LegalDoc>> = {
    privacy: { es: privacyEs, en: privacyEn, fr: privacyFr },
    terms: { es: termsEs, en: termsEn, fr: termsFr },
    patientTerms: { es: patientTermsEs, en: patientTermsEn, fr: patientTermsFr },
};
