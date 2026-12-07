"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { accessNotice, authorizationDetail, consentLabelParts, consentNotice, controllerLine, sensitiveDataLine } from "@/src/config/consentText";
import { useLanguage } from "@/src/i18n/LanguageProvider";
import { Link } from "@/src/i18n/navigation";
import type { PublicProvider } from "@/src/types/PublicBooking";
import styles from "./Portal.module.css";

const LAYERS = [ "authorization", "access", "sensitive", "notice", "details" ] as const;

export function consentDescribedBy(idPrefix: string): string {
    return LAYERS.map((layer) => `${idPrefix}-${layer}`).join(" ");
}

export function ConsentDisclosure({ provider, idPrefix, className }: { provider: PublicProvider; idPrefix: string; className?: string }) {
    const t = useTranslations("PublicBooking.consent");
    const language = useLanguage();
    const [ open, setOpen ] = useState(false);
    const moreId = `${idPrefix}-more`;
    return (
        <div className={className}>
            <button type="button" className={styles.inlineToggle} aria-expanded={open} aria-controls={moreId} onClick={() => setOpen((o) => !o)}>
                {t("seeDetails")}
                <ChevronDown size={14} aria-hidden="true" />
            </button>
            <div id={moreId} className={styles.consentMore} hidden={!open}>
                <p id={`${idPrefix}-authorization`} className={styles.fine} data-testid="consent-authorization">{authorizationDetail(provider, language)}</p>
                <p id={`${idPrefix}-access`} className={styles.fine} data-testid="consent-access">{accessNotice(provider, language)}</p>
                <p id={`${idPrefix}-sensitive`} className={styles.fine} data-testid="consent-sensitive">{sensitiveDataLine(language)}</p>
                <p id={`${idPrefix}-notice`} className={styles.fine} data-testid="consent-notice">{consentNotice(provider, language)}</p>
                <p id={`${idPrefix}-details`} className={styles.fine} data-testid="consent-controller">{controllerLine(provider, language)}</p>
            </div>
        </div>
    );
}

export function ConsentLabel() {
    const { lead, terms, join, policy, tail } = consentLabelParts(useLanguage());
    return (
        <span>
            {lead} <Link href="/patient-terms" target="_blank" rel="noopener noreferrer">{terms}</Link>{" "}
            {join} <Link href="/privacy-policy" target="_blank" rel="noopener noreferrer">{policy}</Link>{tail}
        </span>
    );
}
