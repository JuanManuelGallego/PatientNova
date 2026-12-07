import Image from "next/image";
import NextLink from "next/link";
import { MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/src/i18n/navigation";
import type { LocalizedPath } from "@/src/i18n/routing";
import { contactHref, MARKETING_PAGES, SUPPORT_EMAIL, whatsappHref } from "@/src/config/site";
import { LocalizedLanguageSwitcher } from "@/src/components/LanguageSwitcher";

export function MarketingFrame({ children }: { children: React.ReactNode }) {
    return <div data-theme="light" className="marketing-frame">{children}</div>;
}

/** Support links with the message already written in the page's language. */
export function useContactLinks(): { email: string; whatsapp: string } {
    const t = useTranslations("Marketing.contact");
    return { email: contactHref(t("emailSubject"), t("emailBody")), whatsapp: whatsappHref(t("whatsappText")) };
}

export function MarketingContactLink({ className, testId, children }: {
    className: string;
    testId: string;
    children: React.ReactNode;
}) {
    const { email } = useContactLinks();
    return (
        <a href={email} className={className} data-testid={testId}>
            {children}
        </a>
    );
}

export function MarketingContactButtons({ label, testId, whatsappTestId }: {
    label: string;
    testId: string;
    whatsappTestId: string;
}) {
    const t = useTranslations("Marketing.contact");
    const { whatsapp } = useContactLinks();
    return (
        <div className="landing-cta-actions">
            <MarketingContactLink className="landing-btn-on-dark" testId={testId}>
                {label}
            </MarketingContactLink>
            <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="landing-btn-on-dark landing-btn-on-dark--outline"
                data-testid={whatsappTestId}
            >
                <MessageCircle size={18} aria-hidden="true" />
                {t("whatsappButton")}
            </a>
        </div>
    );
}

export function MarketingNavActions({ login }: { login: React.ReactNode }) {
    const t = useTranslations("Marketing.nav");
    return (
        <>
            {login}
            <MarketingContactLink className="btn-primary landing-nav__contact" testId="marketing-nav-contact">
                {t("contact")}
            </MarketingContactLink>
        </>
    );
}

export function MarketingNav({ action, current }: { action: React.ReactNode; current?: LocalizedPath }) {
    const t = useTranslations("Marketing.pages");
    return (
        <nav className="landing-nav">
            <div className="landing-nav__inner">
                <Link href="/" className="landing-nav__brand" style={{ textDecoration: "none" }}>
                    <Image
                        src="/favicon.ico"
                        alt="Patient Nova"
                        width={32}
                        height={32}
                        style={{ borderRadius: "var(--r-md)" }}
                    />
                    <span className="landing-nav__logo-text">Patient Nova</span>
                </Link>
                <ul className="landing-nav__links">
                    {MARKETING_PAGES.map((p) => (
                        <li key={p.path}>
                            <Link
                                href={p.path}
                                className="landing-nav__link"
                                aria-current={p.path === current ? "page" : undefined}
                            >
                                {t(p.key)}
                            </Link>
                        </li>
                    ))}
                </ul>
                <div className="landing-nav__actions">{action}</div>
            </div>
        </nav>
    );
}

export function MarketingLoginLink() {
    const t = useTranslations("Marketing.nav");
    return (
        <NextLink href="/login" className="landing-nav__login" data-testid="marketing-login-link">
            {t("login")}
        </NextLink>
    );
}

export function MarketingCta() {
    const t = useTranslations("Marketing.cta");
    return (
        <section className="landing-cta-banner">
            <div className="landing-container">
                <h2 className="landing-cta-banner__title">{t("title")}</h2>
                <p className="landing-cta-banner__subtitle">{t("subtitle")}</p>
                <MarketingContactButtons
                    label={t("button")}
                    testId="marketing-cta-contact"
                    whatsappTestId="marketing-cta-whatsapp"
                />
                <p className="landing-cta-banner__note">
                    {t.rich("note", {
                        email: SUPPORT_EMAIL,
                        mail: (chunks) => <a href={`mailto:${SUPPORT_EMAIL}`} className="landing-cta-link">{chunks}</a>,
                    })}
                </p>
            </div>
        </section>
    );
}

export function MarketingFooter() {
    const t = useTranslations("Marketing.footer");
    const pages = useTranslations("Marketing.pages");
    return (
        <footer className="landing-footer">
            <div className="landing-container landing-footer__inner">
                <div className="landing-footer__brand">
                    <Image
                        src="/favicon.ico"
                        alt="Patient Nova"
                        width={22}
                        height={22}
                        style={{ borderRadius: "var(--r-sm)" }}
                    />
                    <span className="landing-footer__brand-text">Patient Nova</span>
                </div>
                <p className="landing-footer__tagline">{t("tagline")}</p>
                <nav className="landing-footer__links" aria-label={t("product")}>
                    {MARKETING_PAGES.map((p) => (
                        <Link key={p.path} href={p.path} className="landing-footer__link">
                            {pages(p.key)}
                        </Link>
                    ))}
                </nav>
                <div className="landing-footer__links">
                    <Link href="/privacy-policy" className="landing-footer__link">
                        {t("privacy")}
                    </Link>
                    <span aria-hidden="true">·</span>
                    <Link href="/terms-of-service" className="landing-footer__link">
                        {t("terms")}
                    </Link>
                </div>
                <LocalizedLanguageSwitcher testId="marketing-language-switcher" />
                <p className="landing-footer__copy">{t("copyright", { year: new Date().getFullYear() })}</p>
            </div>
        </footer>
    );
}
