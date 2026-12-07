import type { Metadata } from "next";
import { localizedPath } from "@/src/i18n/navigation";
import { DEFAULT_LANGUAGE, FORMAT_LOCALE, LANGUAGES, type Language } from "@/src/i18n/languages";
import type { LocalizedPath } from "@/src/i18n/routing";

const ogLocale = (language: Language) => FORMAT_LOCALE[ language ].replace("-", "_");

/** The URL of a localized page in one language, e.g. `/recordatorios` or `/en/reminders`. */
export const localizedUrl = (path: LocalizedPath, language: Language) => localizedPath(path, language);

/** The preview image in one language: the root one is Spanish, `[locale]/opengraph-image` serves the others. */
const ogImage = (language: Language) => (language === DEFAULT_LANGUAGE ? "/opengraph-image" : `/${language}/opengraph-image`);

/** Canonical, the same page in every language (hreflang) and the preview card in its language. */
export function pageMetadata({ language, path, title, description }: {
    language: Language;
    path: LocalizedPath;
    title: string;
    description: string;
}): Metadata {
    const url = localizedUrl(path, language);
    return {
        title,
        description,
        alternates: {
            canonical: url,
            languages: {
                ...Object.fromEntries(LANGUAGES.map((l) => [ l, localizedUrl(path, l) ])),
                "x-default": localizedUrl(path, DEFAULT_LANGUAGE),
            },
        },
        openGraph: {
            type: "website",
            url,
            siteName: "Patient Nova",
            title,
            description,
            locale: ogLocale(language),
            alternateLocale: LANGUAGES.filter((l) => l !== language).map(ogLocale),
            images: [ { url: ogImage(language), width: 1200, height: 630, alt: "Patient Nova" } ],
        },
    };
}
