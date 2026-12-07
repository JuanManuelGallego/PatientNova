import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import {
    MarketingCta, MarketingFooter, MarketingLoginLink, MarketingNav, MarketingNavActions, useContactLinks,
} from "@/src/components/Landing/MarketingChrome";
import { SUPPORT_EMAIL } from "@/src/config/site";
import { Link } from "@/src/i18n/navigation";
import type { Language } from "@/src/i18n/languages";
import type { LocalizedPath } from "@/src/i18n/routing";
import { pageMetadata } from "@/src/utils/seo/pageMetadata";

const PATH: LocalizedPath = "/preguntas-frecuentes";

const FAQS = [
    "what", "who", "start", "price", "account", "confirm", "approve", "channels", "virtual", "google", "mobile", "data",
] as const;

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations("Marketing.faq");
    return pageMetadata({ language: await getLocale() as Language, path: PATH, title: t("metaTitle"), description: t("metaDescription") });
}

export default function FaqPage() {
    const t = useTranslations("Marketing.faq");
    const { whatsapp } = useContactLinks();
    const tags = {
        email: SUPPORT_EMAIL,
        wa: (chunks: React.ReactNode) => <a href={whatsapp} target="_blank" rel="noopener noreferrer">{chunks}</a>,
        mail: (chunks: React.ReactNode) => <a href={`mailto:${SUPPORT_EMAIL}`}>{chunks}</a>,
        reminders: (chunks: React.ReactNode) => <Link href="/recordatorios">{chunks}</Link>,
        privacy: (chunks: React.ReactNode) => <Link href="/privacy-policy">{chunks}</Link>,
    };
    return (
        <>
            <MarketingNav current={PATH} action={<MarketingNavActions login={<MarketingLoginLink />} />} />
            <main>
                <section className="landing-hero">
                    <div className="landing-container">
                        <div className="landing-hero__badge">{t("badge")}</div>
                        <h1 className="landing-hero__title">{t("title")}</h1>
                        <p className="landing-hero__subtitle">{t("intro")}</p>
                    </div>
                </section>
                <section className="landing-section">
                    <div className="landing-container marketing-prose">
                        {FAQS.map((key) => (
                            <details key={key} className="marketing-faq">
                                <summary><h2>{t(`items.${key}.q`)}</h2></summary>
                                <p>{t.rich(`items.${key}.a`, tags)}</p>
                            </details>
                        ))}
                    </div>
                </section>
                <MarketingCta />
            </main>
            <MarketingFooter />
        </>
    );
}
