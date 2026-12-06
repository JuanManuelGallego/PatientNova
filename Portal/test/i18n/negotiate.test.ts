import { describe, expect, it } from "vitest";
import { negotiateLanguage } from "@/src/i18n/negotiate";

const ALL = [ "es", "en", "fr" ] as const;

describe("negotiateLanguage", () => {
    it("takes the cookie first", () => {
        expect(negotiateLanguage(ALL, { cookie: "fr", acceptLanguage: "en-US,en;q=0.9" })).toBe("fr");
    });

    it("ignores a cookie the Portal cannot show", () => {
        expect(negotiateLanguage([ "es" ], { cookie: "en", acceptLanguage: "en-US" })).toBe("es");
        expect(negotiateLanguage(ALL, { cookie: "de", acceptLanguage: "fr-CA" })).toBe("fr");
    });

    it("takes the browser's first supported language by weight", () => {
        expect(negotiateLanguage(ALL, { acceptLanguage: "de-DE,de;q=0.9,en;q=0.8,es;q=0.7" })).toBe("en");
        expect(negotiateLanguage(ALL, { acceptLanguage: "es;q=0.5, fr-CA;q=0.9" })).toBe("fr");
        expect(negotiateLanguage(ALL, { acceptLanguage: "en;q=0, es" })).toBe("es");
    });

    it("falls back to Spanish", () => {
        expect(negotiateLanguage(ALL, {})).toBe("es");
        expect(negotiateLanguage(ALL, { acceptLanguage: "de-DE,*;q=0.5" })).toBe("es");
    });
});
