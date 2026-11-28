"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { ChevronLeft, GripVertical } from "lucide-react";
import { ACTION_ICONS } from "@/src/config/icons";
import { settingsHref } from "@/src/config/navigation";
import { ApiClientError } from "@/src/api/base/apiClients";
import { useSavePatientTypeTemplate } from "@/src/api/patient-types/usePatientTypeMutations";
import { InlineError } from "@/src/components/Info/InlineError";
import { SaveStatusIndicator } from "@/src/components/Info/SaveStatusIndicator";
import { Switch } from "@/src/components/Form/Switch";
import { ConfirmDialog } from "@/src/components/Modals/ConfirmDialog";
import { useSavedFlash } from "@/src/hooks/useSavedFlash";
import type { PatientType } from "@/src/types/PatientType";
import {
  activeFields,
  addField,
  addSection,
  fieldCount,
  findField,
  labelErrorKey,
  MAX_TEMPLATE_FIELDS,
  MAX_TEMPLATE_SECTIONS,
  moveField,
  moveSection,
  removeField,
  removeSection,
  sameDraft,
  serverErrorKey,
  titleErrorKey,
  toDraft,
  toWrite,
  updateField,
  updateSection,
  validateDraft,
  visibleSections,
  type DraftErrors,
  type DraftField,
  type DraftSection,
} from "@/src/utils/templateDraft";
import { dragData, sectionDndId, templateAnnouncements, templateCollision, templateScreenReaderInstructions } from "./templateDnd";
import { labelInputId } from "./TemplateFieldRow";
import { TemplatePreview } from "./TemplatePreview";
import { TemplateSectionBlock, titleInputId } from "./TemplateSectionBlock";
import styles from "./TemplateEditor.module.css";

type Tab = "template" | "preview";

interface Switches {
  familyMembersEnabled: boolean;
  subsystemRelationsEnabled: boolean;
}

const BACK_HREF = settingsHref("patient-types");
const INVALID_PREFIX = /^La plantilla no es válida: /;

const switchesOf = (type: PatientType): Switches => ({
  familyMembersEnabled: type.familyMembersEnabled,
  subsystemRelationsEnabled: type.subsystemRelationsEnabled,
});

/** A server reason shown on its input reads as a sentence of its own. */
function fieldMessage(message: string): string {
  const reason = message.replace(INVALID_PREFIX, "");
  return `${reason.charAt(0).toLocaleUpperCase("es")}${reason.slice(1)}.`;
}

const inputIdOf = (errorKey: string) => {
  const [ id, attribute ] = errorKey.split(":");
  return attribute === "title" ? titleInputId(id!) : labelInputId(id!);
};

export function TemplateEditor({ patientType, canEdit, onSaved }: {
  patientType: PatientType;
  canEdit: boolean;
  onSaved: (saved: PatientType) => void;
}) {
  const router = useRouter();
  const readOnly = !canEdit;
  const [ base, setBase ] = useState(() => ({ sections: toDraft(patientType.template), switches: switchesOf(patientType) }));
  const [ draft, setDraft ] = useState<DraftSection[]>(base.sections);
  const [ switches, setSwitches ] = useState<Switches>(base.switches);
  const [ tab, setTab ] = useState<Tab>("template");
  const [ errors, setErrors ] = useState<DraftErrors>({});
  const [ formError, setFormError ] = useState<string | null>(null);
  const [ removeFieldTarget, setRemoveFieldTarget ] = useState<DraftField | null>(null);
  const [ removeSectionTarget, setRemoveSectionTarget ] = useState<DraftSection | null>(null);
  const [ leaving, setLeaving ] = useState(false);
  const [ focusId, setFocusId ] = useState<string | null>(null);
  const [ dragging, setDragging ] = useState<{ label: string; section: boolean } | null>(null);
  const { saveTemplate, loading: saving } = useSavePatientTypeTemplate();
  const saved = useSavedFlash();

  const draftRef = useRef(draft);
  useEffect(() => { draftRef.current = draft; }, [ draft ]);
  const beforeDrag = useRef<DraftSection[] | null>(null);

  const dirty = !sameDraft(draft, base.sections)
    || switches.familyMembersEnabled !== base.switches.familyMembersEnabled
    || switches.subsystemRelationsEnabled !== base.switches.subsystemRelationsEnabled;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [ dirty ]);

  useEffect(() => {
    if (!focusId) return;
    document.getElementById(focusId)?.focus();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFocusId(null);
  }, [ focusId, draft ]);

  const sections = visibleSections(draft);
  const canAddSection = draft.length < MAX_TEMPLATE_SECTIONS;
  const canAddField = fieldCount(draft) < MAX_TEMPLATE_FIELDS;
  const removedFields = fieldCount(draft) - sections.reduce((n, s) => n + activeFields(s).length, 0);

  const change = useCallback((next: (current: DraftSection[]) => DraftSection[], clear?: string[]) => {
    setDraft(next);
    setFormError(null);
    if (clear?.length) {
      setErrors((current) => {
        const rest = { ...current };
        for (const key of clear) delete rest[ key ];
        return rest;
      });
    }
  }, []);

  function handleAddSection() {
    const next = addSection(draft);
    const added = visibleSections(next).at(-1)!;
    change(() => next);
    setFocusId(titleInputId(added.id));
  }

  function handleAddField(sectionId: string) {
    const { sections: next, fieldId } = addField(draft, sectionId);
    change(() => next);
    setFocusId(labelInputId(fieldId));
  }

  function requestRemoveField(field: DraftField) {
    if (field.key === null) change((d) => removeField(d, field.id), [ labelErrorKey(field.id) ]);
    else setRemoveFieldTarget(field);
  }

  function requestRemoveSection(section: DraftSection) {
    if (section.fields.some((f) => f.key !== null && !f.removed)) setRemoveSectionTarget(section);
    else change((d) => removeSection(d, section.id), [ titleErrorKey(section.id) ]);
  }

  async function handleSave() {
    const found = validateDraft(draft);
    setErrors(found);
    setFormError(null);
    const first = Object.keys(found)[ 0 ];
    if (first) {
      setTab("template");
      setFocusId(inputIdOf(first));
      return;
    }
    const { write, index } = toWrite(draft);
    try {
      const result = await saveTemplate(patientType.id, { template: write, ...switches });
      const next = { sections: toDraft(result.template), switches: switchesOf(result) };
      setBase(next);
      setDraft(next.sections);
      setSwitches(next.switches);
      saved.flash();
      onSaved(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "No pudimos guardar la plantilla.";
      const key = err instanceof ApiClientError ? serverErrorKey(err.path, index) : null;
      if (key) {
        setErrors({ [ key ]: fieldMessage(message) });
        setTab("template");
        setFocusId(inputIdOf(key));
      } else {
        setFormError(message);
      }
    }
  }

  function discard() {
    setDraft(base.sections);
    setSwitches(base.switches);
    setErrors({});
    setFormError(null);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [ dragSession ] = useState(() => ({ moved: false }));
  const announcements = useMemo(() => templateAnnouncements(draft, dragSession), [ draft, dragSession ]);

  function handleDragStart({ active }: DragStartEvent) {
    beforeDrag.current = draft;
    const data = dragData(active);
    if (data?.type === "section") {
      setDragging({ label: draft.find((s) => s.id === data.sectionId)?.title || "Sin título", section: true });
    } else if (data?.type === "field") {
      setDragging({ label: findField(draft, data.fieldId)?.field.label || "Sin nombre", section: false });
    }
  }

  function handleDragOver({ active, over }: DragOverEvent) {
    const from = dragData(active);
    const to = dragData(over);
    if (from?.type !== "field" || !to || to.type === "section") return;
    const current = findField(draftRef.current, from.fieldId);
    if (!current || current.section.id === to.sectionId) return;
    const target = draftRef.current.find((s) => s.id === to.sectionId);
    if (!target) return;
    const targetFields = activeFields(target);
    const index = to.type === "field" ? targetFields.findIndex((f) => f.id === to.fieldId) : targetFields.length;
    setDraft((d) => moveField(d, from.fieldId, to.sectionId, index < 0 ? targetFields.length : index));
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    setDragging(null);
    beforeDrag.current = null;
    const from = dragData(active);
    const to = dragData(over);
    if (!from || !to) return;
    if (from.type === "section" && to.type === "section") {
      change((d) => moveSection(d, from.sectionId, to.sectionId));
      return;
    }
    if (from.type === "field" && to.type === "field" && from.fieldId !== to.fieldId) {
      const target = findField(draftRef.current, to.fieldId);
      if (target) change((d) => moveField(d, from.fieldId, target.section.id, target.index));
    }
  }

  function handleDragCancel() {
    setDragging(null);
    if (beforeDrag.current) setDraft(beforeDrag.current);
    beforeDrag.current = null;
  }

  function goBack(e: React.MouseEvent) {
    if (!dirty) return;
    e.preventDefault();
    setLeaving(true);
  }

  const patients = patientType.patientCount === 1 ? "Lo usa 1 paciente." : `Lo usan ${patientType.patientCount} pacientes.`;

  return (
    <div className={styles.editor} data-testid="template-editor">
      <Link href={BACK_HREF} className={styles.back} onClick={goBack} data-testid="template-back-link">
        <ChevronLeft size={16} aria-hidden="true" /> Tipos de paciente
      </Link>

      <div className={styles.header}>
        <div style={{ minWidth: 0 }}>
          <h2 className={styles.title}>{patientType.name}</h2>
          <p className={styles.subtitle}>
            {readOnly ? "Plantilla de historia clínica. Solo un administrador puede editarla." : `Plantilla de historia clínica. ${patients}`}
          </p>
        </div>
        <div className={styles.segmented} role="group" aria-label="Vista">
          <button type="button" className={styles.segment} aria-pressed={tab === "template"} onClick={() => setTab("template")} data-testid="template-tab-edit">
            Plantilla
          </button>
          <button type="button" className={styles.segment} aria-pressed={tab === "preview"} onClick={() => setTab("preview")} data-testid="template-tab-preview">
            Vista previa
          </button>
        </div>
      </div>

      {tab === "preview" ? (
        <TemplatePreview
          sections={draft}
          familyMembers={switches.familyMembersEnabled}
          subsystemRelations={switches.subsystemRelationsEnabled}
        />
      ) : (
        <>
          <div className={styles.panel}>
            <h3 className={styles.panelTitle}>Tablas</h3>
            <p className={styles.panelHint}>Al apagar una tabla se oculta en la historia; lo ya registrado se conserva.</p>
            <div className={styles.switchRow}>
              <div className={styles.switchText}>
                <div className={styles.switchLabel}>Miembros de familia</div>
                <div className={styles.switchHint}>Nombre, sexo, edad, parentesco y relación de cada miembro.</div>
              </div>
              <Switch
                checked={switches.familyMembersEnabled}
                onChange={(on) => setSwitches((s) => ({ ...s, familyMembersEnabled: on }))}
                label="Miembros de familia"
                disabled={readOnly}
                testId="template-switch-family"
              />
            </div>
            <div className={styles.switchRow}>
              <div className={styles.switchText}>
                <div className={styles.switchLabel}>Relaciones de subsistemas</div>
                <div className={styles.switchHint}>Cómo se relacionan entre sí los subsistemas de la familia.</div>
              </div>
              <Switch
                checked={switches.subsystemRelationsEnabled}
                onChange={(on) => setSwitches((s) => ({ ...s, subsystemRelationsEnabled: on }))}
                label="Relaciones de subsistemas"
                disabled={readOnly}
                testId="template-switch-subsystems"
              />
            </div>
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={templateCollision}
            accessibility={{ announcements, screenReaderInstructions: templateScreenReaderInstructions }}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
          >
            <SortableContext items={sections.map((s) => sectionDndId(s.id))} strategy={verticalListSortingStrategy}>
              <div className={styles.sections}>
                {sections.length === 0 && (
                  <div className={styles.emptyList} style={{ minHeight: 88 }}>
                    {readOnly
                      ? "Esta plantilla no tiene secciones: la historia muestra solo los datos de identificación."
                      : "Sin secciones. La historia muestra solo los datos de identificación hasta que añadas una."}
                  </div>
                )}
                {sections.map((section, i) => (
                  <TemplateSectionBlock
                    key={section.id}
                    section={section}
                    first={i === 0}
                    readOnly={readOnly}
                    errors={errors}
                    canAddField={canAddField}
                    onRename={(title) => change((d) => updateSection(d, section.id, title), [ titleErrorKey(section.id) ])}
                    onRemove={() => requestRemoveSection(section)}
                    onAddField={() => handleAddField(section.id)}
                    onChangeField={(fieldId, fieldChange) => change((d) => updateField(d, fieldId, fieldChange), [ labelErrorKey(fieldId) ])}
                    onRemoveField={requestRemoveField}
                  />
                ))}
              </div>
            </SortableContext>
            <DragOverlay>
              {dragging && (
                <div className={`${styles.overlay}${dragging.section ? ` ${styles.overlaySection}` : ""}`}>
                  <GripVertical size={16} aria-hidden="true" /> {dragging.label}
                </div>
              )}
            </DragOverlay>
          </DndContext>

          {!readOnly && (
            <div className={styles.addField} style={{ padding: 0 }}>
              <button
                type="button"
                className={`btn-secondary ${styles.addButton}`}
                onClick={handleAddSection}
                disabled={!canAddSection}
                data-testid="template-add-section"
              >
                <ACTION_ICONS.plus size={16} aria-hidden="true" /> Añadir sección
              </button>
              {!canAddSection && <span className={styles.limit}>La plantilla admite hasta {MAX_TEMPLATE_SECTIONS} secciones.</span>}
              {!canAddField && (
                <span className={styles.limit}>
                  La plantilla admite hasta {MAX_TEMPLATE_FIELDS} campos
                  {removedFields > 0 ? `, contando los ${removedFields} eliminados.` : "."}
                </span>
              )}
            </div>
          )}
        </>
      )}

      {!readOnly && (dirty || saving || saved.active || formError) && (
        <div className={styles.saveBar} data-testid="template-save-bar">
          <span className={styles.saveBarText}>
            {dirty ? "Cambios sin guardar" : <SaveStatusIndicator saving={saving} status={saved.active ? "saved" : "idle"} testId="template-save-state" />}
          </span>
          {formError && <div style={{ flexBasis: "100%", order: 3 }}><InlineError message={formError} testId="template-save-error" /></div>}
          {dirty && (
            <>
              <button type="button" className="btn-secondary" onClick={discard} disabled={saving} data-testid="template-discard-button">
                Descartar
              </button>
              <button type="button" className="btn-primary" onClick={handleSave} disabled={saving} data-testid="template-save-button">
                {saving ? "Guardando…" : "Guardar plantilla"}
              </button>
            </>
          )}
        </div>
      )}

      {removeFieldTarget && (
        <ConfirmDialog
          icon={ACTION_ICONS.delete}
          title="Eliminar campo"
          confirmLabel="Sí, eliminar"
          testId="template-remove-field-dialog"
          onClose={() => setRemoveFieldTarget(null)}
          onConfirm={() => {
            change((d) => removeField(d, removeFieldTarget.id), [ labelErrorKey(removeFieldTarget.id) ]);
            setRemoveFieldTarget(null);
          }}
        >
          <p className="modal-confirm__text">
            El campo <strong>{removeFieldTarget.label.trim() || "sin nombre"}</strong> deja de aparecer en las historias clínicas.
            Lo que ya está escrito en él se conserva y se muestra en &quot;Campos anteriores&quot;. Una vez guardado, no se puede
            volver a añadir.
          </p>
        </ConfirmDialog>
      )}

      {removeSectionTarget && (
        <ConfirmDialog
          icon={ACTION_ICONS.delete}
          title="Eliminar sección"
          confirmLabel="Sí, eliminar"
          testId="template-remove-section-dialog"
          onClose={() => setRemoveSectionTarget(null)}
          onConfirm={() => {
            change((d) => removeSection(d, removeSectionTarget.id), [ titleErrorKey(removeSectionTarget.id) ]);
            setRemoveSectionTarget(null);
          }}
        >
          <p className="modal-confirm__text">
            La sección <strong>{removeSectionTarget.title.trim() || "sin título"}</strong> y sus campos dejan de aparecer en las
            historias clínicas. Lo que ya está escrito en ellos se conserva y se muestra en &quot;Campos anteriores&quot;. Una vez
            guardado, no se puede deshacer.
          </p>
        </ConfirmDialog>
      )}

      {leaving && (
        <ConfirmDialog
          icon={ACTION_ICONS.close}
          title="Salir sin guardar"
          cancelLabel="Seguir editando"
          confirmLabel="Salir sin guardar"
          testId="template-leave-dialog"
          onClose={() => setLeaving(false)}
          onConfirm={() => router.push(BACK_HREF)}
        >
          <p className="modal-confirm__text">Los cambios de la plantilla que no guardaste se pierden.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
