"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { useTranslations } from "next-intl";
import { useHistoryOverlay } from "@/src/hooks/useHistoryOverlay";
import type { PublicSlot } from "@/src/types/PublicBooking";
import { fmtTime } from "@/src/utils/TimeUtils";
import { fmtDayParts, lastDayOfMonth, monthOf } from "@/src/utils/publicBooking";
import { MonthCalendar } from "./MonthCalendar";
import { ErrorState } from "./PublicStates";
import { PublicSheet } from "./PublicSheet";
import type { SlotChooserState } from "./useSlotChooser";
import styles from "./SlotChooser.module.css";

const SKELETON_TIMES = 4;

/** A strip of open days on phones or a month calendar on desktop, then the day's times. */
export function SlotChooser({ picker }: { picker: SlotChooserState }) {
    const { today, lastDate, openDays, day, slot, loading, error, retry, notice, timezone } = picker;
    const t = useTranslations("PublicBooking.slots");
    const calendarSheet = useHistoryOverlay("calendar");
    const [ monthChoice, setMonthChoice ] = useState<string | null>(null);
    const noticeRef = useRef<HTMLParagraphElement>(null);
    const month = monthChoice ?? monthOf(day?.date ?? today);

    useEffect(() => {
        if (notice) noticeRef.current?.focus();
    }, [ notice ]);

    const goToMonth = (next: string) => {
        setMonthChoice(next);
        picker.loadThrough(lastDayOfMonth(next));
    };
    const calendar = (onSelect: (date: string) => void) => (
        <MonthCalendar month={month} openDays={openDays} selected={day?.date} today={today} lastDate={lastDate} loading={loading}
            onSelect={onSelect} onMonth={goToMonth} />
    );

    const nothingYet = openDays.length === 0;
    return (
        <div className={styles.chooser}>
            {notice && <p ref={noticeRef} tabIndex={-1} className={styles.notice} role="alert">{notice}</p>}
            {error && <ErrorState error={error} onRetry={retry} inline />}
            {!error && nothingYet && loading && <TimesSkeleton />}
            {!error && nothingYet && !loading && (
                <div className={styles.empty}>
                    <p className={styles.muted}>{t("none")}</p>
                    {picker.hasMore && <button type="button" className="btn-secondary" onClick={picker.loadMore}>{t("searchLater")}</button>}
                </div>
            )}
            {!nothingYet && (
                <>
                    <div className={styles.pickDay}>
                        <div className={styles.phoneDays}>
                            <div className={styles.stripHead}>
                                <p className={styles.label}>{t("pickDay")}</p>
                                <button type="button" className={styles.calendarLink} onClick={calendarSheet.show}>
                                    <CalendarDays size={16} aria-hidden="true" />{t("seeCalendar")}
                                </button>
                            </div>
                            <div className={styles.strip} role="group" aria-label={t("openDays")}>
                                {openDays.map((date) => {
                                    const { weekday, dayNumber, full } = fmtDayParts(date);
                                    return (
                                        <button key={date} type="button" className={styles.day} aria-pressed={date === day?.date} aria-label={full}
                                            onClick={() => picker.chooseDay(date)}>
                                            <span className={styles.dayWeekday}>{weekday}</span>
                                            <span className={styles.dayNumber}>{dayNumber}</span>
                                        </button>
                                    );
                                })}
                            </div>
                            {picker.hasMore && (
                                <button type="button" className={styles.moreDays} disabled={loading} onClick={picker.loadMore}>{t("moreDates")}</button>
                            )}
                        </div>
                        <div className={styles.desktopCalendar}>{calendar(picker.chooseDay)}</div>
                        {day && (
                            <div className={styles.dayTimes}>
                                <TimeGroup title={t("morning")} slots={day.morning} timezone={timezone} selected={slot?.startUtc} onSelect={picker.pick} />
                                <TimeGroup title={t("afternoon")} slots={day.afternoon} timezone={timezone} selected={slot?.startUtc} onSelect={picker.pick} />
                            </div>
                        )}
                    </div>
                </>
            )}
            {calendarSheet.open && (
                <PublicSheet title={t("calendar")} onClose={calendarSheet.hide}>
                    <div className={styles.sheetCalendar}>
                        {calendar((date) => { picker.chooseDay(date); calendarSheet.hide(); })}
                    </div>
                </PublicSheet>
            )}
        </div>
    );
}

interface TimeGroupProps {
    title: string;
    slots: PublicSlot[];
    timezone: string;
    selected: string | undefined;
    onSelect: (startUtc: string) => void;
}

function TimeGroup({ title, slots, timezone, selected, onSelect }: TimeGroupProps) {
    if (slots.length === 0) return null;
    return (
        <div>
            <p className={styles.label}>{title}</p>
            <ul className={styles.times} aria-label={title}>
                {slots.map((s) => (
                    <li key={s.startUtc}>
                        <button type="button" className={styles.time} aria-pressed={s.startUtc === selected} onClick={() => onSelect(s.startUtc)}>
                            {fmtTime(s.startUtc, timezone)}
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function TimesSkeleton() {
    const t = useTranslations("PublicBooking.slots");
    return (
        <div className={styles.times} aria-busy="true" aria-label={t("loadingTimes")}>
            {Array.from({ length: SKELETON_TIMES }, (_, i) => <div key={i} className={`skeleton-bar ${styles.timeSkeleton}`} />)}
        </div>
    );
}
