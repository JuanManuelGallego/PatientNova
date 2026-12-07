import type { Metadata } from "next";
import { Bell, CalendarDays, FileText, Link2, Lock, MessageCircle, ShieldCheck, Video } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { LandingLoginButton, LandingSessionRedirect } from "@/src/components/Landing/LandingAuth";
import {
  MarketingContactButtons, MarketingCta, MarketingFooter, MarketingFrame, MarketingNav, MarketingNavActions, useContactLinks,
} from "@/src/components/Landing/MarketingChrome";
import { HeroPhone } from "@/src/components/Landing/HeroPhone";
import { ProductShot } from "@/src/components/Landing/ProductShot";
import { Testimonials } from "@/src/components/Landing/Testimonials";
import { SITE_URL, SUPPORT_EMAIL, SUPPORT_WHATSAPP } from "@/src/config/site";
import { TESTIMONIALS } from "@/src/config/testimonials";
import { Link } from "@/src/i18n/navigation";
import { FORMAT_LOCALE, type Language } from "@/src/i18n/languages";
import type { LocalizedPath } from "@/src/i18n/routing";
import { AuthProvider } from "@/src/providers/AuthContext";
import { pageMetadata } from "@/src/utils/seo/pageMetadata";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Marketing.landing");
  return pageMetadata({ language: await getLocale() as Language, path: "/", title: t("metaTitle"), description: t("metaDescription") });
}

function structuredData(language: Language) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: `${SITE_URL}/`,
        name: "Patient Nova",
        alternateName: "PatientNova",
        inLanguage: FORMAT_LOCALE[ language ],
        publisher: { "@id": `${SITE_URL}/#organization` },
      },
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: "Patient Nova",
        url: `${SITE_URL}/`,
        logo: `${SITE_URL}/icon.png`,
        email: SUPPORT_EMAIL,
        contactPoint: {
          "@type": "ContactPoint",
          contactType: "customer support",
          email: SUPPORT_EMAIL,
          telephone: SUPPORT_WHATSAPP,
          availableLanguage: "Spanish",
        },
      },
    ],
  };
}

const FEATURES: { key: "booking" | "reminders" | "records" | "calendar" | "virtual" | "data"; icon: typeof Link2; href?: LocalizedPath }[] = [
  { key: "booking", icon: Link2, href: "/reserva-en-linea" },
  { key: "reminders", icon: Bell, href: "/recordatorios" },
  { key: "records", icon: FileText, href: "/historia-clinica" },
  { key: "calendar", icon: CalendarDays },
  { key: "virtual", icon: Video },
  { key: "data", icon: ShieldCheck },
];

const TRUST = [
  { key: "encrypted", icon: Lock },
  { key: "law", icon: ShieldCheck },
  { key: "support", icon: MessageCircle },
] as const;

const STEPS = [ "write", "setup", "share" ] as const;

const QUICK_FAQS = [ "account", "approve", "mobile", "price" ] as const;

export default function LandingPage() {
  const t = useTranslations("Marketing.landing");
  const language = useLocale() as Language;
  const { whatsapp } = useContactLinks();
  return (
    <AuthProvider>
      <MarketingFrame>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData(language)).replace(/</g, "\\u003c") }}
        />
        <LandingSessionRedirect />
        <MarketingNav
          action={
            <MarketingNavActions
              login={
                <LandingLoginButton className="landing-nav__login" testId="landing-login-button">
                  {t("login")}
                </LandingLoginButton>
              }
            />
          }
        />
        <main>
          <section className="landing-hero landing-hero--split">
            <div className="landing-container landing-hero__grid">
              <div className="landing-hero__copy">
                <div className="landing-hero__badge">{t("badge")}</div>
                <h1 className="landing-hero__title">{t("title")}</h1>
                <p className="landing-hero__subtitle">{t("subtitle")}</p>
                <MarketingContactButtons
                  label={t("cta")}
                  testId="landing-cta-button"
                  whatsappTestId="landing-cta-whatsapp"
                />
                <p className="landing-hero__note">{t("ctaNote")}</p>
              </div>
              <HeroPhone />
            </div>
          </section>
          <section className="landing-trust" aria-label={t("trustLabel")}>
            <ul className="landing-container landing-trust__list">
              {TRUST.map(({ key, icon: Icon }) => (
                <li key={key} className="landing-trust__item">
                  <Icon size={18} aria-hidden="true" />
                  {t(`trust.${key}`)}
                </li>
              ))}
            </ul>
          </section>
          <section className="landing-section">
            <div className="landing-container">
              <div className="landing-section-header">
                <h2 className="landing-section-title">{t("featuresTitle")}</h2>
                <p className="landing-section-subtitle">{t("featuresSubtitle")}</p>
              </div>
              <div className="landing-features-grid">
                {FEATURES.map((f) => {
                  const Icon = f.icon;
                  const title = t(`features.${f.key}.title`);
                  return (
                    <div
                      key={f.key}
                      className={f.href ? "landing-feature-card landing-feature-card--link" : "landing-feature-card"}
                    >
                      <span className="landing-feature-card__icon" aria-hidden="true">
                        <Icon size={28} />
                      </span>
                      <h3 className="landing-feature-card__title">{title}</h3>
                      <p className="landing-feature-card__desc">{t(`features.${f.key}.desc`)}</p>
                      {f.href && (
                        <Link href={f.href} className="landing-feature-card__link">
                          {t.rich("learnMore", { title: title.toLowerCase(), hidden: (chunks) => <span className="sr-only">{chunks}</span> })}
                        </Link>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="landing-shot">
                <ProductShot name="calendar" />
              </div>
            </div>
          </section>
          <section className="landing-section landing-section--white">
            <div className="landing-container">
              <div className="landing-section-header">
                <h2 className="landing-section-title">{t("stepsTitle")}</h2>
              </div>
              <div className="landing-steps">
                {STEPS.map((key, i) => (
                  <div key={key} className="landing-step">
                    <div className="landing-step__num">{String(i + 1).padStart(2, "0")}</div>
                    <h3 className="landing-step__title">{t(`steps.${key}.title`)}</h3>
                    <p className="landing-step__desc">{t(`steps.${key}.desc`)}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
          <section className="landing-section">
            <div className="landing-container marketing-prose">
              <h2>{t("faqTitle")}</h2>
              {QUICK_FAQS.map((key) => (
                <details key={key} className="marketing-faq">
                  <summary><h3>{t(`faqs.${key}.q`)}</h3></summary>
                  <p>
                    {t.rich(`faqs.${key}.a`, {
                      email: SUPPORT_EMAIL,
                      wa: (chunks) => <a href={whatsapp} target="_blank" rel="noopener noreferrer">{chunks}</a>,
                      mail: (chunks) => <a href={`mailto:${SUPPORT_EMAIL}`}>{chunks}</a>,
                    })}
                  </p>
                </details>
              ))}
              <p>
                <Link href="/preguntas-frecuentes">{t("allFaqs")}</Link>
              </p>
            </div>
          </section>
          <Testimonials items={TESTIMONIALS} />
          <MarketingCta />
        </main>
        <MarketingFooter />
      </MarketingFrame>
    </AuthProvider>
  );
}
