import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { PublicProvider } from "@/src/types/PublicBooking";
import { fmtCop, locationDetail } from "@/src/utils/publicBooking";
import styles from "./BookingFlow.module.css";

interface NeedStepProps {
    provider: PublicProvider;
    typeId: string | undefined;
    locationId: string | undefined;
    onType: (id: string) => void;
    onLocation: (id: string) => void;
}

const GAP = 16;

export function needTitleKey(provider: PublicProvider) {
    return provider.types.length > 1 ? "need.titleChoice" as const : "need.titleSingle" as const;
}

function revealPlaces(heading: HTMLElement, group: HTMLElement) {
    const dock = group.closest(`.${styles.stepCard}`)?.querySelector<HTMLElement>(`.${styles.dock}`);
    const visibleBottom = dock ? dock.getBoundingClientRect().top : window.innerHeight;
    const below = group.getBoundingClientRect().bottom + GAP - visibleBottom;
    if (below <= 0) return;
    const top = Math.min(below, heading.getBoundingClientRect().top - GAP);
    if (top <= 0) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.scrollBy({ top, behavior: reduce ? "auto" : "smooth" });
}

export function NeedStep({ provider, typeId, locationId, onType, onLocation }: NeedStepProps) {
    const t = useTranslations("PublicBooking");
    const videoCall = t("videoCall");
    const typeChoice = provider.types.length > 1;
    const placeChoice = provider.locations.length > 1;
    const placeHeading = useRef<HTMLHeadingElement>(null);
    const places = useRef<HTMLDivElement>(null);
    const [ reveal, setReveal ] = useState(0);

    useEffect(() => {
        if (reveal && placeHeading.current && places.current) revealPlaces(placeHeading.current, places.current);
    }, [ reveal ]);

    const chooseType = (id: string) => {
        onType(id);
        if (placeChoice && !locationId) setReveal((n) => n + 1);
    };

    return (
        <>
            {!typeChoice && <h3 className={styles.subtitle}>{t("need.type")}</h3>}
            <div className={styles.options} role="group" aria-label={t("need.type")}>
                {provider.types.map((type) => (
                    <button key={type.id} type="button" className={styles.option} aria-pressed={type.id === typeId} onClick={() => chooseType(type.id)}>
                        <span className={styles.optionHead}>
                            <span className={styles.optionName}>{type.name}</span>
                            {type.price !== null && <span className={styles.optionPrice}>{fmtCop(type.price)}</span>}
                        </span>
                        <span className={styles.optionMeta}>{t("minutes", { count: type.durationMinutes })}</span>
                        {type.description && <span className={styles.optionMeta}>{type.description}</span>}
                    </button>
                ))}
            </div>
            <h3 ref={placeHeading} className={styles.subtitle}>{t(placeChoice ? "need.placeChoice" : "need.place")}</h3>
            <div ref={places} className={styles.places} role="group" aria-label={t("need.placeGroup")} data-stacked={provider.locations.length !== 2 || undefined}>
                {provider.locations.map((l) => (
                    <button key={l.id} type="button" className={styles.option} aria-pressed={l.id === locationId} onClick={() => onLocation(l.id)}>
                        <span className={styles.optionName}>{l.name}</span>
                        {locationDetail(l, videoCall) && <span className={styles.optionMeta}>{locationDetail(l, videoCall)}</span>}
                    </button>
                ))}
            </div>
        </>
    );
}
