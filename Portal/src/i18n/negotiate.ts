import { DEFAULT_LANGUAGE, isLanguage, type Language } from "./languages";

function acceptedLanguages(header: string): string[] {
    return header
        .split(",")
        .map((entry, index) => {
            const [ tag = "", ...params ] = entry.trim().split(";");
            const q = params.map((p) => /^\s*q=([\d.]+)\s*$/.exec(p)?.[ 1 ]).find(Boolean);
            return { language: tag.split("-")[ 0 ]!.toLowerCase(), q: q === undefined ? 1 : Number(q), index };
        })
        .filter((entry) => entry.language && entry.q > 0)
        .sort((a, b) => b.q - a.q || a.index - b.index)
        .map((entry) => entry.language);
}

/** The cookie's language, else the browser's first supported one, else Spanish. */
export function negotiateLanguage(
    available: readonly Language[],
    { cookie, acceptLanguage }: { cookie?: string | undefined; acceptLanguage?: string | null | undefined },
): Language {
    if (isLanguage(cookie) && available.includes(cookie)) return cookie;
    const browser = acceptedLanguages(acceptLanguage ?? "").find((language) => isLanguage(language) && available.includes(language));
    if (browser) return browser as Language;
    return available.includes(DEFAULT_LANGUAGE) ? DEFAULT_LANGUAGE : available[ 0 ] ?? DEFAULT_LANGUAGE;
}
