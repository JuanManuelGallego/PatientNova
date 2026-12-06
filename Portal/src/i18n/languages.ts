/** Mirrors `Server/src/i18n/languages.ts`. */
export const LANGUAGES = [ "es", "en", "fr" ] as const;

export type Language = (typeof LANGUAGES)[ number ];

export const DEFAULT_LANGUAGE: Language = "es";

export const isLanguage = (value: unknown): value is Language => LANGUAGES.includes(value as Language);

/** Languages the Portal has a `messages/<language>.json` for; a page is never shown in another one. */
export const UI_LANGUAGES: readonly Language[] = [ "es" ];

/** Written by the language switcher and by the provider's saved language; read before `Accept-Language`. */
export const LOCALE_COOKIE = "NEXT_LOCALE";

/** BCP 47 locale each language formats dates, times and numbers with. */
export const FORMAT_LOCALE: Record<Language, string> = { es: "es-CO", en: "en-US", fr: "fr-CA" };

/** How each language types a date in a box: dayjs format and the hint shown under it. */
export const DATE_INPUT: Record<Language, { format: string; hint: string }> = {
    es: { format: "DD/MM/YYYY", hint: "dd/mm/aaaa" },
    en: { format: "MM/DD/YYYY", hint: "mm/dd/yyyy" },
    fr: { format: "DD/MM/YYYY", hint: "jj/mm/aaaa" },
};
