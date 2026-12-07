"use client";

import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { LanguageProvider } from "@/src/i18n/LanguageProvider";
import { FORMAT_LOCALE, type Language } from "@/src/i18n/languages";
import type { BookingMessages } from "@/src/i18n/bookingMessages";

const SetLanguage = createContext<(language: Language) => void>(() => undefined);

interface ProviderLanguageProps {
    /** The provider's language when the server knew it, else the visitor's. */
    initial: Language;
    messages: Record<Language, BookingMessages>;
    children: ReactNode;
}

/**
 * Booking pages speak the provider's language. A page that learns it only in the browser (the confirmation link)
 * switches through `useProviderLanguage`, before the switch is painted.
 */
export function ProviderLanguage({ initial, messages, children }: ProviderLanguageProps) {
    const [ language, setLanguage ] = useState(initial);

    useLayoutEffect(() => {
        const root = document.documentElement;
        const before = root.lang;
        root.lang = FORMAT_LOCALE[ language ];
        return () => { root.lang = before; };
    }, [ language ]);

    return (
        <SetLanguage.Provider value={setLanguage}>
            <NextIntlClientProvider locale={language} messages={messages[ language ]}>
                <LanguageProvider language={language}>{children}</LanguageProvider>
            </NextIntlClientProvider>
        </SetLanguage.Provider>
    );
}

/** Shows the page in `language` once the provider's data says which it is. */
export function useProviderLanguage(language: Language | undefined) {
    const setLanguage = useContext(SetLanguage);
    useLayoutEffect(() => {
        if (language) setLanguage(language);
    }, [ language, setLanguage ]);
}
