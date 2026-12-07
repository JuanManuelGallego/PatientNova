"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { ACTION_ICONS } from "@/src/config/icons";
import { FieldError } from "@/src/components/Info/InlineError";
import {
  activeFields,
  labelErrorKey,
  MAX_TEMPLATE_TEXT,
  titleErrorKey,
  type DraftErrors,
  type DraftField,
  type DraftSection,
} from "@/src/utils/templateDraft";
import { fieldDndId, fieldListDndId, sectionDndId, type DragData, type TemplateEditorTranslator } from "./templateDnd";
import { TemplateFieldRow } from "./TemplateFieldRow";
import styles from "./TemplateEditor.module.css";
import { useTranslations } from "next-intl";

export const titleInputId = (sectionId: string) => `template-title-${sectionId}`;

const named = (t: TemplateEditorTranslator, title: string) => (title.trim() ? t("quoted", { text: title.trim() }) : t("untitledLower"));

type Props = {
  section: DraftSection;
  first: boolean;
  readOnly: boolean;
  errors: DraftErrors;
  canAddField: boolean;
  onRename: (title: string) => void;
  onRemove: () => void;
  onAddField: () => void;
  onChangeField: (fieldId: string, change: Partial<Pick<DraftField, "label" | "kind" | "required">>) => void;
  onRemoveField: (field: DraftField) => void;
};

export function TemplateSectionBlock({
  section, first, readOnly, errors, canAddField, onRename, onRemove, onAddField, onChangeField, onRemoveField,
}: Props) {
  const t = useTranslations("TemplateEditor");
  const data: DragData = { type: "section", sectionId: section.id };
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: sectionDndId(section.id),
    data,
    disabled: readOnly,
    attributes: { roleDescription: t("sectionRole") },
  });
  const listData: DragData = { type: "fieldList", sectionId: section.id };
  const { setNodeRef: setListRef } = useDroppable({ id: fieldListDndId(section.id), data: listData, disabled: readOnly });
  const fields = activeFields(section);
  const titleError = errors[ titleErrorKey(section.id) ];
  const titleErrorId = `${titleInputId(section.id)}-error`;

  return (
    <section
      ref={setNodeRef}
      className={`${styles.section}${isDragging ? ` ${styles.placeholder}` : ""}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      aria-label={t("sectionLabel", { name: named(t, section.title) })}
      data-testid="template-section"
    >
      <div className={styles.sectionHead}>
        {!readOnly && (
          <button
            type="button"
            ref={setActivatorNodeRef}
            className={styles.handle}
            {...attributes}
            {...listeners}
            aria-label={t("moveSection", { name: named(t, section.title) })}
          >
            <GripVertical size={18} aria-hidden="true" />
          </button>
        )}
        {readOnly ? (
          <h3 className={styles.sectionTitleText} style={{ margin: 0 }}>{section.title}</h3>
        ) : (
          <input
            id={titleInputId(section.id)}
            className={styles.sectionTitleInput}
            type="text"
            value={section.title}
            maxLength={MAX_TEMPLATE_TEXT}
            placeholder={t("sectionTitle")}
            aria-label={t("sectionTitle")}
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? titleErrorId : undefined}
            onChange={(e) => onRename(e.target.value)}
            data-testid="template-section-title"
          />
        )}
        {!readOnly && (
          <button
            type="button"
            className={styles.remove}
            onClick={onRemove}
            aria-label={t("removeSectionLabel", { name: named(t, section.title) })}
            data-testid="template-section-remove"
          >
            <ACTION_ICONS.delete size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      {titleError && <div className={styles.error}><FieldError id={titleErrorId} message={titleError} /></div>}
      {first && (
        <p className={styles.sectionNote}>
          {t("firstSectionNote")}
        </p>
      )}
      <SortableContext items={fields.map((f) => fieldDndId(f.id))} strategy={verticalListSortingStrategy}>
        <div ref={setListRef} className={styles.fieldList}>
          {fields.length === 0 && (
            <div className={styles.emptyList}>
              {readOnly ? t("noFieldsReadOnly") : t("noFields")}
            </div>
          )}
          {fields.map((field) => (
            <TemplateFieldRow
              key={field.id}
              field={field}
              sectionId={section.id}
              readOnly={readOnly}
              error={errors[ labelErrorKey(field.id) ]}
              onChange={(change) => onChangeField(field.id, change)}
              onRemove={() => onRemoveField(field)}
            />
          ))}
        </div>
      </SortableContext>
      {!readOnly && (
        <div className={styles.addField}>
          <button
            type="button"
            className={`btn-secondary btn-secondary--sm ${styles.addButton}`}
            onClick={onAddField}
            disabled={!canAddField}
            data-testid="template-add-field"
          >
            <ACTION_ICONS.plus size={14} aria-hidden="true" /> {t("addField")}
          </button>
        </div>
      )}
    </section>
  );
}
