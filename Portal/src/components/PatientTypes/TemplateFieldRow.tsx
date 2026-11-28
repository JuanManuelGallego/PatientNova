"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { ACTION_ICONS } from "@/src/config/icons";
import { CustomSelect } from "@/src/components/CustomSelect";
import { FieldError } from "@/src/components/Info/InlineError";
import type { TemplateFieldKind } from "@/src/types/PatientType";
import { MAX_TEMPLATE_TEXT, type DraftField } from "@/src/utils/templateDraft";
import { fieldDndId, type DragData } from "./templateDnd";
import styles from "./TemplateEditor.module.css";

export const KIND_LABELS: Record<TemplateFieldKind, string> = {
  text: "Una línea",
  longText: "Varias líneas",
};

export const labelInputId = (fieldId: string) => `template-label-${fieldId}`;

const named = (label: string) => (label.trim() ? `«${label.trim()}»` : "sin nombre");

type Props = {
  field: DraftField;
  sectionId: string;
  readOnly: boolean;
  error?: string;
  onChange: (change: Partial<Pick<DraftField, "label" | "kind" | "required">>) => void;
  onRemove: () => void;
};

export function TemplateFieldRow({ field, sectionId, readOnly, error, onChange, onRemove }: Props) {
  const data: DragData = { type: "field", sectionId, fieldId: field.id };
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: fieldDndId(field.id),
    data,
    disabled: readOnly,
    attributes: { roleDescription: "campo reordenable" },
  });
  const errorId = `${labelInputId(field.id)}-error`;

  return (
    <div
      ref={setNodeRef}
      className={`${styles.field}${isDragging ? ` ${styles.placeholder}` : ""}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      data-testid={`template-field-${field.key ?? field.id}`}
    >
      <div className={styles.fieldMain}>
        {!readOnly && (
          <button
            type="button"
            ref={setActivatorNodeRef}
            className={styles.handle}
            {...attributes}
            {...listeners}
            aria-label={`Mover el campo ${named(field.label)}`}
          >
            <GripVertical size={16} aria-hidden="true" />
          </button>
        )}
        {readOnly ? (
          <span className={styles.labelText} style={{ paddingLeft: 12 }}>{field.label}</span>
        ) : (
          <input
            id={labelInputId(field.id)}
            className={`form-input ${styles.labelInput}`}
            type="text"
            value={field.label}
            maxLength={MAX_TEMPLATE_TEXT}
            placeholder="Nombre del campo"
            aria-label="Nombre del campo"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(e) => onChange({ label: e.target.value })}
            data-testid="template-field-label"
          />
        )}
      </div>
      <div className={styles.fieldControls}>
        {readOnly || field.key !== null ? (
          <span className={styles.kindFixed} title={readOnly ? undefined : "El tipo de un campo guardado no cambia."}>
            {KIND_LABELS[ field.kind ]}
          </span>
        ) : (
          <CustomSelect
            className={styles.kindSelect}
            value={field.kind}
            options={Object.entries(KIND_LABELS).map(([ value, label ]) => ({ value, label }))}
            onChange={(kind) => onChange({ kind: kind as TemplateFieldKind })}
            aria-label="Tipo de campo"
            data-testid="template-field-kind"
          />
        )}
        {readOnly ? (
          field.required && <span className={styles.requiredFixed}>Obligatorio</span>
        ) : (
          <label className={styles.required}>
            <input
              type="checkbox"
              checked={field.required}
              onChange={(e) => onChange({ required: e.target.checked })}
              data-testid="template-field-required"
            />
            Obligatorio
          </label>
        )}
        {!readOnly && (
          <button
            type="button"
            className={styles.remove}
            onClick={onRemove}
            aria-label={`Eliminar el campo ${named(field.label)}`}
            data-testid="template-field-remove"
          >
            <ACTION_ICONS.delete size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      {error && <div className={styles.fieldError}><FieldError id={errorId} message={error} /></div>}
    </div>
  );
}
