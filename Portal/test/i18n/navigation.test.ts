import { describe, expect, it } from "vitest";
import { localizedPath, parseLocalizedPath } from "@/src/i18n/navigation";
import { isLocalizedPath } from "@/src/i18n/routing";

describe("localized paths", () => {
  it("keeps Spanish unprefixed and gives English and French their own slugs", () => {
    expect(localizedPath("/recordatorios", "es")).toBe("/recordatorios");
    expect(localizedPath("/recordatorios", "en")).toBe("/en/reminders");
    expect(localizedPath("/recordatorios", "fr")).toBe("/fr/rappels");
    expect(localizedPath("/", "es")).toBe("/");
    expect(localizedPath("/", "fr")).toBe("/fr");
    expect(localizedPath("/privacy-policy", "fr")).toBe("/fr/politique-de-confidentialite");
  });

  it("reads a URL back to its page and language", () => {
    expect(parseLocalizedPath("/en/online-booking")).toEqual({ href: "/reserva-en-linea", language: "en" });
    expect(parseLocalizedPath("/fr")).toEqual({ href: "/", language: "fr" });
    expect(parseLocalizedPath("/dashboard")).toBeNull();
  });

  it("recognizes localized pages and nothing else", () => {
    for (const path of [ "/", "/recordatorios", "/en", "/en/faq", "/fr/rappels", "/patient-terms" ]) expect(isLocalizedPath(path)).toBe(true);
    for (const path of [ "/login", "/book/dra-ana", "/dashboard", "/reminders", "/google/oauth-complete" ]) expect(isLocalizedPath(path)).toBe(false);
  });
});
