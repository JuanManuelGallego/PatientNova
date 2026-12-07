import { EntityType, ENTITY_TYPE_CONFIG, UNKNOWN_PILL_STYLE } from "@/src/types/AuditLog";
import { useEnumLabels } from "@/src/i18n/enumLabels";

export function EntityTypePill({ entityType }: { entityType: EntityType }) {
  const labels = useEnumLabels();
  const c = ENTITY_TYPE_CONFIG[entityType] ?? UNKNOWN_PILL_STYLE;
  return (
    <span className="pill" style={{ color: c.color, backgroundColor: c.bg, fontWeight: 600 }}>
      {labels.entityType(entityType)}
    </span>
  );
}
