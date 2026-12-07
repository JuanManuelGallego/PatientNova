import type { RecordTemplate, TemplateField } from "@/src/types/PatientType";
import type { RecordData } from "@/src/types/MedicalRecord";

export interface RecordCard {
  title: string;
  fields: TemplateField[];
  identity: boolean;
  familyTable: boolean;
  subsystemTable: boolean;
}

export interface RecordLayoutWords {
  general: string;
  family: string;
}

/** Templates migrated before localization name the family section in Spanish. */
const MIGRATED_FAMILY_TITLE = "composición familiar";
const isFamilyTitle = (title: string, family: string) =>
  [ MIGRATED_FAMILY_TITLE, family.toLowerCase() ].includes(title.trim().toLowerCase());

const card = (title: string, fields: TemplateField[] = []): RecordCard =>
  ({ title, fields, identity: false, familyTable: false, subsystemTable: false });

/**
 * Lays the template out with the blocks every record keeps: identity on the first section's card, the family table at the top of
 * the family section (else in its own card after the first), the subsystem table on the last card.
 */
export function recordLayout(template: RecordTemplate, opts: { familyMembers: boolean; subsystemRelations: boolean; words: RecordLayoutWords }): RecordCard[] {
  const sections = template.sections.map((s) => card(s.title, s.fields.filter((f) => f.removedAt === null)));
  // A section left with only removed fields is gone from the form, so it can't anchor the family table.
  const familyAt = opts.familyMembers
    ? template.sections.findIndex((s, i) => isFamilyTitle(s.title, opts.words.family) && (s.fields.length === 0 || sections[ i ]!.fields.length > 0))
    : -1;
  if (familyAt >= 0) sections[ familyAt ]!.familyTable = true;

  // The first section always stays: it holds the identity fields even when its own fields were all removed.
  const cards = sections.filter((s, i) => i === 0 || s.fields.length > 0 || s.familyTable);
  if (cards.length === 0) cards.push({ ...card(opts.words.general), familyTable: opts.familyMembers });
  else if (opts.familyMembers && familyAt < 0) cards.splice(1, 0, { ...card(opts.words.family), familyTable: true });
  cards[ 0 ]!.identity = true;
  if (opts.subsystemRelations) cards[ cards.length - 1 ]!.subsystemTable = true;
  return cards;
}

export interface PreviousField {
  key: string;
  label: string;
  value: string;
}

export function previousFields(template: RecordTemplate, data: RecordData): PreviousField[] {
  const fields = template.sections.flatMap((s) => s.fields);
  const known = new Set(fields.map((f) => f.key));
  const removed = fields
    .filter((f) => f.removedAt !== null && data[ f.key ])
    .map((f) => ({ key: f.key, label: f.label, value: data[ f.key ]! }));
  const unknown = Object.keys(data)
    .filter((key) => !known.has(key) && data[ key ])
    .sort()
    .map((key) => ({ key, label: key, value: data[ key ]! }));
  return [ ...removed, ...unknown ];
}

export function missingRequired(template: RecordTemplate, data: RecordData): string[] {
  return template.sections
    .flatMap((s) => s.fields)
    .filter((f) => f.removedAt === null && f.required && !data[ f.key ]?.trim())
    .map((f) => f.label);
}
