import { AppointmentType } from "@/src/types/Appointment";

import { ACTION_ICONS, DETAIL_ICONS } from "@/src/config/icons";
import { OnlineBadge } from "@/src/components/OnlineBadge";
import { fmtMoney } from "@/src/utils/money";
import { useTranslations } from "next-intl";

export function AppointmentTypeCard({
  type,
  onEdit,
  onDelete,
  inactive = false,
}: {
  type: AppointmentType;
  onEdit?: () => void;
  onDelete?: () => void;
  inactive?: boolean;
}) {
  const t = useTranslations("Widgets");
  return (
    <div
      className="location-card"
      data-testid={`appointment-type-card-${type.id}`}
      style={{
        padding: 0,
        overflow: "hidden",
        opacity: inactive ? 0.6 : 1,
      }}
    >
      <div
        style={{
          padding: "12px 16px",
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}
      >
        <span className="card-icon-tile" style={{ color: type.color || "#7C3AED" }} aria-hidden="true">
          <DETAIL_ICONS.calendar size={17} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, fontSize: 14 }}>
            {type.name}
            {type.bookableOnline && <OnlineBadge testId={`appointment-type-online-badge-${type.id}`} />}
          </div>
          <div
            style={{
              fontSize: 12,
              color: "var(--c-gray-400)",
              marginTop: 2,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {type.defaultDuration} min
            {type.defaultPrice
              ? ` · ${fmtMoney(type.defaultPrice)}`
              : ""}
            {type.description ? ` · ${type.description}` : ""}
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
          <button className="btn-action-edit" onClick={onEdit} title={t("edit")} data-testid={`appointment-type-edit-button-${type.id}`}>
            <ACTION_ICONS.edit size={14} /> Editar
          </button>
          <button
            className="btn-action-delete"
            onClick={onDelete}
            title={t("deactivate")}
            aria-label={t("deactivateType", { name: type.name })}
            data-testid={`appointment-type-delete-button-${type.id}`}
          >
            <ACTION_ICONS.delete size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
