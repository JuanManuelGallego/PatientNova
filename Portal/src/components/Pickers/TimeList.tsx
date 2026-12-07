"use client";

import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { END_OF_DAY, formatDuration, formatTime, type TimeFormat, type TimeOption } from "./timeRules";
import { useLanguage } from "@/src/i18n/LanguageProvider";
import type { Language } from "@/src/i18n/languages";
import styles from "./Pickers.module.css";
import { useTranslations } from "next-intl";

export const optionId = (listId: string, index: number) => `${listId}-o${index}`;

function trailing(option: TimeOption, endOfDay: string): string | null {
    if (option.unavailable) return option.unavailable.label;
    if (option.minutes === END_OF_DAY) return endOfDay;
    if (option.duration !== undefined) return formatDuration(option.duration);
    return null;
}

export function optionLabel(option: TimeOption, format: TimeFormat, endOfDay: string, language?: Language): string {
    const extra = trailing(option, endOfDay);
    const time = formatTime(option.minutes, format, language);
    return extra ? `${time}, ${extra.toLowerCase()}` : time;
}

export function moveActive(options: TimeOption[], from: number, dir: 1 | -1): number {
    for (let i = from + dir; i >= 0 && i < options.length; i += dir) {
        if (!options[i].unavailable) return i;
    }
    return from;
}

export function startIndex(options: TimeOption[], selected: number | null): number {
    if (options.length === 0) return -1;
    if (selected === null) return Math.max(0, options.findIndex((o) => !o.unavailable));
    const at = options.findIndex((o) => o.minutes >= selected);
    return at === -1 ? options.length - 1 : at;
}

export interface TimeListProps {
    id: string;
    label: string;
    options: TimeOption[];
    selected: number | null;
    active: number;
    format: TimeFormat;
    onPick: (minutes: number) => void;
    variant: "popover" | "sheet";
    onKeyDown?: (e: KeyboardEvent<HTMLUListElement>) => void;
}

export function TimeList({ id, label, options, selected, active, format, onPick, variant, onKeyDown }: TimeListProps) {
    const t = useTranslations("Pickers");
    const language = useLanguage();
    const list = useRef<HTMLUListElement>(null);
    const centred = useRef(false);

    useLayoutEffect(() => {
        const ul = list.current;
        const li = active >= 0 ? ul?.querySelector<HTMLElement>(`[data-index="${active}"]`) : null;
        if (!ul || !li) return;
        if (!centred.current) {
            ul.scrollTop += li.getBoundingClientRect().top - ul.getBoundingClientRect().top - (ul.clientHeight - li.offsetHeight) / 2;
            centred.current = true;
        } else {
            li.scrollIntoView?.({ block: "nearest" });
        }
    }, [ active ]);

    return (
        <ul
            ref={list}
            id={id}
            role="listbox"
            aria-label={label}
            className={variant === "sheet" ? `${styles.timeList} ${styles.timeListSheet}` : styles.timeList}
            tabIndex={variant === "sheet" ? 0 : -1}
            data-autofocus={variant === "sheet" ? "" : undefined}
            aria-activedescendant={variant === "sheet" && active >= 0 ? optionId(id, active) : undefined}
            onKeyDown={onKeyDown}
        >
            {options.map((option, i) => {
                const extra = trailing(option, t("endOfDay"));
                const classes = [ styles.timeOption ];
                if (i === active) classes.push(styles.timeOptionActive);
                if (i > 0 && option.minutes % 60 === 0 && option.duration === undefined) classes.push(styles.timeOptionHour);
                return (
                    <li
                        key={option.minutes}
                        id={optionId(id, i)}
                        data-index={i}
                        role="option"
                        aria-selected={option.minutes === selected}
                        aria-disabled={option.unavailable ? true : undefined}
                        aria-label={optionLabel(option, format, t("endOfDay"), language)}
                        className={classes.join(" ")}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => { if (!option.unavailable) onPick(option.minutes); }}
                    >
                        <span>{formatTime(option.minutes, format, language)}</span>
                        {extra && <small>{extra}</small>}
                    </li>
                );
            })}
        </ul>
    );
}
