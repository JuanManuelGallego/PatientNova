import { z } from 'zod';
import { RecordTemplateInvalidError, type TemplateProblem } from './patient-type.errors.js';

export const FIELD_KINDS = [ 'text', 'longText' ] as const;
export const MAX_TEMPLATE_SECTIONS = 20;
export const MAX_TEMPLATE_FIELDS = 100;
export const MAX_TEMPLATE_TEXT = 120;
export const FIELD_KEY_PATTERN = /^[a-z][a-zA-Z0-9]{0,63}$/;
const MAX_KEY_LENGTH = 64;
const FALLBACK_KEY = 'campo';

export type FieldKind = (typeof FIELD_KINDS)[ number ];

export interface TemplateField {
  key: string;
  label: string;
  kind: FieldKind;
  required: boolean;
  removedAt: string | null;
}

export interface TemplateSection {
  title: string;
  fields: TemplateField[];
}

export interface RecordTemplate {
  sections: TemplateSection[];
}

const text = z.string().trim().min(1).max(MAX_TEMPLATE_TEXT);

const storedField = z.object({
  key: z.string().regex(FIELD_KEY_PATTERN),
  label: text,
  kind: z.enum(FIELD_KINDS),
  required: z.boolean(),
  removedAt: z.iso.datetime().nullable(),
}).strict();

export const recordTemplateSchema = z.object({
  sections: z.array(z.object({ title: text, fields: z.array(storedField) }).strict()).max(MAX_TEMPLATE_SECTIONS),
}).strict().superRefine((template, ctx) => {
  const keys = template.sections.flatMap((s) => s.fields.map((f) => f.key));
  if (keys.length > MAX_TEMPLATE_FIELDS) {
    ctx.addIssue({ code: 'custom', message: `at most ${MAX_TEMPLATE_FIELDS} fields` });
  }
  if (new Set(keys).size !== keys.length) {
    ctx.addIssue({ code: 'custom', message: 'field keys must be unique' });
  }
}) satisfies z.ZodType<RecordTemplate>;

const writeField = z.object({
  key: z.string().regex(FIELD_KEY_PATTERN).optional(),
  label: z.string(),
  kind: z.enum(FIELD_KINDS),
  required: z.boolean().optional(),
  removedAt: z.string().nullable().optional(),
}).strict();

export const templateWriteSchema = z.object({
  sections: z.array(z.object({ title: z.string(), fields: z.array(writeField).max(MAX_TEMPLATE_FIELDS) }).strict())
    .max(MAX_TEMPLATE_SECTIONS),
}).strict();

export type TemplateWriteInput = z.infer<typeof templateWriteSchema>;

export function parseStoredTemplate(json: unknown): RecordTemplate {
  return recordTemplateSchema.parse(json);
}

export function activeKeys(template: RecordTemplate): Set<string> {
  return new Set(template.sections.flatMap((s) => s.fields.filter((f) => f.removedAt === null).map((f) => f.key)));
}

function slug(label: string): string {
  const words = label.normalize('NFD').replace(/\p{M}/gu, '').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w.toLowerCase());
  const camel = (list: string[]) => list.map((w) => w[ 0 ]!.toUpperCase() + w.slice(1)).join('');
  if (words.length === 0) return FALLBACK_KEY;
  if (/^[0-9]/.test(words[ 0 ]!)) return FALLBACK_KEY + camel(words);
  return words[ 0 ]! + camel(words.slice(1));
}

export function keyFromLabel(label: string, taken: ReadonlySet<string>): string {
  const base = slug(label);
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? '' : String(n);
    const key = base.slice(0, MAX_KEY_LENGTH - suffix.length) + suffix;
    if (!taken.has(key)) return key;
  }
}

function invalid(problem: TemplateProblem, path?: (string | number)[]): never {
  throw new RecordTemplateInvalidError(problem, path);
}

/** The first problem of an invalid result, worded for the editor and placed on its input when it has one. The body schema already caps sections. */
function resultProblem(error: z.ZodError): { problem: TemplateProblem; path?: (string | number)[] } {
  const issue = error.issues[ 0 ]!;
  const path = issue.path.filter((p): p is string | number => typeof p !== 'symbol');
  const last = path[ path.length - 1 ];
  if (last === 'title') return { problem: { reason: 'SECTION_TITLE_TOO_LONG', max: MAX_TEMPLATE_TEXT }, path };
  if (last === 'label') return { problem: { reason: 'FIELD_LABEL_TOO_LONG', max: MAX_TEMPLATE_TEXT }, path };
  return { problem: { reason: 'TOO_MANY_FIELDS', max: MAX_TEMPLATE_FIELDS } };
}

export function applyTemplateWrite(previous: RecordTemplate, input: TemplateWriteInput, now: Date): RecordTemplate {
  const before = new Map(previous.sections.flatMap((s) => s.fields.map((f) => [ f.key, f ] as const)));
  const taken = new Set(before.keys());
  const seen = new Set<string>();

  const sections = input.sections.map((section, i) => ({
    title: section.title,
    fields: section.fields.map((f, j): TemplateField => {
      const at = [ 'sections', i, 'fields', j ];
      if (f.key === undefined) {
        if (f.removedAt) invalid({ reason: 'NEW_FIELD_REMOVED' }, at);
        const key = keyFromLabel(f.label, taken);
        taken.add(key);
        seen.add(key);
        return { key, label: f.label, kind: f.kind, required: f.required ?? false, removedAt: null };
      }
      const old = before.get(f.key) ?? invalid({ reason: 'UNKNOWN_FIELD' }, at);
      if (seen.has(f.key)) invalid({ reason: 'DUPLICATE_FIELD' }, at);
      seen.add(f.key);
      if (f.kind !== old.kind) invalid({ reason: 'KIND_CHANGED' }, [ ...at, 'kind' ]);
      if (old.removedAt !== null && !f.removedAt) invalid({ reason: 'REMOVED_FIELD_RESTORED' }, at);
      const removedAt = old.removedAt ?? (f.removedAt ? now.toISOString() : null);
      return { key: f.key, label: f.label, kind: f.kind, required: f.required ?? old.required, removedAt };
    }),
  }));

  for (const key of before.keys()) {
    if (!seen.has(key)) invalid({ reason: 'TEMPLATE_CHANGED' });
  }

  const result = recordTemplateSchema.safeParse({ sections });
  if (!result.success) {
    const { problem, path } = resultProblem(result.error);
    invalid(problem, path);
  }
  return result.data;
}
