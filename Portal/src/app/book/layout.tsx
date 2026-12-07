import { Newsreader } from "next/font/google";
import styles from "@/src/components/PublicBooking/PublicChrome.module.css";

/* Only the provider's name uses it, so a person reads differently from the interface. */
const providerFont = Newsreader({
    subsets: [ "latin" ],
    weight: "variable",
    axes: [ "opsz" ],
    style: [ "normal" ],
    display: "swap",
    variable: "--font-provider",
});

/** Booking pages speak the provider's language: `[slug]` and `confirmar` each mount a `BookingFrame`. */
export default function BookLayout({ children }: { children: React.ReactNode }) {
    return <div data-theme="light" className={`${styles.frame} ${providerFont.variable}`}>{children}</div>;
}
