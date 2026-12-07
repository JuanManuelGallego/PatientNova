import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PortalAppointmentsPage } from "@/src/components/PublicBooking/PortalAppointmentsPage";
import { fetchPublicProvider } from "@/src/utils/seo/publicProviders";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
    const provider = await fetchPublicProvider((await params).slug.toLowerCase());
    const t = await getTranslations({ locale: provider?.language ?? await getLocale(), namespace: "PublicBooking.metadata" });
    return { title: t("appointments"), robots: { index: false, follow: false } };
}

export default async function AppointmentsPage({ params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    return <PortalAppointmentsPage slug={slug} />;
}
