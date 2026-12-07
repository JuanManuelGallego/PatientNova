import type { ComponentProps } from "react";
import NextLink from "next/link";
import { useLocale } from "next-intl";
import { DEFAULT_LANGUAGE, LANGUAGES, type Language } from "./languages";
import { routing, type LocalizedPath } from "./routing";

/** The URL of a localized page in one language: `/recordatorios`, `/en/reminders`, `/fr/rappels`. */
export function localizedPath(href: LocalizedPath, language: Language): string {
    const entry: string | Record<Language, string> = routing.pathnames[ href ];
    const path = typeof entry === "string" ? entry : entry[ language ];
    if (language === DEFAULT_LANGUAGE) return path;
    return path === "/" ? `/${language}` : `/${language}${path}`;
}

/** The page a request path shows, and in which language; null for any other path. */
export function parseLocalizedPath(pathname: string): { href: LocalizedPath; language: Language } | null {
    for (const language of LANGUAGES) {
        for (const href of Object.keys(routing.pathnames) as LocalizedPath[]) {
            if (localizedPath(href, language) === pathname) return { href, language };
        }
    }
    return null;
}

/** A link to a localized page, in the current page's language unless `language` says otherwise. */
export function Link({ href, language, ...rest }: Omit<ComponentProps<typeof NextLink>, "href"> & { href: LocalizedPath; language?: Language }) {
    const current = useLocale() as Language;
    return <NextLink href={localizedPath(href, language ?? current)} {...rest} />;
}
