import type { ReactNode } from "react";
import { getLocale } from "next-intl/server";
import { bookingMessages } from "@/src/i18n/bookingMessages";
import type { Language } from "@/src/i18n/languages";
import { PublicFooter } from "./PublicChrome";
import { ProviderLanguage } from "./ProviderLanguage";

/** A booking page and its footer, in `language` (the provider's) or, until the page learns it, the visitor's. */
export async function BookingFrame({ language, children }: { language?: Language | undefined; children: ReactNode }) {
    const initial = language ?? (await getLocale());
    return (
        <ProviderLanguage initial={initial} messages={bookingMessages()}>
            {children}
            <PublicFooter />
        </ProviderLanguage>
    );
}
