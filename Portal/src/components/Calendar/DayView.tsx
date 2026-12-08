import Image from "next/image";
import { flagUrl } from "@/src/components/CountryCodeInput";
import { ApptChip } from "./ApptChip";
import { BlockedTimeBlock } from "./BlockedTimeBlock";
import { HOUR_HEIGHT, layoutDayAppointments, layoutBlockedTimes } from "./constants";
import { fmtHourLabel, localDateTimeToUtc, todayFormattedString, zonedDateTimeParts } from "@/src/utils/TimeUtils";
import { calendarStyles } from "./styles";
import { DayViewProps } from "./types";
import { useTranslations } from "next-intl";

export function DayView({
  timezone,
  dayDate,
  apptByDate,
  blockedByDate,
  holidayMap,
  loading,
  hourRange,
  onViewAppt,
  onCreateAt,
  onSelectBlockedTime,
}: DayViewProps) {
  const t = useTranslations("Calendar");
  const dayAppts = apptByDate[ dayDate ] ?? [];
  const holiday = holidayMap[ dayDate ];
  const isToday = dayDate === todayFormattedString(timezone);
  const { hours, firstHour, lastHour } = hourRange;

  const now = zonedDateTimeParts(new Date(), timezone);
  const nowMin = now.hour * 60 + now.minute;
  const showNow = isToday && nowMin >= firstHour * 60 && nowMin <= (lastHour + 1) * 60;
  const nowTop = ((nowMin - firstHour * 60) / 60) * HOUR_HEIGHT;

  const positioned = layoutDayAppointments(dayAppts, firstHour, timezone, dayDate);

  return (
    <div style={{ overflowX: "hidden", position: "relative" }}>
      {holiday && (
        <div
          className="cal-holiday-label"
          style={{ padding: "6px 16px", marginBottom: 4 }}
        >
          <Image
            className="phone-input-flag"
            src={flagUrl("co")}
            alt={t("colombia")}
            width={20}
            height={15}
          />{" "}
          {holiday}
        </div>
      )}
      <div
        style={{
          display: "flex",
          opacity: loading ? 0.5 : 1,
          transition: "opacity 0.15s",
          pointerEvents: loading ? "none" : "auto",
        }}
      >
        <div style={{ width: 64, flexShrink: 0 }}>
          {hours.map((hour) => (
            <div
              key={`lbl-${hour}`}
              style={{
                ...calendarStyles.dayTimeLabel,
                height: HOUR_HEIGHT,
                borderTop: "1px solid var(--c-gray-100)",
                boxSizing: "border-box",
              }}
            >
              {fmtHourLabel(hour)}
            </div>
          ))}
        </div>

        <div
          style={{
            flex: 1,
            position: "relative",
            borderLeft: "1px solid var(--c-gray-100)",
            minWidth: 0,
          }}
        >
          {hours.map((hour) => (
            <div
              key={`bg-${hour}`}
              style={{
                height: HOUR_HEIGHT,
                borderTop: "1px solid var(--c-gray-100)",
                boxSizing: "border-box",
              }}
            />
          ))}
          <div
            style={{ position: "absolute", inset: 0, cursor: "pointer" }}
            onClick={(e) => {
              const y = e.nativeEvent.offsetY;
              const hour = firstHour + Math.floor(y / HOUR_HEIGHT);
              onCreateAt(localDateTimeToUtc(dayDate, `${String(hour).padStart(2, "0")}:00:00`, timezone));
            }}
            title={t("newAppointment")}
          />
          {positioned.map((p) => (
            <ApptChip
              key={p.a.id}
              a={p.a}
              onViewAppt={onViewAppt}
              style={{
                position: "absolute",
                top: p.top,
                height: p.height,
                left: `${p.left}%`,
                width: `calc(${p.width}% - 6px)`,
                zIndex: 1,
              }}
            />
          ))}
          {layoutBlockedTimes(blockedByDate[ dayDate ] ?? [], firstHour, timezone, dayDate).map((p) => (
            <BlockedTimeBlock
              key={p.bt.id}
              bt={p.bt}
              onSelectBlockedTime={onSelectBlockedTime}
              style={{
                top: p.top,
                height: p.height,
                left: 0,
                right: 0,
              }}
            />
          ))}
          {showNow && (
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: nowTop,
                height: 2,
                background: "var(--c-error)",
                zIndex: 2,
                pointerEvents: "none",
              }}
            />
          )}
        </div>
      </div>
      {loading && <div className="cal-loading-overlay">{t("loadingAppointments")}</div>}
      {dayAppts.length === 0 && !loading && (
        <p style={calendarStyles.dayEmpty}>{t("noAppointmentsForDay")}</p>
      )}
    </div>
  );
}
