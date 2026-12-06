import { es, type Catalog } from './catalog/es.js';
import { DEFAULT_LANGUAGE, type Language } from './languages.js';

const CATALOGS: Partial<Record<Language, Catalog>> = { es };

/** The catalog of a language; one not written yet falls back to Spanish. */
export function messages(lang: Language): Catalog {
  return CATALOGS[ lang ] ?? CATALOGS[ DEFAULT_LANGUAGE ]!;
}
