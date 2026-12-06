export const LANGUAGES = [ 'es', 'en', 'fr' ] as const;

export type Language = (typeof LANGUAGES)[ number ];

export const DEFAULT_LANGUAGE: Language = 'es';

/** BCP 47 locale each language formats dates, times and numbers with. */
export const FORMAT_LOCALE: Record<Language, string> = { es: 'es-CO', en: 'en-US', fr: 'fr-CA' };

export const isLanguage = (value: unknown): value is Language => LANGUAGES.includes(value as Language);
