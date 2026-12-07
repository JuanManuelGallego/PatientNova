import { hasLocale } from "next-intl";
import { DEFAULT_LANGUAGE } from "@/src/i18n/languages";
import { routing } from "@/src/i18n/routing";
import { OG_SIZE, renderOgImage } from "@/src/utils/seo/ogImage";

export const alt = "Patient Nova";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function OpenGraphImage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return renderOgImage(hasLocale(routing.locales, locale) ? locale : DEFAULT_LANGUAGE);
}
