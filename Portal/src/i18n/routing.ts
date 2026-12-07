import { defineRouting } from "next-intl/routing";
import { DEFAULT_LANGUAGE, LANGUAGES, LOCALE_COOKIE } from "./languages";

/**
 * Marketing and legal pages carry their language in the URL: Spanish keeps its unprefixed paths, English and French live
 * under `/en` and `/fr` with their own slugs. Keys are the paths of the files under `src/app/[locale]`.
 */
export const routing = defineRouting({
    locales: LANGUAGES,
    defaultLocale: DEFAULT_LANGUAGE,
    localePrefix: "as-needed",
    localeCookie: { name: LOCALE_COOKIE, maxAge: 60 * 60 * 24 * 365, sameSite: "lax" },
    pathnames: {
        "/": "/",
        "/reserva-en-linea": { es: "/reserva-en-linea", en: "/online-booking", fr: "/reservation-en-ligne" },
        "/recordatorios": { es: "/recordatorios", en: "/reminders", fr: "/rappels" },
        "/historia-clinica": { es: "/historia-clinica", en: "/clinical-records", fr: "/dossier-clinique" },
        "/preguntas-frecuentes": { es: "/preguntas-frecuentes", en: "/faq", fr: "/faq" },
        "/privacy-policy": { es: "/privacy-policy", en: "/privacy-policy", fr: "/politique-de-confidentialite" },
        "/terms-of-service": { es: "/terms-of-service", en: "/terms-of-service", fr: "/conditions-utilisation" },
        "/patient-terms": { es: "/patient-terms", en: "/patient-terms", fr: "/conditions-patients" },
    },
});

export type LocalizedPath = keyof typeof routing.pathnames;

/** Whether a request path is one of the localized pages, in any language. */
export function isLocalizedPath(pathname: string): boolean {
    if (/^\/(es|en|fr)(\/|$)/.test(pathname)) return true;
    return Object.values(routing.pathnames).some((p) => (typeof p === "string" ? p : p.es) === pathname);
}
