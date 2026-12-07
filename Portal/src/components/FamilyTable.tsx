import { sectionGridStyle } from "@/src/config/layout";
import { createEmptyMember, FamilyMember, Relationship, Sex } from "@/src/types/MedicalRecord";
import { useEnumLabels } from "@/src/i18n/enumLabels";
import { CustomSelect } from "./CustomSelect";
import { useTranslations } from "next-intl";

type FamilyTableProps = {
  familyMembers: FamilyMember[];
  onChange: (familyMembers: FamilyMember[]) => void;
};

export function FamilyTable({
  familyMembers,
  onChange,
}: FamilyTableProps) {
  const t = useTranslations("Records.family");
  const labels = useEnumLabels();
  function updateMember(i: number, field: keyof FamilyMember, val: string) {
    onChange(familyMembers.map((m, idx) => (idx === i ? { ...m, [ field ]: val } : m)));
  }
  function addRow() { onChange([ ...familyMembers, createEmptyMember() ]); }
  function removeRow(i: number) { onChange(familyMembers.filter((_, idx) => idx !== i)); }

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: "var(--c-gray-900)" }}>{t("title")}</div>
        <button type="button" className="btn-primary" onClick={addRow} data-testid="family-table-add-button">
          {t("add")}
        </button>
      </div>
      <div style={{ display: "grid", gap: 12 }}>
        {familyMembers.map((member, index) => (
          <div
            key={`family-${index}`}
            data-testid={`family-member-${index}`}
            style={{
              border: "1px solid var(--c-gray-200)",
              borderRadius: "16px",
              padding: 14,
              display: "grid",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
              <div style={{ fontWeight: 600, color: "var(--c-gray-900)" }}>{member.relationship ? labels.relationship(member.relationship) : `Miembro ${index + 1}`}</div>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => removeRow(index)}
                  data-testid={`family-member-delete-${index}`}
                >
                  {t("remove")}
                </button>
            </div>
            <div style={sectionGridStyle}>
              <label className="form-label">
                {t("name")}
                <input
                  className="form-input"
                  type="text"
                  value={member.name}
                  onChange={(e) => updateMember(index, "name", e.target.value)}
                  data-testid={`family-member-name-${index}`}
                />
              </label>
              <label className="form-label">
                {t("sex")}
                <CustomSelect
                  value={member.sex}
                  placeholder={t("pickSex")}
                  options={Object.values(Sex).map((value) => ({ value, label: labels.sex(value) }))}
                  onChange={(v) => updateMember(index, "sex", v)}
                  data-testid={`family-member-sex-${index}`}
                />
              </label>
              <label className="form-label">
                {t("age")}
                <input
                  className="form-input"
                  type="text"
                  value={member.age}
                  onChange={(e) => updateMember(index, "age", e.target.value)}
                  data-testid={`family-member-age-${index}`}
                />
              </label>
              <label className="form-label">
                {t("relationship")}
                <CustomSelect
                  value={member.relationship}
                  placeholder={t("pickRelationship")}
                  options={Object.values(Relationship).map((value) => ({ value, label: labels.relationship(value) }))}
                  onChange={(v) => updateMember(index, "relationship", v)}
                  data-testid={`family-member-relationship-${index}`}
                />
              </label>
              <label className="form-label" style={{ gridColumn: "1 / -1" }}>
                {t("relation")}
                <input
                  className="form-input"
                  type="text"
                  value={member.relation}
                  onChange={(e) => updateMember(index, "relation", e.target.value)}
                />
              </label>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}