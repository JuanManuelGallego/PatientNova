import "@testing-library/jest-dom/vitest";
import { afterAll, vi } from "vitest";

// Components read their text through `useTranslations`; tests render them in Spanish without a provider.
vi.mock("next-intl", async (importOriginal) => {
    const actual = await importOriginal<typeof import("next-intl")>();
    const { default: messages } = await import("../messages/es.json");
    return {
        ...actual,
        useTranslations: (namespace?: string) => actual.createTranslator({ locale: "es", messages, namespace } as never),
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
