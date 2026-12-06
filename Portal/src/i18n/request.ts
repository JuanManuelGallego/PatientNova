import { getRequestConfig } from "next-intl/server";
import { isLanguage, UI_LANGUAGES } from "./languages";
import { requestLanguage } from "./requestLanguage";

export default getRequestConfig(async ({ requestLocale }) => {
    const segment = await requestLocale;
    const locale = isLanguage(segment) && UI_LANGUAGES.includes(segment) ? segment : await requestLanguage();
    return {
        locale,
        messages: (await import(`../../messages/${locale}.json`)).default,
    };
});
