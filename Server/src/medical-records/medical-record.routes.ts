import { Router, type Request, type Response } from 'express';
import { requireSuperAdmin } from '../middlewares/authenticate.js';
import type { ParamsDictionary } from 'express-serve-static-core';
import type { ParsedQs } from 'qs';
import { validateBody, validateParams, validateQuery } from '../middlewares/validate.js';
import { createMedicalRecordSchema, updateMedicalRecordSchema, listMedicalRecordsSchema, type ListMedicalRecordsQuery } from './medical-record.schemas.js';
import { medicalRecordService } from './medical-record.service.js';
import { medicalDocumentService } from './medical-document.service.js';
import { documentFileSchema, documentParamSchema, renameDocumentSchema } from './medical-document.schemas.js';
import { ok } from '../utils/api/api-utils.js';
import { asyncHandler } from '../utils/api/async-handler.js';
import { uuidParamSchema } from '../utils/validation/schemas.js';

export const medicalRecordRouter = Router();

/**
 * GET /medical-records
 * List medical records with optional filters and pagination.
 */
medicalRecordRouter.get<ParamsDictionary, unknown, unknown, ListMedicalRecordsQuery & ParsedQs>(
  '/',
  validateQuery(listMedicalRecordsSchema),
  asyncHandler(async (req: Request<ParamsDictionary, unknown, unknown, ListMedicalRecordsQuery & ParsedQs>, res: Response) => {
    ok(res, await medicalRecordService.findMany(req.query, req.user!.id));
  })
);

/**
 * GET /medical-records/:id
 * Get a single medical record by UUID (includes subsystem relations).
 */
medicalRecordRouter.get(
  '/:id',
  validateParams(uuidParamSchema),
  asyncHandler(async (req: Request, res: Response) => {
    ok(res, await medicalRecordService.findById(req.params.id as string, req.user!.id));
  })
);

/**
 * POST /medical-records
 * Create a new medical record for a patient.
 */
medicalRecordRouter.post(
  '/',
  validateBody(createMedicalRecordSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const rec = await medicalRecordService.create(req.body, req.user!.id);
    ok(res, rec, 201);
  })
);

/**
 * PATCH /medical-records/:id
 * Partially update a medical record.
 */
medicalRecordRouter.patch(
  '/:id',
  validateParams(uuidParamSchema),
  validateBody(updateMedicalRecordSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const rec = await medicalRecordService.update(req.params.id as string, req.body, req.user!.id);
    ok(res, rec);
  })
);

/**
 * DELETE /medical-records/:id
 * Soft-delete a medical record (sets isDeleted=true). Mirrors every other
 * entity so DELETE always means a recoverable delete.
 */
medicalRecordRouter.delete(
  '/:id',
  validateParams(uuidParamSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const rec = await medicalRecordService.delete(req.params.id as string, req.user!.id);
    ok(res, { deleted: true, id: rec.id });
  })
);

/**
 * POST /medical-records/:id/restore
 * Restore a soft-deleted medical record (sets isDeleted=false); super admin only.
 */
medicalRecordRouter.post(
  '/:id/restore',
  requireSuperAdmin,
  validateParams(uuidParamSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const rec = await medicalRecordService.restore(req.params.id as string, req.user!.id);
    ok(res, rec);
  })
);

// Attachments travel one at a time; record bodies and responses carry their metadata only.

type DocumentParams = { id: string; documentId: string };

medicalRecordRouter.post(
  '/:id/documents',
  validateParams(uuidParamSchema),
  validateBody(documentFileSchema),
  asyncHandler(async (req: Request, res: Response) => {
    ok(res, await medicalDocumentService.upload(req.params.id as string, req.body, req.user!.id), 201);
  })
);

medicalRecordRouter.get(
  '/:id/documents/:documentId',
  validateParams(documentParamSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { id, documentId } = req.params as DocumentParams;
    const { bytes, mimeType } = await medicalDocumentService.download(id, documentId, req.user!.id);
    res.set('Content-Type', mimeType);
    res.set('Content-Disposition', 'attachment');
    res.set('Cache-Control', 'private, no-store');
    res.status(200).send(bytes);
  })
);

medicalRecordRouter.patch(
  '/:id/documents/:documentId',
  validateParams(documentParamSchema),
  validateBody(renameDocumentSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { id, documentId } = req.params as DocumentParams;
    ok(res, await medicalDocumentService.rename(id, documentId, req.body.name, req.user!.id));
  })
);

medicalRecordRouter.put(
  '/:id/documents/:documentId',
  validateParams(documentParamSchema),
  validateBody(documentFileSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { id, documentId } = req.params as DocumentParams;
    ok(res, await medicalDocumentService.replace(id, documentId, req.body, req.user!.id));
  })
);

medicalRecordRouter.delete(
  '/:id/documents/:documentId',
  validateParams(documentParamSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { id, documentId } = req.params as DocumentParams;
    await medicalDocumentService.delete(id, documentId, req.user!.id);
    ok(res, { deleted: true, id: documentId });
  })
);
