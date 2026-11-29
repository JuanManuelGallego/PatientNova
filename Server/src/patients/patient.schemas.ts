import { Channel, PatientStatus } from '../../generated/prisma/client.ts';
import { z } from 'zod';
import { e164OrEmpty } from '../utils/validation/middleware.js';
import { includeDeletedQuery } from '../utils/validation/schemas.js';

// Trim + lower-case BEFORE validating so " Ana@X.com " is stored as "ana@x.com".
const patientEmail = z.string().trim().toLowerCase().pipe(z.email('Must be a valid email address')).nullish();

/** Below the 45 characters of the shortest ciphertext the app can open. */
export const PATIENT_NAME_MAX = 40;

export const createPatientSchema = z.object({
  name: z.string().min(1, 'name is required').max(PATIENT_NAME_MAX),
  lastName: z.string().min(1, 'lastName is required').max(PATIENT_NAME_MAX),
  whatsappNumber: e164OrEmpty,
  smsNumber: e164OrEmpty,
  email: patientEmail,
  reminderChannel: z.enum(Channel).optional(),
  notes: z.string().max(1000).nullish(),
  status: z.enum(PatientStatus).default(PatientStatus.ACTIVE),
  appointmentTypeId: z.uuid('Invalid appointmentTypeId').nullish(),
  patientTypeId: z.uuid('Invalid patientTypeId'),
});

export const updatePatientSchema = z.object({
  name: z.string().min(1).max(PATIENT_NAME_MAX).optional(),
  lastName: z.string().min(1).max(PATIENT_NAME_MAX).optional(),
  whatsappNumber: e164OrEmpty,
  smsNumber: e164OrEmpty,
  email: patientEmail,
  reminderChannel: z.enum(Channel).optional(),
  notes: z.string().max(1000).nullish(),
  status: z.enum(PatientStatus).optional(),
  appointmentTypeId: z.uuid('Invalid appointmentTypeId').nullish(),
  /** Changing it archives the medical record's payload as a snapshot (`archiveRecordForTypeChange`). */
  patientTypeId: z.uuid('Invalid patientTypeId').optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: 'At least one field must be provided for update' }
);

export const listPatientsSchema = z.object({
  status: z.union([
    z.enum(PatientStatus),
    z.array(z.enum(PatientStatus))
  ]).optional(),
  search: z.string().trim().max(100).optional().transform(v => v === "" ? undefined : v), page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  orderBy: z.enum([ 'name', 'lastName', 'email', 'createdAt', 'updatedAt' ]).default('createdAt'),
  order: z.enum([ 'asc', 'desc' ]).default('desc'),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
}).extend(includeDeletedQuery.shape);

export const patientStatsSchema = z.object({}).extend(includeDeletedQuery.shape);

export const patientDetailQuerySchema = z.object({
  take: z.coerce.number().int().min(1).max(100).optional(),
});

export type CreatePatientDto = z.infer<typeof createPatientSchema>;
export type NewPatientDto = Omit<CreatePatientDto, 'patientTypeId'> & { patientTypeId?: string };
export type UpdatePatientDto = z.infer<typeof updatePatientSchema>;
export type ListPatientsQuery = z.infer<typeof listPatientsSchema>;
export type PatientStatsQuery = z.infer<typeof patientStatsSchema>;
export type PatientDetailQuery = z.infer<typeof patientDetailQuerySchema>;
