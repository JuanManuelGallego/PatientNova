"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { setApiErrorTranslator } from "@/src/api/base/errorMessages";
import { setDisplayLocale } from "./displayLocale";
import { TimeFormatProvider } from "@/src/components/Pickers/TimeFormat";
import type { TimeFormat } from "@/src/components/Pickers/timeRules";
import { DATE_INPUT, DEFAULT_LANGUAGE, FORMAT_LOCALE, type Language } from "./languages";

const LanguageContext = createContext<Language>(DEFAULT_LANGUAGE);

const TIME_FORMAT: Record<Language, TimeFormat> = { es: "24h", en: "12h", fr: "24h" };

/** Outside it (unit tests) components format in Spanish. */
export function LanguageProvider({ language, children }: { language: Language; children: ReactNode }) {
    const apiErrors = useTranslations("ApiErrors");
    // Registered while rendering, so children's first requests already word their errors in this language.
    setDisplayLocale(FORMAT_LOCALE[ language ]);
    setApiErrorTranslator((key, params) => (apiErrors.has(key as never) ? apiErrors(key as never, params as never) : null));
    return (
        <LanguageContext.Provider value={language}>
            <TimeFormatProvider format={TIME_FORMAT[ language ]}>{children}</TimeFormatProvider>
        </LanguageContext.Provider>
    );
}

export function useLanguage(): Language {
    return useContext(LanguageContext);
}

/** The BCP 47 locale components pass to `Intl` and the TimeUtils helpers. */
export function useFormatLocale(): string {
    return FORMAT_LOCALE[ useLanguage() ];
}

export function useDateInput(): { format: string; hint: string } {
    return DATE_INPUT[ useLanguage() ];
}
