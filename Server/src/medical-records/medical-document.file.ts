import { InvalidDocumentError, DocumentTooLargeError } from './medical-record.errors.js';

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

const GENERIC_TYPE = 'application/octet-stream';
const MIME_TYPE = /^[\w.+-]{1,100}\/[\w.+-]{1,100}$/;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const MAX_BASE64_LENGTH = Math.ceil(MAX_DOCUMENT_BYTES / 3) * 4;

export interface DocumentFile {
  /** The canonical data URL that gets stored. */
  data: string;
  mimeType: string;
  sizeBytes: number;
}

const safeType = (mimeType: string) => (MIME_TYPE.test(mimeType) ? mimeType : GENERIC_TYPE);

export function readUpload(dataUrl: string): DocumentFile {
  const comma = dataUrl.indexOf(',');
  const header = dataUrl.slice(0, Math.max(comma, 0));
  if (!header.startsWith('data:') || !header.endsWith(';base64')) throw new InvalidDocumentError();
  const payload = dataUrl.slice(comma + 1);
  if (payload.length > MAX_BASE64_LENGTH) throw new DocumentTooLargeError();
  if (payload.length % 4 !== 0 || !BASE64.test(payload)) throw new InvalidDocumentError();
  const bytes = Buffer.from(payload, 'base64');
  if (bytes.length > MAX_DOCUMENT_BYTES) throw new DocumentTooLargeError();
  const mimeType = safeType(header.slice('data:'.length).split(';')[ 0 ]!);
  return { data: `data:${mimeType};base64,${bytes.toString('base64')}`, mimeType, sizeBytes: bytes.length };
}

/** Lenient on purpose: rows stored before uploads were checked must stay downloadable. */
export function toDownload(stored: { data: string; mimeType: string }): { bytes: Buffer; mimeType: string } {
  const payload = stored.data.slice(stored.data.indexOf(',') + 1);
  return { bytes: Buffer.from(payload, 'base64'), mimeType: safeType(stored.mimeType) };
}
