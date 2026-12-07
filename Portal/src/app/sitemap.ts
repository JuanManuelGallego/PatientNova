import type { MetadataRoute } from "next";
import { INDEXABLE_PATHS, SITE_URL } from "@/src/config/site";
import { LANGUAGES } from "@/src/i18n/languages";
import { localizedUrl } from "@/src/utils/seo/pageMetadata";
import { fetchIndexableProviderSlugs } from "@/src/utils/seo/publicProviders";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const providers = await fetchIndexableProviderSlugs();
    return [
        ...INDEXABLE_PATHS.flatMap((path) => {
            const languages = Object.fromEntries(LANGUAGES.map((l) => [ l, `${SITE_URL}${localizedUrl(path, l)}` ]));
            return LANGUAGES.map((l) => ({ url: languages[ l ]!, alternates: { languages } }));
        }),
        ...providers.map((slug) => ({ url: `${SITE_URL}/book/${slug}` })),
    ];
}
