import { useTranslations } from "next-intl";
import { STATUS_ICONS } from "@/src/config/icons";

export function MissingRequiredHint({ labels }: { labels: string[] }) {
  const t = useTranslations("Records");
  if (labels.length === 0) return null;
  return (
    <div className="info-banner" role="status" style={{ alignItems: "center", gap: 8 }} data-testid="medical-records-missing-required">
      <STATUS_ICONS.warning size={14} aria-hidden /> {t("missingRequired", { fields: labels.join(", ") })}
    </div>
  );
}
