import { useTranslations } from "next-intl";
import { ProductShot } from "./ProductShot";
import type { ScreenshotName } from "./screenshots";
import { MARKETING_PAGES } from "@/src/config/site";
import { Link } from "@/src/i18n/navigation";
import type { LocalizedPath } from "@/src/i18n/routing";
import { MarketingCta, MarketingFooter, MarketingLoginLink, MarketingNav, MarketingNavActions } from "./MarketingChrome";

/** A section's text as the messages hold it. */
export interface SectionText {
    title: string;
    paragraphs?: string[];
    bullets?: string[];
}

export interface FeatureSection extends SectionText {
    shot?: ScreenshotName;
}

export function FeaturePage({ path, badge, title, intro, sections }: {
    path: LocalizedPath;
    badge: string;
    title: string;
    intro: string;
    sections: FeatureSection[];
}) {
    const t = useTranslations("Marketing");
    const others = MARKETING_PAGES.filter((p) => p.path !== path);
    return (
        <>
            <MarketingNav current={path} action={<MarketingNavActions login={<MarketingLoginLink />} />} />
            <main>
                <section className="landing-hero">
                    <div className="landing-container">
                        <div className="landing-hero__badge">{badge}</div>
                        <h1 className="landing-hero__title">{title}</h1>
                        <p className="landing-hero__subtitle">{intro}</p>
                    </div>
                </section>
                <section className="landing-section">
                    <div className="landing-container marketing-prose">
                        {sections.map((s) => (
                            <section key={s.title} className="marketing-prose__section">
                                <h2>{s.title}</h2>
                                {s.paragraphs?.map((p) => <p key={p}>{p}</p>)}
                                {s.bullets && (
                                    <ul>
                                        {s.bullets.map((b) => <li key={b}>{b}</li>)}
                                    </ul>
                                )}
                                {s.shot && <ProductShot name={s.shot} />}
                            </section>
                        ))}
                    </div>
                </section>
                <section className="landing-section landing-section--white">
                    <div className="landing-container marketing-prose">
                        <h2>{t("related")}</h2>
                        <ul className="marketing-related">
                            {others.map((p) => (
                                <li key={p.path}><Link href={p.path}>{t(`pages.${p.key}`)}</Link></li>
                            ))}
                        </ul>
                    </div>
                </section>
                <MarketingCta />
            </main>
            <MarketingFooter />
        </>
    );
}
