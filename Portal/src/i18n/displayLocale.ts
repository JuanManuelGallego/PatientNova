import { DEFAULT_LANGUAGE, FORMAT_LOCALE } from "./languages";

let current = FORMAT_LOCALE[ DEFAULT_LANGUAGE ];

/**
 * The locale formatters default to: the page's language once `LanguageProvider` sets it, Spanish before (unit
 * tests). Like the display timezone, it is module state so plain helpers need no locale argument.
 */
export function displayLocale(): string {
    return current;
}

export function setDisplayLocale(locale: string): void {
    current = locale;
}
