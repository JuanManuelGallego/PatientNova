import es from "@/messages/es.json";
import en from "@/messages/en.json";
import fr from "@/messages/fr.json";
import type { Language } from "./languages";

/** What booking pages and the shared widgets they use read; nothing else is sent to the browser. */
const NAMESPACES = [ "PublicBooking", "ApiErrors", "Common", "Modals", "Pickers", "Widgets" ] as const;

type Messages = typeof es;
export type BookingMessages = Pick<Messages, (typeof NAMESPACES)[ number ]>;

const ALL: Record<Language, Messages> = { es, en, fr };

function pick(messages: Messages): BookingMessages {
    return Object.fromEntries(NAMESPACES.map((ns) => [ ns, messages[ ns ] ])) as BookingMessages;
}

/** Every language's, so a page can switch to the provider's once it knows it. */
export function bookingMessages(): Record<Language, BookingMessages> {
    return { es: pick(ALL.es), en: pick(ALL.en), fr: pick(ALL.fr) };
}
