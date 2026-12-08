import { AppointmentDuration } from "@/src/types/Appointment";
import { REMINDER_TYPE_CONFIG, RELATIVE_REMINDER_TYPES, CLOCK_REMINDER_TYPES, ReminderType } from "@/src/types/Reminder";
import { displayLocale } from "@/src/i18n/displayLocale";

/*
 * Provider-side times are shown in the provider's timezone (`user.timezone`), not the browser's, so the
 * Portal agrees with the server (reminders, day filters) wherever the provider's device happens to be.
 * AuthContext sets it whenever the user loads or changes. React components read it with
 * `useDisplayTimezone()` (re-renders on change) and pass it explicitly; the helpers below only default to it
 * for non-React callers. Until it is set (login page, unit tests) the browser's zone is used.
 */
let displayTimezone: string | undefined;
const displayTimezoneListeners = new Set<() => void>();

function isValidTimezone(timezone: string): boolean {
    try {
        new Intl.DateTimeFormat("en-US", { timeZone: timezone });
        return true;
    } catch {
        return false;
    }
}

/**
 * Sets the display timezone. An invalid identifier (legacy row, typo) falls back to the browser's zone instead
 * of making every formatter throw `RangeError`; `onInvalid` lets the caller report it.
 */
function setDisplayTimezone(timezone: string | null | undefined, onInvalid?: (timezone: string) => void): void {
    let next = timezone || undefined;
    if (next && !isValidTimezone(next)) {
        onInvalid?.(next);
        next = undefined;
    }
    if (next === displayTimezone) return;
    displayTimezone = next;
    displayTimezoneListeners.forEach((listener) => listener());
}

function subscribeDisplayTimezone(listener: () => void): () => void {
    displayTimezoneListeners.add(listener);
    return () => displayTimezoneListeners.delete(listener);
}

function browserTimezone(): string {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function getDisplayTimezone(): string {
    return displayTimezone ?? browserTimezone();
}

function fmtTimezoneLabel(timezone: string = getDisplayTimezone()): string {
    const city = timezone.split("/").pop()?.replace(/_/g, " ") ?? timezone;
    const offset = new Intl.DateTimeFormat("en-US", { timeZone: timezone, timeZoneName: "shortOffset" })
        .formatToParts(new Date())
        .find((p) => p.type === "timeZoneName")?.value;
    return offset ? `${city} (${offset})` : city;
}

function fmtTimestamp(iso: string | undefined, timezone?: string, locale = displayLocale()): string {
    return fmtDateTime(iso, timezone, locale);
}

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** Intl separates "p. m." and the like with no-break spaces; the UI writes plain ones. */
const plainSpaces = (text: string) => text.replace(/[\u00a0\u2009\u202f]/g, " ");

function fmtHourLabel(hour: number, locale = displayLocale()): string {
    return plainSpaces(new Date(Date.UTC(2000, 0, 1, hour)).toLocaleTimeString(locale, { hour: "numeric", timeZone: "UTC" }));
}

function fmtMonthLabel(month: number, year: number, locale = displayLocale()): string {
    return capitalize(new Date(Date.UTC(year, month, 15)).toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" }));
}

/** Wall-clock days of the week view, written as one range ("9–15 de noviembre de 2026"). */
function fmtWeekRange(start: Date, end: Date, locale = displayLocale()): string {
    const utc = (d: Date) => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    return plainSpaces(new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
        .formatRange(utc(start), utc(end)));
}

function fmtDateTime(iso: string | undefined, timezone?: string, locale = displayLocale()): string {
    if (!iso) return "Invalid Date"
    return new Date(iso).toLocaleString(locale, {
        timeZone: timezone ?? getDisplayTimezone(),
        day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
    });
}

function fmtDateTimeSeconds(iso: string | undefined, timezone?: string, locale = displayLocale()): string {
    if (!iso) return "Invalid Date"
    return new Date(iso).toLocaleString(locale, {
        timeZone: timezone ?? getDisplayTimezone(),
        day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit"
    });
}

const fmtDatePlusOneHour = (isoStr: string): string => {
  const date = new Date(isoStr);
  date.setTime(date.getTime() + 60 * 60 * 1000);
  return date.toISOString();
};

function fmtDate(d: string | undefined, timezone?: string, locale = displayLocale()): string {
    if (!d) return "Invalid Date"

    return new Date(toInstant(d, timezone)).toLocaleDateString(locale, {
        timeZone: timezone ?? getDisplayTimezone(),
        day: "numeric", month: "long", year: "numeric",
    });
}

function fmtShortDate(d: string | undefined, timezone?: string, locale = displayLocale()): string {
    if (!d) return "Invalid Date"

    return new Date(toInstant(d, timezone)).toLocaleDateString(locale, {
        timeZone: timezone ?? getDisplayTimezone(),
        day: "numeric", month: "short", year: "numeric",
    });
}

function fmtDatePlusOneDay(d: string | undefined, timezone?: string, locale = displayLocale()): string {
    if (!d) return "Invalid Date"

    const [ y, m, day ] = todayFormattedString(timezone, new Date(toInstant(d, timezone))).split("-").map(Number);
    const next = new Date(Date.UTC(y, m - 1, day + 1, 12));

    return next.toLocaleDateString(locale, {
        timeZone: "UTC",
        day: "numeric", month: "long", year: "numeric",
    });
}

function fmtTime(d: string | undefined, timezone?: string, locale = displayLocale()): string {
    if (!d) return "Invalid Date"
    return new Date(d).toLocaleTimeString(locale, {
        timeZone: timezone ?? getDisplayTimezone(),
        hour: "2-digit",
        minute: "2-digit",
    });
}

/**
 * Age in whole years on today's date in the display timezone. The birth date is a calendar day (see
 * `calendarDayOf`), so it is compared as Y/M/D parts, never through `Date` getters. Returns null if invalid.
 */
function getAge(birthDate: string | undefined | null, timezone?: string): number | null {
    const birth = calendarDayOf(birthDate);
    if (!birth) return null;
    const [ by, bm, bd ] = birth.split("-").map(Number);
    const [ ty, tm, td ] = todayFormattedString(timezone).split("-").map(Number);
    let age = ty - by;
    if (tm < bm || (tm === bm && td < bd)) age--;
    return age;
}

function fmtDateWeekDay(d: string | undefined, timezone?: string, locale = displayLocale()): string {
    if (!d) return "Invalid Date"
    return new Date(toInstant(d, timezone)).toLocaleDateString(locale, {
        timeZone: timezone ?? getDisplayTimezone(),
        weekday: "short", day: "numeric", month: "short", year: "numeric",
    });
}


/** UTC instant as a wall-clock "YYYY-MM-DDTHH:mm" string in the display timezone. */
function isoToLocal(iso: string, timezone?: string): string {
    return toWallClock(iso, timezone).slice(0, 16);
}

/** How far an instant is from now, in words: "dentro de 5 min", "hace 3 h", "pasado mañana". */
function fmtRelative(d: string | undefined, locale = displayLocale()): string {
    if (!d) return "Invalid Date"
    const diff = new Date(d).getTime() - Date.now();
    const abs = Math.abs(diff);
    const sign = diff < 0 ? -1 : 1;
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" });
    if (abs < 60_000) return rtf.format(0, "second");
    if (abs < 3_600_000) return plainSpaces(rtf.format(sign * Math.round(abs / 60_000), "minute"));
    if (abs < 86_400_000) return plainSpaces(rtf.format(sign * Math.round(abs / 3_600_000), "hour"));
    return plainSpaces(rtf.format(sign * Math.round(abs / 86_400_000), "day"));
}

function todayString(timezone?: string, locale = displayLocale()): string {
    return new Date().toLocaleDateString(locale, {
        timeZone: timezone ?? getDisplayTimezone(),
        weekday: "long", year: "numeric", month: "long", day: "numeric",
    });
}

function todayFormattedString(timezone?: string, at: Date = new Date()): string {
    return zonedDateTimeParts(at, timezone).dateStr;
}

const zonedFormatters = new Map<string, Intl.DateTimeFormat>();

function zonedFormatter(timezone: string): Intl.DateTimeFormat {
    let formatter = zonedFormatters.get(timezone);
    if (!formatter) {
        formatter = new Intl.DateTimeFormat("en-US", {
            timeZone: timezone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hourCycle: "h23",
        });
        zonedFormatters.set(timezone, formatter);
    }
    return formatter;
}

/** Wall-clock date (YYYY-MM-DD), hour, minute and second of an instant in `timezone` (display zone if omitted). */
function zonedDateTimeParts(
    at: Date | string,
    timezone?: string,
): { dateStr: string; hour: number; minute: number; second: number } {
    const parts = zonedFormatter(timezone ?? getDisplayTimezone()).formatToParts(new Date(at));
    const values = Object.fromEntries(parts.map(({ type, value }) => [ type, value ]));
    return {
        dateStr: `${values.year}-${values.month}-${values.day}`,
        hour: Number(values.hour),
        minute: Number(values.minute),
        second: Number(values.second),
    };
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Wall-clock "YYYY-MM-DDTHH:mm:ss" of a value in the display timezone. A date-only "YYYY-MM-DD" is already a
 * wall date and is returned at midnight. Feeds the pickers, which hold wall time as UTC-mode dayjs.
 */
function toWallClock(value: string | Date, timezone?: string): string {
    if (typeof value === "string" && DATE_ONLY.test(value)) return `${value}T00:00:00`;
    const { dateStr, hour, minute, second } = zonedDateTimeParts(value, timezone);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${dateStr}T${pad(hour)}:${pad(minute)}:${pad(second)}`;
}

/** Inverse of `toWallClock`: a wall-clock "YYYY-MM-DDTHH:mm[:ss]" in the display timezone to a UTC ISO string. */
function fromWallClock(wall: string, timezone?: string): string {
    const [ dateStr, time = "00:00:00" ] = wall.split("T");
    return localDateTimeToUtc(dateStr, time.length === 5 ? `${time}:00` : time, timezone ?? getDisplayTimezone());
}

/** A date-only "YYYY-MM-DD" means midnight in the display timezone; anything else is already an instant. */
function toInstant(value: string, timezone?: string): string {
    return DATE_ONLY.test(value) ? fromWallClock(value, timezone) : value;
}

/*
 * Calendar days (birth dates, evolution-note dates) are not instants: they are stored as UTC midnight
 * ("YYYY-MM-DDT00:00:00.000Z", the Server only accepts ISO datetimes) and read back by their UTC date, never
 * through a timezone.
 */

/** A "YYYY-MM-DD" calendar day as the stored UTC-midnight ISO string. */
function calendarDayToIso(day: string): string {
    return `${day}T00:00:00.000Z`;
}

/** The "YYYY-MM-DD" calendar day of a stored value ("YYYY-MM-DD" or UTC-midnight ISO), or null if invalid. */
function calendarDayOf(value: string | null | undefined): string | null {
    if (!value) return null;
    const day = value.slice(0, 10);
    return DATE_ONLY.test(day) && !Number.isNaN(Date.parse(`${day}T00:00:00Z`)) ? day : null;
}

/**
 * Formats a calendar day, e.g. "1 de mayo de 1990" (or "viernes, 1 de mayo" with `weekday` and no `year`),
 * independent of any timezone.
 */
function fmtCalendarDay(
    value: string | null | undefined,
    { weekday = false, year = true, locale = displayLocale() }: { weekday?: boolean; year?: boolean; locale?: string } = {},
): string {
    const day = calendarDayOf(value);
    if (!day) return "Invalid Date";
    return new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, {
        timeZone: "UTC",
        ...(weekday ? { weekday: "long" } : {}),
        day: "numeric", month: "long",
        ...(year ? { year: "numeric" } : {}),
    });
}

function addCalendarDays(day: string, days: number): string {
    const [ y, m, d ] = day.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** The calendar day after a "YYYY-MM-DD" day. */
function nextCalendarDay(day: string): string {
    return addCalendarDays(day, 1);
}

/** January first, capitalized: "Enero", "January", "Janvier". */
function monthNames(locale = displayLocale()): string[] {
    return Array.from({ length: 12 }, (_, month) =>
        capitalize(new Date(Date.UTC(2024, month, 15)).toLocaleDateString(locale, { month: "long", timeZone: "UTC" })));
}

/** Monday first, short and capitalized: "Lun", "Mon", "Lun.". */
function weekdayShortNames(locale = displayLocale()): string[] {
    return Array.from({ length: 7 }, (_, i) =>
        capitalize(new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" })));
}


/** Converts a wall-clock date/time in `timezone` to a UTC ISO string. */
function localDateTimeToUtc(dateStr: string, time: string, timezone: string = getDisplayTimezone()): string {
  const target = Date.parse(`${dateStr}T${time}Z`);
  const milliseconds = target % 1000;
  const wallTime = target - milliseconds;
  let utc = wallTime;
  const formatter = zonedFormatter(timezone);

  for (let i = 0; i < 3; i++) {
    const parts = Object.fromEntries(
      formatter.formatToParts(new Date(utc)).map(({ type, value }) => [ type, value ]),
    );
    const localAsUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second),
    );
    utc += wallTime - localAsUtc;
  }

  return new Date(utc + milliseconds).toISOString();
}

function isReminderTypeFeasible(date: string, reminderType: ReminderType, timezone?: string): boolean {
    if (reminderType === ReminderType.NONE || reminderType === ReminderType.IMMEDIATE || reminderType === ReminderType.MANUAL) return true;
    if (!date) return false;

    const start = new Date(date).getTime();
    const sendAt = new Date(getReminderSendAt(date, reminderType, timezone)).getTime();
    // Must still be in the future and go out before the appointment starts.
    return sendAt > Date.now() && sendAt < start;
}


function getReminderSendAt(date: string, reminderType: ReminderType, timezone?: string): string {
    if (RELATIVE_REMINDER_TYPES.includes(reminderType)) {
        return new Date(new Date(date).getTime() - REMINDER_TYPE_CONFIG[ reminderType ].offsetMs).toISOString();
    }
    const clock = REMINDER_TYPE_CONFIG[ reminderType ].clock;
    if (clock) {
        // Clock times are wall-clock times in the user's timezone, not the browser's.
        const tz = timezone ?? getDisplayTimezone();
        const [y, m, day] = todayFormattedString(tz, new Date(date)).split("-").map(Number);
        const target = new Date(Date.UTC(y, m - 1, day - clock.daysBefore)).toISOString().slice(0, 10);
        const hh = String(clock.hour).padStart(2, "0");
        const mm = String(clock.minute).padStart(2, "0");
        return localDateTimeToUtc(target, `${hh}:${mm}:00.000`, tz);
    }
    return date;
}


function getDuration(startAt: string | undefined, endAt: string | undefined): AppointmentDuration {
    if (!startAt || !endAt) return AppointmentDuration.MIN_60; //default

    const diff = (new Date(endAt).getTime() - new Date(startAt).getTime()) / 60000;
    if (diff === 45) return AppointmentDuration.MIN_45;
    if (diff === 50) return AppointmentDuration.MIN_50;
    if (diff === 60) return AppointmentDuration.MIN_60;
    if (diff === 90) return AppointmentDuration.MIN_90;

    return AppointmentDuration.MIN_60; //default
}

function appointmentDurationMinutes(duration: AppointmentDuration): number {
    return duration === AppointmentDuration.MIN_45 ? 45 : duration === AppointmentDuration.MIN_50 ? 50 : duration === AppointmentDuration.MIN_60 ? 60 : 90;
}

function getAppointmentEndTime(startAt: string, duration: AppointmentDuration): string {
    const start = new Date(startAt);
    return new Date(start.getTime() + appointmentDurationMinutes(duration) * 60000).toISOString();
}

/** Tomorrow at `time` ("HH:mm:ss") in the display timezone. */
function getTomorrowAt(time: string, timezone?: string): string {
    const [ y, m, d ] = todayFormattedString(timezone).split("-").map(Number);
    const tomorrow = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
    return localDateTimeToUtc(tomorrow, time, timezone ?? getDisplayTimezone());
}

function getDate(date: string): string {
    return date.slice(0, 10);
}

function getReminderType(startAt: string, sendAt: string, timezone?: string): ReminderType {
    const diff = (new Date(startAt).getTime() - new Date(sendAt).getTime());
    const preset = RELATIVE_REMINDER_TYPES.find((t) => REMINDER_TYPE_CONFIG[ t ].offsetMs === diff);
    const clockPreset = CLOCK_REMINDER_TYPES.find((t) => getReminderSendAt(startAt, t, timezone) === new Date(sendAt).toISOString());
    if (clockPreset) return clockPreset;
    return preset ?? ReminderType.MANUAL;
}

function easterSunday(year: number): Date {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31) - 1;
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(year, month, day);
}

function nextMonday(date: Date): Date {
    const d = new Date(date);
    const dow = d.getDay();
    if (dow === 1) return d;
    const diff = dow === 0 ? 1 : 8 - dow;
    d.setDate(d.getDate() + diff);
    return d;
}

function addDays(date: Date, days: number): Date {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
}

function dateToStr(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type ColombianHolidayKey =
    | "newYear" | "labourDay" | "independenceDay" | "battleOfBoyaca" | "immaculateConception" | "christmas"
    | "epiphany" | "saintJoseph" | "saintsPeterAndPaul" | "assumption" | "columbusDay" | "allSaints"
    | "cartagenaIndependence" | "maundyThursday" | "goodFriday" | "ascension" | "corpusChristi" | "sacredHeart";

/** `key` names the holiday in the `Calendar.holidays` messages. */
interface ColombianHoliday { date: string; key: ColombianHolidayKey; }

function getColombianHolidays(year: number): ColombianHoliday[] {
    const easter = easterSunday(year);
    const fixed: [ number, number, ColombianHolidayKey ][] = [
        [ 0, 1, "newYear" ],
        [ 4, 1, "labourDay" ],
        [ 6, 20, "independenceDay" ],
        [ 7, 7, "battleOfBoyaca" ],
        [ 11, 8, "immaculateConception" ],
        [ 11, 25, "christmas" ],
    ];
    const emiliani: [ number, number, ColombianHolidayKey ][] = [
        [ 0, 6, "epiphany" ],
        [ 2, 19, "saintJoseph" ],
        [ 5, 29, "saintsPeterAndPaul" ],
        [ 7, 15, "assumption" ],
        [ 9, 12, "columbusDay" ],
        [ 10, 1, "allSaints" ],
        [ 10, 11, "cartagenaIndependence" ],
    ];
    const easterBased: [ number, ColombianHolidayKey, boolean ][] = [
        [ -3, "maundyThursday", false ],
        [ -2, "goodFriday", false ],
        [ 43, "ascension", true ],
        [ 64, "corpusChristi", true ],
        [ 71, "sacredHeart", true ],
    ];

    const holidays: ColombianHoliday[] = [];

    for (const [ m, d, key ] of fixed) {
        holidays.push({ date: dateToStr(new Date(year, m, d)), key });
    }
    for (const [ m, d, key ] of emiliani) {
        holidays.push({ date: dateToStr(nextMonday(new Date(year, m, d))), key });
    }
    for (const [ offset, key, toMonday ] of easterBased) {
        const d = addDays(easter, offset);
        holidays.push({ date: dateToStr(toMonday ? nextMonday(d) : d), key });
    }

    return holidays;
}

/** Zones offered in settings: Latin America, then the United States and Canada, then Europe. */
const COMMON_TIMEZONES = [
    "America/Bogota", "America/Lima", "America/Guayaquil", "America/Caracas", "America/La_Paz", "America/Santiago",
    "America/Sao_Paulo", "America/Argentina/Buenos_Aires", "America/Mexico_City",
    "America/New_York", "America/Toronto", "America/Chicago", "America/Winnipeg", "America/Denver", "America/Edmonton",
    "America/Phoenix", "America/Los_Angeles", "America/Vancouver", "America/Halifax", "America/St_Johns",
    "America/Anchorage", "Pacific/Honolulu",
    "Europe/Madrid", "Europe/London", "UTC",
] as const;

/** "Hora del Pacífico — Vancouver": the zone's generic name in the language, then the city of its id. */
function timezoneLabel(timezone: string, locale = displayLocale()): string {
    if (timezone === "UTC") return "UTC";
    const name = new Intl.DateTimeFormat(locale, { timeZone: timezone, timeZoneName: "longGeneric" })
        .formatToParts(new Date()).find((part) => part.type === "timeZoneName")?.value ?? timezone;
    const city = timezone.split("/").pop()!.replace(/_/g, " ");
    return `${capitalize(name)} — ${city}`;
}

enum RelativeTime {
    UPCOMING = "upcoming",
    PAST = "past",
    ALL = "all"
}

function fmtSendTime(startAt: string, type: ReminderType, timezone?: string, locale = displayLocale()): string {
  if (!startAt) return "";
  return new Date(getReminderSendAt(startAt, type, timezone)).toLocaleString(locale, {
    timeZone: timezone ?? getDisplayTimezone(),
    weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  });
}

export {
    addDays,
    fmtDate,
    fmtShortDate,
    fmtTime,
    fmtDateTime,
    fmtDateWeekDay,
    fmtDatePlusOneDay,
    fmtDatePlusOneHour,
    fmtRelative,
    capitalize,
    fmtTimestamp,
    fmtDateTimeSeconds,
    fmtSendTime,
    localDateTimeToUtc,
    getDate,
    appointmentDurationMinutes,
    getAppointmentEndTime,
    getDuration,
    getReminderSendAt,
    getReminderType,
    getTomorrowAt,
    fmtHourLabel,
    fmtMonthLabel,
    fmtWeekRange,
    isoToLocal,
    isReminderTypeFeasible,
    todayString,
    todayFormattedString,
    zonedDateTimeParts,
    toWallClock,
    fromWallClock,
    setDisplayTimezone,
    subscribeDisplayTimezone,
    isValidTimezone,
    calendarDayToIso,
    calendarDayOf,
    fmtCalendarDay,
    nextCalendarDay,
    addCalendarDays,
    getDisplayTimezone,
    browserTimezone,
    fmtTimezoneLabel,
    getColombianHolidays,
    getAge,
    monthNames,
    weekdayShortNames,
    COMMON_TIMEZONES,
    timezoneLabel,
    RelativeTime,
};

export type { ColombianHoliday, ColombianHolidayKey };
