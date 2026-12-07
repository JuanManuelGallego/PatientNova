import { DEFAULT_LANGUAGE } from "@/src/i18n/languages";
import { OG_SIZE, renderOgImage } from "@/src/utils/seo/ogImage";

export const alt = "Patient Nova";
export const size = OG_SIZE;
export const contentType = "image/png";

/** Pages without a language in their URL; localized pages use `[locale]/opengraph-image`. */
export default function OpenGraphImage() {
  return renderOgImage(DEFAULT_LANGUAGE);
}
