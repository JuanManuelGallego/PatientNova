import { en } from './catalog/en.js';
import { es, type Catalog } from './catalog/es.js';
import { fr } from './catalog/fr.js';
import type { Language } from './languages.js';

const CATALOGS: Record<Language, Catalog> = { es, en, fr };

export function messages(lang: Language): Catalog {
  return CATALOGS[ lang ];
}
