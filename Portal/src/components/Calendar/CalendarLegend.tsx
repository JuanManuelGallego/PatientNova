import { APPT_STATUS_CFG, AppointmentStatus } from "@/src/types/Appointment";
import { useEnumLabels } from "@/src/i18n/enumLabels";
import { useTranslations } from "next-intl";


export function CalendarLegend({ showHolds = false }: { showHolds?: boolean }) {
  const t = useTranslations("Calendar");
  const labels = useEnumLabels();
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 16,
        padding: "10px 16px",
        borderTop: "1px solid var(--c-gray-100)",
      }}
    >
      {[ AppointmentStatus.CONFIRMED, AppointmentStatus.SCHEDULED, AppointmentStatus.COMPLETED ].map((status) => (
        <span
          key={status}
          style={{ background: APPT_STATUS_CFG[ status ].bg, color: APPT_STATUS_CFG[ status ].color, padding: "3px 10px", borderRadius: 6, fontSize: 12, fontWeight: 600 }}
        >
          {labels.appointmentStatus(status)}
        </span>
      ))}
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span
          style={{
            display: "inline-block",
            width: 14,
            height: 14,
            background: "var(--c-gray-100)",
            border: "1px solid var(--c-gray-300)",
            borderRadius: 2,
          }}
        />
        <span style={{ fontSize: 12, color: "var(--c-gray-600)" }}>
          {t("blockedTime")}
        </span>
      </div>
      {showHolds && (
        <div style={{ display: "flex", alignItems: "center", gap: 6 }} data-testid="calendar-legend-hold">
          <span className="cal-hold" style={{ display: "inline-block", width: 14, height: 14, borderRadius: 2 }} />
          <span style={{ fontSize: 12, color: "var(--c-gray-600)" }}>{t("holdLabel")}</span>
        </div>
      )}
    </div>
  );
}
