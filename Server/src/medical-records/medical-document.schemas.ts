import { z } from 'zod';

const name = z.string().trim().min(1).max(255);

export const renameDocumentSchema = z.object({ name });

/** `data` is a base64 data URL. Type and size are read from it, never taken from the client. */
export const documentFileSchema = z.object({ name, data: z.string().min(1) });

export const documentParamSchema = z.object({
  id: z.uuid('id must be a valid UUID'),
  documentId: z.uuid('documentId must be a valid UUID'),
});

export type DocumentFileDto = z.infer<typeof documentFileSchema>;
