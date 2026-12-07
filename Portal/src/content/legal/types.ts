/** A legal document in one language. Keep `lastUpdated` fixed: it changes only when the document does. */
export interface LegalDoc {
  heading: string;
  metaTitle: string;
  metaDescription: string;
  lastUpdated: string;
  sections: { id: string; title: string; content: string[] }[];
}
