import { BlockedTimeBlockProps } from "./types";
import { useTranslations } from "next-intl";

export function BlockedTimeBlock({ bt, onSelectBlockedTime, style }: BlockedTimeBlockProps) {
  const t = useTranslations("Calendar");
  return (
    <div
      data-testid={`calendar-blocked-${bt.id}`}
      onClick={(e) => { e.stopPropagation(); onSelectBlockedTime(bt); }}
      style={{
        position: "absolute",
        background: "var(--c-gray-100)",
        borderLeft: "3px solid var(--c-gray-400)",
        cursor: "pointer",
        zIndex: 0,
        borderRadius: "0 4px 4px 0",
        display: "flex",
        alignItems: "center",
        ...style,
      }}
      title={bt.description || t("blockedTime")}
    >
      <span style={{ fontSize: 12, color: "var(--c-gray-600)", padding: "2px 4px", fontWeight: 500 }}>
        {` ${bt.description || t("blocked")}`}
      </span>
    </div>
  );
}
