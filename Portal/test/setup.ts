import "@testing-library/jest-dom/vitest";
import { afterAll } from "vitest";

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
