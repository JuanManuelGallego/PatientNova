import { BookingFrame } from "@/src/components/PublicBooking/BookingFrame";

/** The link carries no provider: the page switches to the provider's language once the confirmation view names it. */
export default function ConfirmationLayout({ children }: { children: React.ReactNode }) {
    return <BookingFrame>{children}</BookingFrame>;
}
