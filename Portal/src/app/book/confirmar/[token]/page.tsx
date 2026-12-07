import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BookingConfirmationPage } from "@/src/components/PublicBooking/BookingConfirmationPage";

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations("PublicBooking.metadata");
    return {
        title: t("confirm"),
        robots: { index: false, follow: false },
        referrer: "no-referrer",
    };
}

export default async function ConfirmBookingPage({ params }: { params: Promise<{ token: string }> }) {
    const { token } = await params;
    return <BookingConfirmationPage token={token} />;
}
