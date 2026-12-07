import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PublicBookingPage } from "@/src/components/PublicBooking/PublicBookingPage";
import { API_BASE } from "@/src/config/api";
import { FORMAT_LOCALE } from "@/src/i18n/languages";
import { fetchPublicProvider } from "@/src/utils/seo/publicProviders";
import type { PublicProvider } from "@/src/types/PublicBooking";

const DESCRIPTION_MAX = 155;

type MetadataWords = Awaited<ReturnType<typeof getTranslations<"PublicBooking.metadata">>>;

function describe(p: PublicProvider, t: MetadataWords): string {
    const bio = p.bio?.replace(/\s+/g, " ").trim();
    if (bio) return bio.length > DESCRIPTION_MAX ? `${bio.slice(0, DESCRIPTION_MAX - 1).trimEnd()}…` : bio;
    const role = p.specialty ?? p.jobTitle;
    return role ? t("roleDescription", { name: p.displayName, role }) : t("description", { name: p.displayName });
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
    const slug = (await params).slug.toLowerCase();
    const provider = await fetchPublicProvider(slug);
    const t = await getTranslations({ locale: provider?.language ?? await getLocale(), namespace: "PublicBooking.metadata" });
    if (!provider?.indexable) return { title: t("book"), robots: { index: false, follow: false } };

    const role = provider.specialty ?? provider.jobTitle;
    const title = role ? t("providerRoleTitle", { name: provider.displayName, role }) : t("providerTitle", { name: provider.displayName });
    const description = describe(provider, t);
    const path = `/book/${slug}`;
    return {
        title,
        description,
        robots: { index: true, follow: true },
        alternates: { canonical: path },
        openGraph: {
            type: "profile",
            url: path,
            siteName: "Patient Nova",
            title,
            description,
            locale: FORMAT_LOCALE[ provider.language ].replace("-", "_"),
            images: provider.hasAvatar
                ? [ { url: `${API_BASE}/public/providers/${slug}/avatar`, alt: provider.displayName } ]
                : [ { url: "/opengraph-image", width: 1200, height: 630, alt: "Patient Nova" } ],
        },
    };
}

export default async function BookPage({ params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    return <PublicBookingPage slug={slug} />;
}
