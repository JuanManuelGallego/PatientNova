import { useMemo } from "react";
import { useTranslations } from "next-intl";
import {
  fmtMonthLabel,
  fmtWeekRange,
  getColombianHolidays,
  addDays,
} from "@/src/utils/TimeUtils";
import { Appointment } from "@/src/types/Appointment";
import { BlockedTime } from "@/src/types/BlockedTime";
import { ViewMode } from "./types";
import { computeHourRange, eventDays, toDateStr, type HeldSlot } from "./constants";

const NO_HOLDS: HeldSlot[] = [];

interface UseCalendarDataArgs {
  calYear: number;
  calMonth: number;
  weekStart: Date;
  viewMode: ViewMode;
  appointments: Appointment[];
  blockedTimes: BlockedTime[];
  /** Slots held by pending booking requests (dashed "Pendiente de revisión"). */
  holds?: HeldSlot[];
  /** Provider timezone: events are placed on the day/hour they fall on there, matching the fetch window. */
  timezone?: string;
}

export function useCalendarData({
  calYear,
  calMonth,
  weekStart,
  viewMode,
  appointments,
  blockedTimes,
  holds = NO_HOLDS,
  timezone,
}: UseCalendarDataArgs) {
  const tHolidays = useTranslations("Calendar.holidays");
  const { daysInMonth, startOffset, rows } = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1);
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;
    const rows = Math.ceil((startOffset + daysInMonth) / 7);
    return { daysInMonth, startOffset, rows };
  }, [ calYear, calMonth ]);

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [ weekStart ],
  );

  const weekLabel = useMemo(() => {
    const end = addDays(weekStart, 6);
    return fmtWeekRange(weekStart, end);
  }, [ weekStart ]);

  const apptByDate = useMemo(() => {
    const map: Record<string, Appointment[]> = {};
    for (const a of appointments) {
      for (const date of eventDays(a.startAt, a.endAt, timezone)) {
        (map[ date ] ??= []).push(a);
      }
    }
    return map;
  }, [ appointments, timezone ]);

  const blockedByDate = useMemo(() => {
    const map: Record<string, BlockedTime[]> = {};
    for (const bt of blockedTimes) {
      for (const date of eventDays(bt.startTimeUtc, bt.endTimeUtc, timezone)) {
        (map[ date ] ??= []).push(bt);
      }
    }
    return map;
  }, [ blockedTimes, timezone ]);

  const holdByDate = useMemo(() => {
    const map: Record<string, HeldSlot[]> = {};
    for (const h of holds) {
      for (const date of eventDays(h.startAt, h.endAt, timezone)) {
        (map[ date ] ??= []).push(h);
      }
    }
    return map;
  }, [ holds, timezone ]);

  const weekFirstYear = weekStart.getFullYear();
  const weekLastYear = addDays(weekStart, 6).getFullYear();
  const holidayMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const year of new Set([ calYear, weekFirstYear, weekLastYear ])) {
      for (const h of getColombianHolidays(year)) map[ h.date ] = tHolidays(h.key);
    }
    return map;
  }, [ calYear, weekFirstYear, weekLastYear, tHolidays ]);

  const cellDate = (cell: number): string | null => {
    const day = cell - startOffset + 1;
    if (day < 1 || day > daysInMonth) return null;
    return `${calYear}-${String(calMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  };

  const navLabel =
    viewMode === ViewMode.Month
      ? fmtMonthLabel(calMonth, calYear)
      : weekLabel

  const hourRange = useMemo(() => {
    if (viewMode === ViewMode.Week) {
      const weekAppts = weekDays.flatMap((d) => apptByDate[ toDateStr(d) ] ?? []);
      const weekBlocked = weekDays.flatMap((d) => blockedByDate[ toDateStr(d) ] ?? []);
      const weekHolds = weekDays.flatMap((d) => holdByDate[ toDateStr(d) ] ?? []);
      return computeHourRange(weekAppts, weekBlocked, timezone, weekHolds);
    }
    return computeHourRange([]);
  }, [viewMode, weekDays, apptByDate, blockedByDate, holdByDate, timezone]);

  return {
    daysInMonth,
    startOffset,
    rows,
    weekDays,
    weekLabel,
    apptByDate,
    blockedByDate,
    holdByDate,
    holidayMap,
    cellDate,
    navLabel,
    hourRange,
  };
}
