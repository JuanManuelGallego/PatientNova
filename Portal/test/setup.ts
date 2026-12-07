import "@testing-library/jest-dom/vitest";
import { afterAll, vi } from "vitest";

// Components read their text through `useTranslations`; tests render them in Spanish without a provider.
vi.mock("next-intl", async (importOriginal) => {
    const actual = await importOriginal<typeof import("next-intl")>();
    const { default: messages } = await import("../messages/es.json");
    // One translator per namespace, stable across renders as next-intl's own is, so hook dependencies on it hold.
    const translators = new Map<string | undefined, unknown>();
    const translator = (namespace?: string) => {
        if (!translators.has(namespace)) translators.set(namespace, actual.createTranslator({ locale: "es", messages, namespace } as never));
        return translators.get(namespace);
    };
    return {
        ...actual,
        useTranslations: translator,
        useMessages: () => messages,
        useLocale: () => "es",
    };
});

// Server pages and metadata read the request's language; tests render them in Spanish unless they pass a locale.
vi.mock("next-intl/server", async () => {
    const { createTranslator } = await import("next-intl");
    const byLanguage = {
        es: (await import("../messages/es.json")).default,
        en: (await import("../messages/en.json")).default,
        fr: (await import("../messages/fr.json")).default,
    };
    return {
        getLocale: async () => "es",
        setRequestLocale: () => undefined,
        getTranslations: async (options?: string | { locale?: keyof typeof byLanguage; namespace?: string }) => {
            const { locale = "es", namespace } = typeof options === "string" ? { namespace: options } : options ?? {};
            return createTranslator({ locale, messages: byLanguage[ locale ], namespace } as never);
        },
    };
});

// The API clients word errors through the translator the language provider registers.
const { createTranslator } = await import("next-intl");
const { setApiErrorTranslator } = await import("@/src/api/base/errorMessages");
const { default: esMessages } = await import("../messages/es.json");
const apiErrors = createTranslator({ locale: "es", messages: esMessages, namespace: "ApiErrors" });
setApiErrorTranslator((key, params) => (apiErrors.has(key as never) ? apiErrors(key as never, params as never) : null));

// Closing a dialog defers its history cleanup by a timer, which must fire while the file still has a `window`.
afterAll(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

// jsdom has no matchMedia. No query matches, so tests render the phone layout unless they stub a wider one.
if (typeof window !== "undefined") {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches: false,
            media: query,
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
        }),
    });
}
