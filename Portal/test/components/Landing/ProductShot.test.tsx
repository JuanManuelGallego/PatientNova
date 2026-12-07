import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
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

const { ProductShot } = await import("@/src/components/Landing/ProductShot");

describe("ProductShot", () => {
  it.each(LANGUAGES)("shows the capture taken in %s", (lang) => {
    language.value = lang;
    render(<ProductShot name="medicalRecord" />);
    expect(decodeURIComponent(screen.getByRole("img").getAttribute("src")!)).toContain(`screenshots/${lang}/medical-record`);
  });
});
