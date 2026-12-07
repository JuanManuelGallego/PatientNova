"use client";

import { useTranslations } from "next-intl";
import { localizedPath, parseLocalizedPath } from "@/src/i18n/navigation";
import { useLanguage } from "@/src/i18n/LanguageProvider";
import { LANGUAGE_NAMES, UI_LANGUAGES, type Language } from "@/src/i18n/languages";
import { writeLocaleCookie } from "@/src/i18n/localeCookie";

function LanguageButtons({ onPick, testId }: { onPick: (language: Language) => void; testId: string }) {
    const t = useTranslations("Language");
    const current = useLanguage();
    if (UI_LANGUAGES.length < 2) return null;
    return (
        <nav className="language-switcher" aria-label={t("label")} data-testid={testId}>
            {UI_LANGUAGES.map((language) => (
                <button
                    key={language}
                    type="button"
                    lang={language}
                    className="language-switcher__option"
                    aria-current={language === current ? "true" : undefined}
                    onClick={() => {
                        if (language === current) return;
                        writeLocaleCookie(language);
                        onPick(language);
                    }}
                    data-testid={`${testId}-${language}`}
                >
                    {LANGUAGE_NAMES[ language ]}
                </button>
            ))}
        </nav>
    );
}

/** For pages with the language in their URL: opens this same page in the other language. */
export function LocalizedLanguageSwitcher({ testId = "language-switcher" }: { testId?: string }) {
    return (
        <LanguageButtons
            testId={testId}
            onPick={(language) => {
                const page = parseLocalizedPath(window.location.pathname)?.href ?? "/";
                // A full load: the root layout, which holds the page's language, is not rendered again on a client navigation.
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                window.location.assign(`${localizedPath(page, language)}${window.location.hash}`);
            }}
        />
    );
}

/** For pages without a language in their URL (login, booking): the cookie carries the choice, so the page loads again. */
export function CookieLanguageSwitcher({ testId = "language-switcher" }: { testId?: string }) {
    return <LanguageButtons testId={testId} onPick={() => window.location.reload()} />;
}
