import { BookingFrame } from "@/src/components/PublicBooking/BookingFrame";
import { fetchPublicProvider } from "@/src/utils/seo/publicProviders";

export default async function ProviderBookingLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
    const provider = await fetchPublicProvider((await params).slug.toLowerCase());
    return <BookingFrame language={provider?.language}>{children}</BookingFrame>;
}
