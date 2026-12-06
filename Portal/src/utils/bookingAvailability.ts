import { AvailabilityRule, MAX_AVAILABILITY_RULES } from "@/src/types/Booking";

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SLUG_MIN_LENGTH = 3;
export const SLUG_MAX_LENGTH = 40;

/** ISO weekdays, Monday first. */
export const WEEKDAYS: readonly number[] = [ 1, 2, 3, 4, 5, 6, 7 ];

/** A weekday's name in the locale, lowercase as it reads mid-sentence ("miércoles", "Wednesday"). */
export function weekdayName(weekday: number, locale: string): string {
    return new Date(Date.UTC(2024, 0, weekday)).toLocaleDateString(locale, { weekday: "long", timeZone: "UTC" });
}

/** A validation problem as a `Booking.problems` key; the component words it. */
export interface BookingProblem {
    key: "slugTooShort" | "slugTooLong" | "slugPattern" | "tooManyRules" | "step" | "endAfterStart" | "overlap";
    values?: Record<string, number>;
}

export const MINUTES_PER_DAY = 1440;
const MINUTE_STEP = 5;

export function slugError(slug: string): BookingProblem | null {
    if (slug.length < SLUG_MIN_LENGTH) return { key: "slugTooShort", values: { min: SLUG_MIN_LENGTH } };
    if (slug.length > SLUG_MAX_LENGTH) return { key: "slugTooLong", values: { max: SLUG_MAX_LENGTH } };
    if (!SLUG_PATTERN.test(slug)) return { key: "slugPattern" };
    return null;
}

export function minutesToTime(minutes: number): string {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function timeToMinutes(value: string, asEnd = false): number | null {
    const match = /^(\d{2}):(\d{2})$/.exec(value);
    if (!match) return null;
    const h = Number(match[ 1 ]);
    const m = Number(match[ 2 ]);
    if (h > 24 || m > 59 || (h === 24 && m > 0)) return null;
    const total = h * 60 + m;
    return asEnd && total === 0 ? MINUTES_PER_DAY : total;
}

export function sortRules(rules: AvailabilityRule[]): AvailabilityRule[] {
    return [ ...rules ].sort((a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute);
}

export function availabilityError(rules: AvailabilityRule[]): BookingProblem | null {
    if (rules.length > MAX_AVAILABILITY_RULES) {
        return { key: "tooManyRules", values: { max: MAX_AVAILABILITY_RULES } };
    }
    for (const r of rules) {
        if (r.startMinute % MINUTE_STEP !== 0 || r.endMinute % MINUTE_STEP !== 0) {
            return { key: "step" };
        }
        if (r.startMinute < 0 || r.endMinute > MINUTES_PER_DAY || r.endMinute <= r.startMinute) {
            return { key: "endAfterStart" };
        }
    }
    const sorted = sortRules(rules);
    for (let i = 1; i < sorted.length; i++) {
        const prev = sorted[ i - 1 ];
        const cur = sorted[ i ];
        if (cur.weekday === prev.weekday && cur.startMinute < prev.endMinute) {
            return { key: "overlap", values: { weekday: cur.weekday } };
        }
    }
    return null;
}
