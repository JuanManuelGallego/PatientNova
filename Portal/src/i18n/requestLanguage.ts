import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, UI_LANGUAGES, type Language } from "./languages";
import { negotiateLanguage } from "./negotiate";

/** The language of a page without a language in its URL. */
export async function requestLanguage(): Promise<Language> {
    // Reading the request makes every page dynamic, so it waits until there is more than one language to pick.
    if (UI_LANGUAGES.length === 1) return UI_LANGUAGES[ 0 ]!;
    const [ jar, list ] = await Promise.all([ cookies(), headers() ]);
    return negotiateLanguage(UI_LANGUAGES, {
        cookie: jar.get(LOCALE_COOKIE)?.value,
        acceptLanguage: list.get("accept-language"),
    });
}
