import { describe, expect, it } from "vitest";
import type { RecordTemplate } from "@/src/types/PatientType";
import {
  addField,
  addSection,
  moveField,
  moveSection,
  removeField,
  removeSection,
  sameDraft,
  serverErrorKey,
  toDraft,
  toPreviewTemplate,
  toWrite,
  updateField,
  validateDraft,
  visibleSections,
} from "@/src/utils/templateDraft";

const WORDS = { title: "title", label: "label" };

const field = (key: string, removedAt: string | null = null) =>
  ({ key, label: key.toUpperCase(), kind: "longText" as const, required: false, removedAt });

const template: RecordTemplate = {
  sections: [
    { title: "Uno", fields: [ field("a"), field("viejo", "2026-01-01T00:00:00.000Z"), field("b") ] },
    { title: "Dos", fields: [ field("c") ] },
    { title: "Anterior", fields: [ field("x", "2026-01-01T00:00:00.000Z") ] },
  ],
};

const keysOf = (write: ReturnType<typeof toWrite>["write"]) => write.sections.map((s) => [ s.title, s.fields.map((f) => f.key ?? f.label) ]);

describe("template draft", () => {
  it("writes back an unchanged template with every key, removed fields marked", () => {
    const { write } = toWrite(toDraft(template));
    expect(keysOf(write)).toEqual([ [ "Uno", [ "a", "b", "viejo" ] ], [ "Dos", [ "c" ] ], [ "Anterior", [ "x" ] ] ]);
    expect(write.sections[ 0 ]!.fields[ 2 ]).toHaveProperty("removedAt");
    expect(write.sections[ 0 ]!.fields[ 0 ]).not.toHaveProperty("removedAt");
  });

  it("hides a section whose fields were all removed, but keeps an empty one", () => {
    const draft = addSection(toDraft(template), "Nueva");
    expect(visibleSections(draft).map((s) => s.title)).toEqual([ "Uno", "Dos", "Nueva" ]);
    expect(toWrite(draft).write.sections.map((s) => s.title)).toEqual([ "Uno", "Dos", "Nueva", "Anterior" ]);
  });

  it("sends a new field without a key, and drops it when removed before saving", () => {
    const draft = toDraft(template);
    const { sections, fieldId } = addField(draft, draft[ 1 ]!.id, "text");
    const named = updateField(sections, fieldId, { label: " Motivo nuevo " });
    expect(toWrite(named).write.sections[ 1 ]!.fields[ 1 ]).toEqual({ label: "Motivo nuevo", kind: "text", required: false });
    expect(sameDraft(removeField(named, fieldId), draft)).toBe(true);
  });

  it("marks a saved field removed instead of dropping it, and keeps the kind of a saved field", () => {
    const draft = toDraft(template);
    const removed = removeField(draft, "field-a");
    expect(removed[ 0 ]!.fields.find((f) => f.key === "a")!.removed).toBe(true);
    expect(updateField(draft, "field-a", { kind: "text", required: true })[ 0 ]!.fields[ 0 ]).toMatchObject({ kind: "longText", required: true });
  });

  it("removing a section keeps its saved fields as removed and moves it out of sight", () => {
    const draft = toDraft(template);
    const { sections } = addField(draft, draft[ 1 ]!.id);
    const next = removeSection(sections, draft[ 1 ]!.id);
    expect(visibleSections(next).map((s) => s.title)).toEqual([ "Uno" ]);
    expect(keysOf(toWrite(next).write)).toEqual([ [ "Uno", [ "a", "b", "viejo" ] ], [ "Dos", [ "c" ] ], [ "Anterior", [ "x" ] ] ]);
    const withEmpty = addSection(draft);
    expect(removeSection(withEmpty, visibleSections(withEmpty).at(-1)!.id)).toHaveLength(3);
  });

  it("moves fields within and across sections among the active ones", () => {
    const draft = toDraft(template);
    expect(keysOf(toWrite(moveField(draft, "field-b", draft[ 0 ]!.id, 0)).write)[ 0 ]).toEqual([ "Uno", [ "b", "a", "viejo" ] ]);
    const across = moveField(draft, "field-a", draft[ 1 ]!.id, 1);
    expect(keysOf(toWrite(across).write).slice(0, 2)).toEqual([ [ "Uno", [ "b", "viejo" ] ], [ "Dos", [ "c", "a" ] ] ]);
  });

  it("moves sections among the visible ones and counts a move and back as no change", () => {
    const draft = toDraft(template);
    const swapped = moveSection(draft, draft[ 1 ]!.id, draft[ 0 ]!.id);
    expect(toWrite(swapped).write.sections.map((s) => s.title)).toEqual([ "Dos", "Uno", "Anterior" ]);
    expect(sameDraft(moveSection(swapped, draft[ 1 ]!.id, draft[ 0 ]!.id), draft)).toBe(true);
  });

  it("asks for a title and a name, ignoring removed fields and hidden sections", () => {
    const draft = toDraft({ sections: [ { title: " ", fields: [ { ...field("a"), label: "" }, { ...field("z", "2026-01-01"), label: "" } ] } ] });
    expect(Object.keys(validateDraft(draft, WORDS))).toEqual([ `${draft[ 0 ]!.id}:title`, "field-a:label" ]);
    expect(validateDraft(toDraft(template), WORDS)).toEqual({});
  });

  it("places a server error on the input it names", () => {
    const draft = addSection(toDraft(template), "Nueva");
    const { index } = toWrite(draft);
    expect(serverErrorKey([ "template", "sections", 0, "fields", 1, "label" ], index)).toBe("field-b:label");
    expect(serverErrorKey([ "template", "sections", 2, "title" ], index)).toBe(`${visibleSections(draft)[ 2 ]!.id}:title`);
    expect(serverErrorKey([ "template", "sections", 0, "fields", 0, "kind" ], index)).toBe("field-a:label");
    expect(serverErrorKey(undefined, index)).toBeNull();
    expect(serverErrorKey([ "name" ], index)).toBeNull();
  });

  it("previews unsaved fields with their draft id as key", () => {
    const draft = toDraft(template);
    const { sections, fieldId } = addField(draft, draft[ 0 ]!.id);
    const preview = toPreviewTemplate(updateField(sections, fieldId, { label: "Nuevo" }));
    expect(preview.sections[ 0 ]!.fields.map((f) => f.key)).toEqual([ "a", "b", fieldId, "viejo" ]);
  });
});
