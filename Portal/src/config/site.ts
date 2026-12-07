import type { LocalizedPath } from "@/src/i18n/routing";

export const SITE_URL = "https://www.patientnova.net";

export const SUPPORT_EMAIL = "support@patientnova.net";

export const SUPPORT_WHATSAPP = "+573044873415";

/** The support email with a subject and body already written, in the page's language. */
export const contactHref = (subject: string, body: string) =>
    `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

export const whatsappHref = (text: string) => `https://wa.me/${SUPPORT_WHATSAPP.slice(1)}?text=${encodeURIComponent(text)}`;

/** Product pages, linked from the nav and footer; `key` names their label in `Marketing.pages`. */
export const MARKETING_PAGES = [
    { path: "/reserva-en-linea", key: "booking" },
    { path: "/recordatorios", key: "reminders" },
    { path: "/historia-clinica", key: "records" },
    { path: "/preguntas-frecuentes", key: "faq" },
] as const satisfies readonly { path: LocalizedPath; key: string }[];

/** Pages listed in the sitemap, each in every language. */
export const INDEXABLE_PATHS = [
    "/",
    ...MARKETING_PAGES.map((p) => p.path),
    "/privacy-policy",
    "/terms-of-service",
    "/patient-terms",
] as const satisfies readonly LocalizedPath[];
