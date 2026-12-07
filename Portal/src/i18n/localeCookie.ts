import { LOCALE_COOKIE, type Language } from "./languages";

/** Remembers the language for pages without one in their URL; the proxy also reads it before `Accept-Language`. */
export function writeLocaleCookie(language: Language): void {
    document.cookie = `${LOCALE_COOKIE}=${language}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}

export function readLocaleCookie(): string | undefined {
    return document.cookie.split("; ").find((c) => c.startsWith(`${LOCALE_COOKIE}=`))?.split("=")[ 1 ];
}
