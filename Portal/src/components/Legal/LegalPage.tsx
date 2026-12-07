import NextLink from "next/link";
import type { Metadata } from "next";
import { useLocale, useTranslations } from "next-intl";
import { LEGAL_DOCS } from "@/src/content/legal";
import { Link } from "@/src/i18n/navigation";
import { DEFAULT_LANGUAGE, type Language } from "@/src/i18n/languages";
import type { LocalizedPath } from "@/src/i18n/routing";
import { LocalizedLanguageSwitcher } from "@/src/components/LanguageSwitcher";
import { pageMetadata } from "@/src/utils/seo/pageMetadata";

type LegalDocKey = keyof typeof LEGAL_DOCS;

export function legalMetadata(doc: LegalDocKey, path: LocalizedPath, language: Language): Metadata {
    const { metaTitle, metaDescription } = LEGAL_DOCS[ doc ][ language ];
    return pageMetadata({ language, path, title: metaTitle, description: metaDescription });
}

export function LegalPage({ doc }: { doc: LegalDocKey }) {
    const t = useTranslations("Legal");
    const language = useLocale() as Language;
    const { heading, lastUpdated, sections } = LEGAL_DOCS[ doc ][ language ];
    return (
        <>
            <main className="legal-page">
                <div className="legal-container">
                    <header className="legal-header">
                        <h1 className="legal-title">{heading}</h1>
                        <p className="legal-last-updated">{t("lastUpdated", { date: lastUpdated })}</p>
                        {language !== DEFAULT_LANGUAGE && <p className="legal-last-updated" data-testid="legal-translation-notice">{t("translationNotice")}</p>}
                    </header>

                    <div className="legal-content">
                        <nav className="legal-toc" aria-label={t("toc")}>
                            <ul>
                                {sections.map((section) => (
                                    <li key={section.id}>
                                        <a href={`#${section.id}`}>{section.title}</a>
                                    </li>
                                ))}
                            </ul>
                        </nav>

                        <article>
                            {sections.map((section) => (
                                <section key={section.id} id={section.id} className="legal-section">
                                    <h2 className="legal-section-title">{section.title}</h2>
                                    <div className="legal-section-body">
                                        {section.content.map((paragraph, idx) => (
                                            <p key={idx} className="legal-paragraph">
                                                {paragraph}
                                            </p>
                                        ))}
                                    </div>
                                </section>
                            ))}
                        </article>
                    </div>
                </div>
            </main>

            <footer className="legal-footer">
                <div className="legal-footer-inner">
                    <Link href="/" className="legal-footer-link">
                        Patient Nova
                    </Link>
                    <span aria-hidden="true">·</span>
                    <NextLink href="/login" className="legal-footer-link">
                        {t("login")}
                    </NextLink>
                </div>
                <LocalizedLanguageSwitcher testId="legal-language-switcher" />
            </footer>
        </>
    );
}
