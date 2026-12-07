import type { PreviousField } from "@/src/utils/recordLayout";
import { MedicalRecordCard } from "./MedicalRecordCard";
import { ReadOnlyValues } from "./ReadOnlyValues";
import { useTranslations } from "next-intl";

export function PreviousFields({ items }: { items: PreviousField[] }) {
  const t = useTranslations("Records");
  if (items.length === 0) return null;
  return (
    <MedicalRecordCard title={t("previousFields")}>
      <p className="dash-empty__text" style={{ marginTop: -8, marginBottom: 16 }}>
        {t("previousFieldsHint")}
      </p>
      <div data-testid="record-previous-fields">
        <ReadOnlyValues items={items} />
      </div>
    </MedicalRecordCard>
  );
}
