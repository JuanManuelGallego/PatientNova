import { sectionGridStyle } from "@/src/config/layout";
import { createEmptyNote, EvolutionNote } from "@/src/types/MedicalRecord";
import { DateTimePicker } from "./DateTimePicker";
import { fmtCalendarDay } from "@/src/utils/TimeUtils";
import { ACTION_ICONS } from "@/src/config/icons";
import { useTranslations } from "next-intl";

type EvolutionNotesProps = {
  evolutionNotes: EvolutionNote[];
  onChange: (evolutionNote: EvolutionNote[]) => void
};

export function EvolutionNotes({
  evolutionNotes,
  onChange,
}: EvolutionNotesProps) {
  const t = useTranslations("Records.notes");
  function updateMember(i: number, field: keyof EvolutionNote, val: string) {
    onChange(evolutionNotes.map((m, idx) => (idx === i ? { ...m, [ field ]: val } : m)));
  }
  function addRow() { onChange([ createEmptyNote(), ...evolutionNotes ]); }
  function removeRow(i: number) { onChange(evolutionNotes.filter((_, idx) => idx !== i)); }

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: "var(--c-gray-900)" }}>{t("title")}</div>
        <button type="button" className="btn-primary" onClick={addRow} data-testid="evolution-notes-add-button">
          {t("add")}
        </button>
      </div>
      <div style={{ display: "grid", gap: 18 }}>
        {evolutionNotes.map((note, index) => (
          <div
            key={`note-${index}`}
            data-testid={`evolution-note-${note.id}`}
            style={{
              border: "1px solid var(--c-gray-200)",
              borderRadius: "16px",
              padding: 14,
              display: "grid",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <div style={{ fontWeight: 600, color: "var(--c-gray-900)" }}>
                {t("note", { label: note.date ? fmtCalendarDay(note.date) : `#${index + 1}` })}
              </div>
              <button
                type="button"
                className="btn-action-delete"
                onClick={() => removeRow(index)}
                title={t("remove")}
                aria-label={t("remove")}
                data-testid={`evolution-note-delete-${note.id}`}
              >
                <ACTION_ICONS.delete size={14} aria-hidden="true" />
              </button>
            </div>
            <div style={sectionGridStyle}>
              <label className="form-label">
                {t("date")}
                <DateTimePicker
                  date={note.date || undefined}
                  mode="calendarDay"
                  onChange={(date) => updateMember(index, "date", date)}
                  testId={`evolution-note-date-${note.id}`}
                />
              </label>
              <label className="form-label" style={{ gridColumn: "1 / -1" }}>
                {t("text")}
                <textarea
                  className="form-input form-input--textarea"
                  value={note.text}
                  onChange={(e) => updateMember(index, "text", e.target.value)}
                  data-testid={`evolution-note-text-${note.id}`}
                />
                <span className="form-input-hint">{t("textHint")}</span>
              </label>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}