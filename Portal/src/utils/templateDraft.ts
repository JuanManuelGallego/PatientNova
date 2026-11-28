import type { RecordTemplate, TemplateFieldKind } from "@/src/types/PatientType";

export const MAX_TEMPLATE_SECTIONS = 20;
export const MAX_TEMPLATE_FIELDS = 100;
export const MAX_TEMPLATE_TEXT = 120;

export interface DraftField {
  id: string;
  /** Null until the server saves the field and generates its key from the label. */
  key: string | null;
  label: string;
  kind: TemplateFieldKind;
  required: boolean;
  removed: boolean;
}

export interface DraftSection {
  id: string;
  title: string;
  fields: DraftField[];
}

export interface TemplateWrite {
  sections: {
    title: string;
    fields: { key?: string; label: string; kind: TemplateFieldKind; required: boolean; removedAt?: string }[];
  }[];
}

/** Where each written section and field came from, to place a server error on its input. */
export interface WriteIndex {
  sections: { id: string; fields: string[] }[];
}

let nextId = 0;
export const newDraftId = (prefix: "section" | "field") => `${prefix}-new-${++nextId}`;

export const activeFields = (section: DraftSection) => section.fields.filter((f) => !f.removed);

/** A section whose fields were all removed is gone from the form and from the editor; one with no fields at all stays. */
export const isVisibleSection = (section: DraftSection) => section.fields.length === 0 || section.fields.some((f) => !f.removed);

export const visibleSections = (sections: DraftSection[]) => sections.filter(isVisibleSection);

export function toDraft(template: RecordTemplate): DraftSection[] {
  return template.sections.map((section, i) => ({
    id: `section-${i}`,
    title: section.title,
    fields: section.fields.map((f) => ({
      id: `field-${f.key}`,
      key: f.key,
      label: f.label,
      kind: f.kind,
      required: f.required,
      removed: f.removedAt !== null,
    })),
  }));
}

/**
 * Removed fields go after the active ones of their section and hidden sections after the visible ones: the record never
 * shows them, but the first section holds the identity fields, so it must be one the provider sees.
 */
function ordered(sections: DraftSection[]): DraftSection[] {
  return [ ...sections.filter(isVisibleSection), ...sections.filter((s) => !isVisibleSection(s)) ]
    .map((s) => ({ ...s, fields: [ ...activeFields(s), ...s.fields.filter((f) => f.removed) ] }));
}

export function toWrite(sections: DraftSection[]): { write: TemplateWrite; index: WriteIndex } {
  const list = ordered(sections);
  return {
    write: {
      sections: list.map((s) => ({
        title: s.title.trim(),
        fields: s.fields.map((f) => ({
          ...(f.key !== null && { key: f.key }),
          label: f.label.trim(),
          kind: f.kind,
          required: f.required,
          // The server stamps its own time; any value marks the field removed.
          ...(f.removed && { removedAt: new Date(0).toISOString() }),
        })),
      })),
    },
    index: { sections: list.map((s) => ({ id: s.id, fields: s.fields.map((f) => f.id) })) },
  };
}

/** The template the record would render once saved; unsaved fields use their draft id as key. */
export function toPreviewTemplate(sections: DraftSection[]): RecordTemplate {
  return {
    sections: ordered(sections).map((s) => ({
      title: s.title.trim(),
      fields: s.fields.map((f) => ({
        key: f.key ?? f.id,
        label: f.label.trim(),
        kind: f.kind,
        required: f.required,
        removedAt: f.removed ? "removed" : null,
      })),
    })),
  };
}

/** Compares what a save would send, so moving a field and back is no change. */
export function sameDraft(a: DraftSection[], b: DraftSection[]): boolean {
  return JSON.stringify(toWrite(a).write) === JSON.stringify(toWrite(b).write);
}

export const fieldCount = (sections: DraftSection[]) => sections.reduce((n, s) => n + s.fields.length, 0);

export function addSection(sections: DraftSection[], title = ""): DraftSection[] {
  const visible = visibleSections(sections);
  const hidden = sections.filter((s) => !isVisibleSection(s));
  return [ ...visible, { id: newDraftId("section"), title, fields: [] }, ...hidden ];
}

export function updateSection(sections: DraftSection[], id: string, title: string): DraftSection[] {
  return sections.map((s) => (s.id === id ? { ...s, title } : s));
}

/** Unsaved fields go away; saved ones are marked removed, so their values stay in patients' records. */
export function removeSection(sections: DraftSection[], id: string): DraftSection[] {
  return sections.flatMap((s) => {
    if (s.id !== id) return [ s ];
    const kept = s.fields.filter((f) => f.key !== null).map((f) => ({ ...f, removed: true }));
    return kept.length > 0 ? [ { ...s, fields: kept } ] : [];
  });
}

export function addField(sections: DraftSection[], sectionId: string, kind: TemplateFieldKind = "longText"): { sections: DraftSection[]; fieldId: string } {
  const field: DraftField = { id: newDraftId("field"), key: null, label: "", kind, required: false, removed: false };
  return {
    sections: sections.map((s) => (s.id === sectionId ? { ...s, fields: [ ...activeFields(s), field, ...s.fields.filter((f) => f.removed) ] } : s)),
    fieldId: field.id,
  };
}

export function updateField(sections: DraftSection[], fieldId: string, change: Partial<Pick<DraftField, "label" | "kind" | "required">>): DraftSection[] {
  return sections.map((s) => ({
    ...s,
    fields: s.fields.map((f) => {
      if (f.id !== fieldId) return f;
      // A saved field keeps its kind: the server refuses the change.
      const allowed = f.key === null ? change : { ...change, kind: f.kind };
      return { ...f, ...allowed };
    }),
  }));
}

export function removeField(sections: DraftSection[], fieldId: string): DraftSection[] {
  return sections.map((s) => ({
    ...s,
    fields: s.fields.flatMap((f) => {
      if (f.id !== fieldId) return [ f ];
      return f.key === null ? [] : [ { ...f, removed: true } ];
    }),
  }));
}

export function findField(sections: DraftSection[], fieldId: string): { section: DraftSection; field: DraftField; index: number } | null {
  for (const section of sections) {
    const index = activeFields(section).findIndex((f) => f.id === fieldId);
    if (index >= 0) return { section, field: activeFields(section)[ index ]!, index };
  }
  return null;
}

/** Moves an active field to `toIndex` among the active fields of `toSectionId`. */
export function moveField(sections: DraftSection[], fieldId: string, toSectionId: string, toIndex: number): DraftSection[] {
  const found = findField(sections, fieldId);
  if (!found) return sections;
  const without = sections.map((s) => (s.id === found.section.id ? { ...s, fields: s.fields.filter((f) => f.id !== fieldId) } : s));
  return without.map((s) => {
    if (s.id !== toSectionId) return s;
    const active = activeFields(s);
    const at = Math.max(0, Math.min(toIndex, active.length));
    return { ...s, fields: [ ...active.slice(0, at), found.field, ...active.slice(at), ...s.fields.filter((f) => f.removed) ] };
  });
}

/** Moves a visible section to the position of another visible one. */
export function moveSection(sections: DraftSection[], fromId: string, toId: string): DraftSection[] {
  const visible = visibleSections(sections);
  const from = visible.findIndex((s) => s.id === fromId);
  const to = visible.findIndex((s) => s.id === toId);
  if (from < 0 || to < 0 || from === to) return sections;
  const next = [ ...visible ];
  const [ moved ] = next.splice(from, 1);
  next.splice(to, 0, moved!);
  return [ ...next, ...sections.filter((s) => !isVisibleSection(s)) ];
}

export type DraftErrors = Record<string, string>;

export const titleErrorKey = (sectionId: string) => `${sectionId}:title`;
export const labelErrorKey = (fieldId: string) => `${fieldId}:label`;

const TITLE_ERROR = `Escribe un título de hasta ${MAX_TEMPLATE_TEXT} caracteres.`;
const LABEL_ERROR = `Escribe un nombre de hasta ${MAX_TEMPLATE_TEXT} caracteres.`;

const textProblem = (text: string) => text.trim().length === 0 || text.trim().length > MAX_TEMPLATE_TEXT;

export function validateDraft(sections: DraftSection[]): DraftErrors {
  const errors: DraftErrors = {};
  for (const section of visibleSections(sections)) {
    if (textProblem(section.title)) errors[ titleErrorKey(section.id) ] = TITLE_ERROR;
    for (const field of activeFields(section)) {
      if (textProblem(field.label)) errors[ labelErrorKey(field.id) ] = LABEL_ERROR;
    }
  }
  return errors;
}

/** Places a server error (`path` under the body's `template`) on the draft input it concerns. */
export function serverErrorKey(path: (string | number)[] | undefined, index: WriteIndex): string | null {
  if (!path || path[ 0 ] !== "template" || path[ 1 ] !== "sections" || typeof path[ 2 ] !== "number") return null;
  const section = index.sections[ path[ 2 ] ];
  if (!section) return null;
  if (path[ 3 ] === "title") return titleErrorKey(section.id);
  if (path[ 3 ] === "fields" && typeof path[ 4 ] === "number") {
    const fieldId = section.fields[ path[ 4 ] ];
    return fieldId ? labelErrorKey(fieldId) : null;
  }
  return null;
}
