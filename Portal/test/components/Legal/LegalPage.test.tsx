import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LEGAL_DOCS } from "@/src/content/legal";
import { LANGUAGES } from "@/src/i18n/languages";

const language = vi.hoisted(() => ({ value: "es" }));
vi.mock("next-intl", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next-intl")>();
  const { default: messages } = await import("@/messages/es.json");
  return {
    ...actual,
    useTranslations: (namespace: string) => actual.createTranslator({ locale: "es", messages, namespace } as never),
    useLocale: () => language.value,
  };
});

const { LegalPage, legalMetadata } = await import("@/src/components/Legal/LegalPage");

describe("legal pages", () => {
  it.each(Object.keys(LEGAL_DOCS) as (keyof typeof LEGAL_DOCS)[])("%s has the same sections in every language", (doc) => {
    const ids = (l: (typeof LANGUAGES)[ number ]) => LEGAL_DOCS[ doc ][ l ].sections.map((s) => [ s.id, s.content.length ]);
    for (const l of LANGUAGES) expect(ids(l)).toEqual(ids("es"));
  });

  it("shows the Spanish text without a translation notice", () => {
    language.value = "es";
    render(<LegalPage doc="privacy" />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Política de Privacidad");
    expect(screen.queryByTestId("legal-translation-notice")).toBeNull();
  });

  it("says a translation is one, and that the Spanish version governs", () => {
    language.value = "en";
    render(<LegalPage doc="terms" />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Terms for professionals and organizations");
    expect(screen.getByTestId("legal-translation-notice")).toBeInTheDocument();
  });

  it("links each language's own URL", () => {
    const m = legalMetadata("privacy", "/privacy-policy", "fr");
    expect(m.alternates?.canonical).toBe("/fr/politique-de-confidentialite");
    expect(m.title).toBe("Politique de confidentialité | Patient Nova");
  });
});
