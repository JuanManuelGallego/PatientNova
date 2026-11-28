import { config } from '../utils/config/config.js';

export const EXTENSIONS_BY_MIME: Record<string, string[]> = {
  'application/pdf': [ 'pdf' ],
  'image/png': [ 'png' ],
  'image/jpeg': [ 'jpeg', 'jpg' ],
};

const downloadBase = () => `${config.publicApiOrigin}/v1/consent-document/public/download/`;

export function consentDocumentUrl(version: { id: string; mimeType: string }): string {
  const ext = EXTENSIONS_BY_MIME[ version.mimeType ]?.[ 0 ] ?? 'pdf';
  return `${downloadBase()}${version.id}.${ext}`;
}

/** Ids of the PDF download links of this server that `text` contains. */
export function linkedConsentPdfIds(text: string): string[] {
  const ids = text.split(downloadBase()).slice(1).flatMap((rest) => /^([\w-]+)\.pdf/.exec(rest)?.[ 1 ] ?? []);
  return [ ...new Set(ids) ];
}
