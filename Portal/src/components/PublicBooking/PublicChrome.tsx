"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/src/i18n/navigation";
import styles from "./PublicChrome.module.css";

const LEGAL_LINK_TARGET = { target: "_blank", rel: "noopener noreferrer" } as const;

export function PublicFooter() {
    const t = useTranslations("PublicBooking.footer");
    return (
        <footer className={styles.footer}>
            <div className={styles.footerInner}>
                <div className={styles.footerBrand}>
                    <Image src="/favicon.ico" alt="" width={28} height={28} sizes="28px" className={styles.footerLogo} />
                    <p>{t.rich("by", { b: (chunks) => <strong>{chunks}</strong> })}</p>
                </div>
                <nav aria-label={t("nav")}>
                    <ul className={styles.footerLinks}>
                        <li><Link href="/privacy-policy" {...LEGAL_LINK_TARGET}>{t("privacy")}</Link></li>
                        <li><Link href="/patient-terms" {...LEGAL_LINK_TARGET}>{t("patientTerms")}</Link></li>
                        <li><Link href="/terms-of-service" {...LEGAL_LINK_TARGET}>{t("terms")}</Link></li>
                        <li><a href="mailto:support@patientnova.net">{t("support")}</a></li>
                    </ul>
                </nav>
                <p className={styles.footerNote}>{t("dataNote")}</p>
                <p className={styles.footerCopy}>© {new Date().getFullYear()} Patient Nova</p>
            </div>
        </footer>
    );
}

export function BookingProgress({ steps, current }: { steps: string[]; current: number }) {
    const t = useTranslations("PublicBooking.progress");
    const label = t("label", { current, total: steps.length, step: steps[ current - 1 ] ?? "" });
    return (
        <div className={styles.progress} role="progressbar" aria-label={t("aria")}
            aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={current} aria-valuetext={label}>
            <p className={styles.progressLabel}>{label}</p>
            <div className={styles.progressTrack}>
                {steps.map((step, i) => (
                    <span key={step} className={styles.progressSegment} data-done={i < current || undefined} />
                ))}
            </div>
        </div>
    );
}

export function StateIcon({ icon: Icon }: { icon: LucideIcon }) {
    return (
        <span className={styles.iconBubble} aria-hidden="true">
            <Icon size={22} />
        </span>
    );
}

export function StateHeader({ icon, children }: { icon: LucideIcon; children: ReactNode }) {
    return (
        <div className={styles.stateHeader}>
            <StateIcon icon={icon} />
            {children}
        </div>
    );
}
