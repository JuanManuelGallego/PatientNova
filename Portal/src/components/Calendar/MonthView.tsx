import Image from "next/image";
import { flagUrl } from "@/src/components/CountryCodeInput";
import { ApptChip } from "./ApptChip";
import { BlockedTimeChip } from "./BlockedTimeChip";
import { PendingHoldChip } from "./PendingHold";
import { todayFormattedString, weekdayShortNames } from "@/src/utils/TimeUtils";
import { MonthViewProps } from "./types";
import { Appointment } from "@/src/types/Appointment";
import { useTranslations } from "next-intl";

export function MonthView({
  timezone,
  rows,
  cellDate,
  apptByDate,
  blockedByDate,
  holidayMap,
  loading,
  onSelectDay,
  onDrillToDay,
  onViewAppt,
  onSelectBlockedTime,
  holdByDate,
  onSelectHold,
}: MonthViewProps) {
  const t = useTranslations("Calendar");
  const today = todayFormattedString(timezone);
  return (
    <div className="table-scroll" style={{ position: "relative" }}>
      <div className="cal-day-headers">
        {weekdayShortNames().map((d) => (
          <div key={d} className="cal-day-header">
            {d}
          </div>
        ))}
      </div>
      <div
        style={{
          opacity: loading ? 0.5 : 1,
          transition: "opacity 0.15s",
          pointerEvents: loading ? "none" : "auto",
        }}
      >
        <div className="cal-grid">
          {Array.from({ length: rows * 7 }).map((_, i) => {
            const date = cellDate(i);
            const isToday = date === today;
            const isPast = date !== null && date < today;
            const appts = date ? (apptByDate[ date ] ?? []) : [];
            const blocked = date ? (blockedByDate[ date ] ?? []) : [];
            const holds = date && onSelectHold ? (holdByDate?.[ date ] ?? []) : [];
            const holiday = date ? holidayMap[ date ] : undefined;
            const noRightBorder = (i + 1) % 7 === 0;
            const noBottomBorder = i >= rows * 7 - 7;

            return (
              <div
                key={i}
                data-testid={date ? `calendar-cell-${date}` : undefined}
                onClick={() => {
                  if (date) onSelectDay(date);
                }}
                className={[
                  "cal-cell",
                  !date ? "cal-cell--empty" : "",
                  isToday ? "cal-cell--today" : "",
                  holiday ? "cal-cell--holiday" : "",
                  isPast && !isToday ? "cal-cell--past" : "",
                  noRightBorder ? "cal-cell--no-right-border" : "",
                  noBottomBorder ? "cal-cell--no-bottom-border" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                {date && (
                  <>
                    <div
                      className={`cal-day-number${isToday ? " cal-day-number--today" : ""}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDrillToDay(date);
                      }}
                      title={t("seeDay")}
                      style={{ cursor: "pointer" }}
                    >
                      {parseInt(date.slice(8))}
                    </div>
                    {holiday && (
                      <div className="cal-holiday-label" title={holiday}>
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
                    <div className="cal-chips">
                      {blocked.slice(0, 2).map((bt) => (
                        <BlockedTimeChip
                          key={bt.id}
                          bt={bt}
                          onSelectBlockedTime={onSelectBlockedTime}
                        />
                      ))}
                      {onSelectHold && holds.slice(0, 2).map((h) => (
                        <PendingHoldChip key={h.id} hold={h} onSelectHold={onSelectHold} />
                      ))}
                      {appts.slice(0, 3).map((a: Appointment) => (
                        <ApptChip key={a.id} a={a} onViewAppt={onViewAppt} compact/>
                      ))}
                      {(appts.length > 3 || blocked.length > 2 || holds.length > 2) && (
                        <button
                          className="cal-overflow-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectDay(date);
                          }}
                        >
                              {t("more", { count: Math.max(0, appts.length - 3) + Math.max(0, blocked.length - 2) + Math.max(0, holds.length - 2) })}
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {loading && <div className="cal-loading-overlay">{t("loadingAppointments")}</div>}
    </div>
  );
}
