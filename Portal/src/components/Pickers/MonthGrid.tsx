"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CustomSelect } from "@/src/components/CustomSelect";
import { monthNames } from "@/src/utils/TimeUtils";
import { addCalendarDays, addMonths, fmtMonth, lastDayOfMonth, monthGrid } from "@/src/utils/publicBooking";
import { displayLocale } from "@/src/i18n/displayLocale";
import { useFormatLocale } from "@/src/i18n/LanguageProvider";
import styles from "./Pickers.module.css";
import { useTranslations } from "next-intl";

/** Monday first: the letter shown (`Pickers.weekdayLetters`) and the full name read aloud. */
function weekdays(letters: string, locale: string): [ string, string ][] {
    const shown = letters.split(",");
    return Array.from({ length: 7 }, (_, i) => [
        shown[ i ] ?? "",
        new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(locale, { weekday: "long", timeZone: "UTC" }),
    ]);
}

export function fmtDayLabel(day: string, locale = displayLocale()): string {
    return new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, {
        timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric",
    });
}

const pad = (n: number) => String(n).padStart(2, "0");

export interface MonthGridProps {
    month: string;
    selected?: string | null;
    today: string;
    isDisabled?: (day: string) => boolean;
    minMonth?: string;
    maxMonth?: string;
    years?: { from: number; to: number };
    onSelect: (day: string) => void;
    onMonth: (month: string) => void;
    /** Focus the day that holds the tab stop when the surrounding dialog opens. */
    autoFocus?: boolean;
}

export function MonthGrid({ month, selected, today, isDisabled, minMonth, maxMonth, years, onSelect, onMonth, autoFocus = false }: MonthGridProps) {
    const t = useTranslations("Pickers");
    const locale = useFormatLocale();
    const clamp = (next: string) =>
        minMonth && next < minMonth ? minMonth : maxMonth && next > maxMonth ? maxMonth : next;
    const [ year, monthIndex ] = month.split("-").map(Number) as [ number, number ];
    const cells = monthGrid(month);
    const weeks: (string | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    const last = weeks.at(-1)!;
    while (last.length < 7) last.push(null);

    const container = useRef<HTMLDivElement>(null);
    const pendingFocus = useRef<string | null>(null);
    useEffect(() => {
        const day = pendingFocus.current;
        if (!day) return;
        pendingFocus.current = null;
        container.current?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus();
    });

    // One day holds the tab stop: the selected one, else today, else the first enabled day of the month.
    const inMonth = (day: string | null | undefined): day is string => !!day && day.startsWith(month);
    const enabled = (day: string) => !(isDisabled?.(day) ?? false);
    const tabDay = [ selected, today ].find((d) => inMonth(d) && enabled(d))
        ?? cells.find((d): d is string => !!d && enabled(d)) ?? null;

    const withinBounds = (day: string) =>
        !(minMonth && day.slice(0, 7) < minMonth) && !(maxMonth && day.slice(0, 7) > maxMonth);
    // The next enabled day from `from` stepping by `step` days, or null when the bounds are reached first.
    const seek = (from: string, step: number): string | null => {
        let day = from;
        for (let i = 0; i < 400; i++) {
            if (!withinBounds(day)) return null;
            if (enabled(day)) return day;
            day = addCalendarDays(day, step);
        }
        return null;
    };
    const moveFocus = (target: string | null) => {
        if (!target) return;
        if (target.startsWith(month)) {
            container.current?.querySelector<HTMLElement>(`[data-day="${target}"]`)?.focus();
            return;
        }
        pendingFocus.current = target;
        onMonth(target.slice(0, 7));
    };
    const onDayKey = (e: KeyboardEvent<HTMLElement>, day: string) => {
        const weekday = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
        let target: string | null = null;
        switch (e.key) {
            case "ArrowLeft": target = seek(addCalendarDays(day, -1), -1); break;
            case "ArrowRight": target = seek(addCalendarDays(day, 1), 1); break;
            case "ArrowUp": target = seek(addCalendarDays(day, -7), -7); break;
            case "ArrowDown": target = seek(addCalendarDays(day, 7), 7); break;
            case "Home": target = seek(addCalendarDays(day, -weekday), 1); break;
            case "End": target = seek(addCalendarDays(day, 6 - weekday), -1); break;
            case "PageUp":
            case "PageDown": {
                const next = addMonths(day.slice(0, 7), e.key === "PageUp" ? -1 : 1);
                const clamped = `${next}-${String(Math.min(Number(day.slice(8)), Number(lastDayOfMonth(next).slice(8)))).padStart(2, "0")}`;
                target = seek(clamped, e.key === "PageUp" ? -1 : 1);
                break;
            }
            default: return;
        }
        e.preventDefault();
        moveFocus(target);
    };

    const yearOptions: number[] = [];
    if (years) for (let y = years.to; y >= years.from; y--) yearOptions.push(y);

    return (
        <div ref={container} className={styles.calendar}>
            <div className={styles.calendarHead}>
                <button type="button" className={styles.iconButton} aria-label={t("prevMonth")}
                    disabled={!!minMonth && month <= minMonth} onClick={() => onMonth(clamp(addMonths(month, -1)))}>
                    <ChevronLeft size={20} aria-hidden="true" />
                </button>
                {years ? (
                    <div className={styles.monthSelects}>
                        <CustomSelect className={styles.monthSelect} aria-label={t("month")} value={String(monthIndex)}
                            options={monthNames(locale).map((name, i) => {
                                const value = `${year}-${pad(i + 1)}`;
                                const outside = (!!minMonth && value < minMonth) || (!!maxMonth && value > maxMonth);
                                return { value: String(i + 1), label: name, disabled: outside };
                            })}
                            onChange={(next) => onMonth(clamp(`${year}-${pad(Number(next))}`))} />
                        <CustomSelect className={styles.yearSelect} aria-label={t("year")} value={String(year)}
                            options={yearOptions.map((y) => ({ value: String(y), label: String(y) }))}
                            onChange={(next) => onMonth(clamp(`${next}-${pad(monthIndex)}`))} />
                    </div>
                ) : (
                    <span className={styles.monthName} aria-live="polite">{fmtMonth(month, locale)}</span>
                )}
                <button type="button" className={styles.iconButton} aria-label={t("nextMonth")}
                    disabled={!!maxMonth && month >= maxMonth} onClick={() => onMonth(clamp(addMonths(month, 1)))}>
                    <ChevronRight size={20} aria-hidden="true" />
                </button>
            </div>
            <table aria-label={fmtMonth(month, locale)} className={styles.grid}>
                <thead>
                    <tr>
                        {weekdays(t("weekdayLetters"), locale).map(([ short, full ]) => (
                            <th key={full} scope="col" abbr={full} aria-label={full} className={styles.weekday}>{short}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                {weeks.map((week, w) => (
                    <tr key={w}>
                        {week.map((day, d) => (
                            <td key={day ?? `blank-${w}-${d}`} className={styles.dayCell}>
                                {day && (
                                    <button type="button" className={styles.day}
                                        disabled={isDisabled?.(day) ?? false}
                                        data-day={day}
                                        data-autofocus={autoFocus && day === tabDay ? "" : undefined}
                                        tabIndex={day === tabDay ? 0 : -1}
                                        onKeyDown={(e) => onDayKey(e, day)}
                                        aria-pressed={day === selected}
                                        aria-current={day === today ? "date" : undefined}
                                        aria-label={fmtDayLabel(day, locale)}
                                        onClick={() => onSelect(day)}>
                                        {Number(day.slice(8))}
                                    </button>
                                )}
                            </td>
                        ))}
                    </tr>
                ))}
                </tbody>
            </table>
        </div>
    );
}
