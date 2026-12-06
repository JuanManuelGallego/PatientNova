import { AppointmentStatus, APPT_STATUS_CFG } from "@/src/types/Appointment";
import { useEnumLabels } from "@/src/i18n/enumLabels";
import { ApptChipProps } from "./types";
import { useTranslations } from "next-intl";

export function ApptChip({ a, compact = false, onViewAppt, style }: ApptChipProps) {
  const t = useTranslations("Calendar");
  const labels = useEnumLabels();
  const isCancelled = a.status === AppointmentStatus.CANCELLED;
  const isNoShow = a.status === AppointmentStatus.NO_SHOW;
  const isCompleted = a.status === AppointmentStatus.COMPLETED;
  const cfg = APPT_STATUS_CFG[ a.status ];

  return (
    <div
      onClick={(e) => { e.stopPropagation(); onViewAppt(a); }}
      data-testid={`calendar-event-${a.id}`}
      className={[
        "cal-chip",
        isCancelled ? "cal-chip--cancelled" : "",
        isNoShow ? "cal-chip--no-show" : "",
        isCompleted ? "cal-chip--completed" : "",
      ]
        .filter(Boolean).join(" ")}
      style={{
        background: a.appointmentLocation.color ? a.appointmentLocation.color + "15" : "var(--c-gray-200)",
        color: a.appointmentLocation.color ?? "var(--c-gray-700)",
        width: compact ? undefined : "100%",
        marginBottom: compact ? 0 : 2,
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        gap: 4,
        ...style,
      }}
      title={`${a.patient.name} ${a.patient.lastName} — ${a.appointmentLocation.name} — ${labels.appointmentStatus(a.status)}${a.source === "PORTAL" ? ` — ${t("bookedOnline")}` : ""}${a.status === "CANCELLED" && a.cancelledBy === "PATIENT" ? ` — ${t("cancelledByPatient")}` : ""}`}
    >
      {!compact && (
        <span style={{
          background: cfg.bg, color: cfg.color, fontSize: 12,
          padding: "2px 8px", borderRadius: 6, flexShrink: 0,
        }}>
          {labels.appointmentStatus(a.status)}
        </span>
      )}

      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>
        {a.patient.name} {a.patient.lastName}
        {!compact && ` — ${a.appointmentLocation.name}`}
      </span>
    </div>
  );
}
